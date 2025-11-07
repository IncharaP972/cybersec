const express = require('express');
const path = require('path');
const fs = require('fs');
const dbModule = require('./database-sqljs');
const { exec } = require('child_process');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));

let dbReady = false;
const scanJobs = new Map();

dbModule.initDatabase().then(() => {
    dbReady = true;
    console.log('✅ Database initialized');
}).catch(err => {
    console.error('❌ Database initialization failed:', err);
    process.exit(1);
});

const calculateRiskScore = (cves, exploits, criticalPaths) => {
    let score = 0.0;
    cves.forEach(cve => {
        if (cve.cvss_score >= 9.0) score += 1.0;
        else if (cve.cvss_score >= 7.0) score += 0.5;
        else if (cve.cvss_score >= 4.0) score += 0.2;
        else score += 0.1;
    });
    score += exploits * 0.5;
    score += criticalPaths * 2.0;
    return Math.min(10, score).toFixed(1);
};

async function runScanAsync(jobId, target) {
    console.log(`[SCAN] Starting async scan for job ${jobId}, target: ${target}`);
    try {
        const orchestrator = require('./orchestrator-sqlite');
        // Check if runScan exists, otherwise call the module directly
        const scanFunction = orchestrator.runScan || orchestrator;
        
        if (typeof scanFunction === 'function') {
            await scanFunction(target);
        } else {
            // If orchestrator doesn't export properly, run it via exec
            const { exec } = require('child_process');
            await new Promise((resolve, reject) => {
                exec(`node orchestrator-sqlite.js ${target}`, (error, stdout, stderr) => {
                    if (error) reject(error);
                    else resolve(stdout);
                });
            });
        }
        
        dbModule.run(`UPDATE scan_jobs SET status = ?, end_time = ? WHERE id = ?`, 
            ['completed', new Date().toISOString(), jobId]);
        
        if (scanJobs.has(jobId)) {
            scanJobs.get(jobId).status = 'completed';
            scanJobs.get(jobId).endTime = new Date();
        }
        
        console.log(`[SCAN] ✅ Scan completed for job ${jobId}`);
    } catch (error) {
        console.error(`[SCAN] ❌ Scan failed for job ${jobId}:`, error);
        
        // Don't try to update 'error' column if it doesn't exist
        dbModule.run(`UPDATE scan_jobs SET status = ?, end_time = ? WHERE id = ?`, 
            ['failed', new Date().toISOString(), jobId]);
        
        if (scanJobs.has(jobId)) {
            scanJobs.get(jobId).status = 'failed';
            scanJobs.get(jobId).error = error.message;
        }
    }
}



app.get('/api/summary', (req, res) => {
    console.log('\n[API] ===== /api/summary called =====');
    if (!dbReady) {
        return res.status(503).json({ error: 'Database not ready' });
    }
    try {
        const recentScan = dbModule.query('SELECT target FROM scan_jobs ORDER BY start_time DESC LIMIT 1')[0];
        const currentTarget = recentScan ? recentScan.target : 'scanme.nmap.org';
        const hosts = dbModule.query(`SELECT * FROM hosts WHERE label = ? OR id = ?`, [currentTarget, `host-${currentTarget}`]);
        const services = dbModule.query(`SELECT s.* FROM services s JOIN hosts h ON s.host_id = h.id WHERE h.label = ? OR h.id = ?`, [currentTarget, `host-${currentTarget}`]);
        const cves = dbModule.query(`SELECT DISTINCT c.* FROM cves c JOIN edges e ON c.id = e.source OR c.id = e.target JOIN services s ON e.source = s.id OR e.target = s.id JOIN hosts h ON s.host_id = h.id WHERE h.label = ? OR h.id = ? ORDER BY c.cvss_score DESC`, [currentTarget, `host-${currentTarget}`]);
        const exploits = dbModule.query(`SELECT e.* FROM exploits e JOIN edges ed ON e.id = ed.source OR e.id = ed.target JOIN cves c ON ed.source = c.id OR ed.target = c.id JOIN edges e2 ON c.id = e2.source OR c.id = e2.target JOIN services s ON e2.source = s.id OR e2.target = s.id JOIN hosts h ON s.host_id = h.id WHERE h.label = ? OR h.id = ?`, [currentTarget, `host-${currentTarget}`]);
        const criticalPaths = dbModule.query(`SELECT COUNT(DISTINCT c.id) as count FROM cves c JOIN edges e ON c.id = e.source JOIN exploits ex ON e.target = ex.id JOIN edges e2 ON c.id = e2.source JOIN services s ON e2.target = s.id JOIN hosts h ON s.host_id = h.id WHERE (h.label = ? OR h.id = ?) AND c.cvss_score >= 9.0`, [currentTarget, `host-${currentTarget}`])[0]?.count || 0;
        const riskScore = calculateRiskScore(cves, exploits.length, criticalPaths);
        res.json({
            domain: currentTarget,
            lastScan: new Date().toLocaleString(),
            metrics: { hosts: Math.min(1, hosts.length), services: services.length, cves: cves.length, exploits: exploits.length, criticalPaths: criticalPaths },
            cveSeverity: cves.map(cve => ({ id: cve.id, score: cve.cvss_score, name: cve.label || 'Unknown CVE' })),
            riskScore: parseFloat(riskScore)
        });
    } catch (error) {
        console.error('[API] ERROR:', error);
        res.status(500).json({ error: 'Failed to fetch summary data' });
    }
});

app.get('/api/critical-graph', (req, res) => {
    console.log('\n[API] ===== /api/critical-graph called =====');
    if (!dbReady) {
        return res.status(503).json({ error: 'Database not ready' });
    }
    try {
        const recentScan = dbModule.query('SELECT target FROM scan_jobs ORDER BY start_time DESC LIMIT 1')[0];
        const currentTarget = recentScan ? recentScan.target : 'scanme.nmap.org';
        const hosts = dbModule.query(`SELECT * FROM hosts WHERE label = ? OR id = ?`, [currentTarget, `host-${currentTarget}`]);
        const services = dbModule.query(`SELECT s.* FROM services s JOIN hosts h ON s.host_id = h.id WHERE h.label = ? OR h.id = ?`, [currentTarget, `host-${currentTarget}`]);
        const cves = dbModule.query(`SELECT DISTINCT c.* FROM cves c JOIN edges e ON c.id = e.source OR c.id = e.target JOIN services s ON e.source = s.id OR e.target = s.id JOIN hosts h ON s.host_id = h.id WHERE (h.label = ? OR h.id = ?) AND c.cvss_score >= 7.0 ORDER BY c.cvss_score DESC`, [currentTarget, `host-${currentTarget}`]);
        const exploits = dbModule.query(`SELECT DISTINCT e.* FROM exploits e JOIN edges ed ON e.id = ed.source OR e.id = ed.target JOIN cves c ON ed.source = c.id OR ed.target = c.id JOIN edges e2 ON c.id = e2.source OR c.id = e2.target JOIN services s ON e2.source = s.id OR e2.target = s.id JOIN hosts h ON s.host_id = h.id WHERE h.label = ? OR h.id = ?`, [currentTarget, `host-${currentTarget}`]);
        const edges = dbModule.query('SELECT * FROM edges');
        const nodes = [
            ...hosts.map(h => ({ id: h.id, label: h.label || h.ip || 'Host', group: 'host', color: '#3b82f6' })),
            ...services.map(s => ({ id: s.id, label: s.label || `${s.port}/${s.protocol}`, group: 'service', color: '#10b981' })),
            ...cves.map(c => ({ id: c.id, label: c.label || c.cve_id, group: 'cve', color: c.cvss_score >= 9.0 ? '#ef4444' : (c.cvss_score >= 7.0 ? '#f59e0b' : '#6b7280'), title: `CVSS: ${c.cvss_score}` })),
            ...exploits.map(e => ({ id: e.id, label: e.label || e.exploit_id, group: 'exploit', color: '#8b5cf6' }))
        ];
        const graphEdges = edges.map(e => ({ from: e.source, to: e.target, arrows: 'to' }));
        res.json({ nodes: nodes, edges: graphEdges });
    } catch (error) {
        console.error('[API] ERROR:', error);
        res.status(500).json({ error: 'Failed to fetch graph data' });
    }
});

app.get('/api/recommendations', (req, res) => {
    console.log('\n[API] ===== /api/recommendations called =====');
    if (!dbReady) {
        return res.status(503).json({ error: 'Database not ready' });
    }
    try {
        const recentScan = dbModule.query('SELECT target FROM scan_jobs ORDER BY start_time DESC LIMIT 1')[0];
        const currentTarget = recentScan ? recentScan.target : 'scanme.nmap.org';
        const criticalCves = dbModule.query(`SELECT DISTINCT c.* FROM cves c JOIN edges e ON c.id = e.source OR c.id = e.target JOIN services s ON e.source = s.id OR e.target = s.id JOIN hosts h ON s.host_id = h.id WHERE (h.label = ? OR h.id = ?) AND c.cvss_score >= 7.0 ORDER BY c.cvss_score DESC LIMIT 10`, [currentTarget, `host-${currentTarget}`]);
        const recommendations = criticalCves.map(cve => {
            let priority = 'Medium';
            let action = 'Review and patch';
            if (cve.cvss_score >= 9.0) {
                priority = 'Critical';
                action = 'Immediate patching required';
            } else if (cve.cvss_score >= 7.0) {
                priority = 'High';
                action = 'Patch as soon as possible';
            }
            return { id: cve.id, title: `${cve.label || cve.cve_id}`, description: cve.description || `Critical vulnerability with CVSS score ${cve.cvss_score}`, priority: priority, action: action, cvss: cve.cvss_score };
        });
        if (recommendations.length === 0) {
            recommendations.push({ id: 'general-1', title: 'No Critical Vulnerabilities Found', description: 'Current scan shows no high-severity vulnerabilities', priority: 'Low', action: 'Continue regular security monitoring', cvss: 0 });
        }
        res.json({ recommendations });
    } catch (error) {
        console.error('[API] ERROR:', error);
        res.status(500).json({ error: 'Failed to fetch recommendations' });
    }
});

app.post('/api/scan', async (req, res) => {
    console.log('\n[SCAN] ===== Scan request received =====');
    const { target } = req.body;
    if (!target) {
        return res.status(400).json({ error: 'Target is required' });
    }
    if (!dbReady) {
        return res.status(503).json({ error: 'Database not ready' });
    }
    try {
        const jobId = Date.now().toString();
        dbModule.run(`INSERT INTO scan_jobs (id, target, status, start_time) VALUES (?, ?, ?, ?)`, [jobId, target, 'running', new Date().toISOString()]);
        scanJobs.set(jobId, { id: jobId, target: target, status: 'running', startTime: new Date() });
        res.json({ success: true, jobId: jobId, message: 'Scan started', target: target });
        runScanAsync(jobId, target);
    } catch (error) {
        console.error('[SCAN] ERROR:', error);
        res.status(500).json({ error: 'Failed to start scan' });
    }
});

app.get('/api/scan/status/:jobId', (req, res) => {
    const jobId = req.params.jobId;
    if (!dbReady) {
        return res.status(503).json({ error: 'Database not ready' });
    }
    try {
        const job = dbModule.query('SELECT * FROM scan_jobs WHERE id = ?', [jobId])[0];
        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }
        res.json({ status: job.status, jobId: jobId, target: job.target, startTime: job.start_time, endTime: job.end_time });
    } catch (error) {
        console.error('[STATUS] ERROR:', error);
        res.status(500).json({ error: 'Failed to check status' });
    }
});

app.listen(PORT, () => {
    console.log(`\n🚀 Server running at http://localhost:${PORT}`);
    console.log(`📊 Dashboard: http://localhost:${PORT}\n`);
    console.log('✅ All API endpoints ready:');
    console.log('   - GET  /api/summary');
    console.log('   - GET  /api/critical-graph');
    console.log('   - GET  /api/recommendations');
    console.log('   - POST /api/scan');
    console.log('   - GET  /api/scan/status/:jobId\n');
    console.log('Press Ctrl+C to stop\n');
});
