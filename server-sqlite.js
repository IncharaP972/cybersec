const express = require('express');
const { spawn } = require('child_process');
const db = require('./database');
const { generatePDF, generateCSV } = require('./reportExporter');

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));

const activeScanJobs = new Map();

// Helper functions
const calculateRiskScore = (cves, exploits, criticalPaths) => {
    let score = 0;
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

// API Endpoints
app.get('/api/summary', (req, res) => {
    try {
        const hosts = db.prepare('SELECT * FROM hosts').all();
        const services = db.prepare('SELECT * FROM services').all();
        const cves = db.prepare('SELECT * FROM cves ORDER BY cvss_score DESC').all();
        const exploits = db.prepare('SELECT * FROM exploits').all();
        
        const criticalCVEs = db.prepare('SELECT * FROM cves WHERE cvss_score >= 9.0').all();
        let criticalPaths = 0;
        
        criticalCVEs.forEach(cve => {
            const hasExploit = db.prepare('SELECT * FROM edges WHERE source = ? AND relation = ?')
                .get(cve.id, 'exploited_by');
            if (hasExploit) criticalPaths++;
        });

        const riskScore = calculateRiskScore(cves, exploits.length, criticalPaths);

        res.json({
            domain: 'scanme.nmap.org',
            lastScan: new Date().toLocaleString(),
            metrics: {
                hosts: hosts.length,
                services: services.length,
                cves: cves.length,
                exploits: exploits.length,
                criticalPaths
            },
            cveSeverity: cves.map(cve => ({ 
                id: cve.label, 
                score: cve.cvss_score 
            })),
            riskScore: parseFloat(riskScore)
        });
    } catch (error) {
        console.error('Error fetching summary:', error);
        res.status(500).json({ error: 'Failed to fetch summary data' });
    }
});

app.get('/api/critical-graph', (req, res) => {
    try {
        const criticalCVE = db.prepare('SELECT * FROM cves WHERE cvss_score >= 9.0 ORDER BY cvss_score DESC LIMIT 1').get();
        
        if (!criticalCVE) {
            return res.json({ nodes: [], edges: [] });
        }

        const serviceEdge = db.prepare('SELECT * FROM edges WHERE target = ? AND relation = ?')
            .get(criticalCVE.id, 'exposes');
        
        if (!serviceEdge) {
            return res.json({ nodes: [], edges: [] });
        }

        const service = db.prepare('SELECT * FROM services WHERE id = ?').get(serviceEdge.source);
        const hostEdge = db.prepare('SELECT * FROM edges WHERE target = ? AND relation = ?')
            .get(service.id, 'runs_service');
        const host = db.prepare('SELECT * FROM hosts WHERE id = ?').get(hostEdge.source);
        
        const exploitEdge = db.prepare('SELECT * FROM edges WHERE source = ? AND relation = ?')
            .get(criticalCVE.id, 'exploited_by');
        const exploit = db.prepare('SELECT * FROM exploits WHERE id = ?').get(exploitEdge.target);

        const nodes = [
            { id: host.id, label: `Host\n${host.label}`, group: 'host' },
            { id: service.id, label: `Service\n${service.label}`, group: 'service' },
            { id: criticalCVE.id, label: `CVE\n${criticalCVE.label}`, group: 'cve' },
            { id: exploit.id, label: `Exploit\n${exploit.label}`, group: 'exploit' }
        ];

        const edges = [
            { from: host.id, to: service.id, arrows: 'to' },
            { from: service.id, to: criticalCVE.id, arrows: 'to' },
            { from: criticalCVE.id, to: exploit.id, arrows: 'to' }
        ];
        
        res.json({ nodes, edges });
    } catch (error) {
        console.error('Error fetching critical graph:', error);
        res.json({ nodes: [], edges: [] });
    }
});

app.get('/api/recommendations', (req, res) => {
    try {
        const criticalCVEs = db.prepare('SELECT * FROM cves WHERE cvss_score >= 9.0').all();
        const highCVEs = db.prepare('SELECT * FROM cves WHERE cvss_score >= 7.0 AND cvss_score < 9.0 LIMIT 2').all();
        
        const recommendations = [];

        criticalCVEs.forEach(cve => {
            recommendations.push({
                priority: 'Critical',
                action: `Patch ${cve.label} (CVSS: ${cve.cvss_score}) immediately. ${cve.description}`
            });
        });

        highCVEs.forEach(cve => {
            recommendations.push({
                priority: 'High',
                action: `Investigate and patch ${cve.label} (CVSS: ${cve.cvss_score}).`
            });
        });

        if (recommendations.length === 0) {
            recommendations.push({
                priority: 'Info',
                action: 'No high-priority vulnerabilities detected. Perform regular security audits.'
            });
        }

        res.json(recommendations);
    } catch (error) {
        console.error('Error generating recommendations:', error);
        res.status(500).json({ error: 'Failed to generate recommendations' });
    }
});

app.post('/api/scan', (req, res) => {
    const { target } = req.body;
    
    if (!target || typeof target !== 'string') {
        return res.status(400).json({ error: 'Target domain/IP is required' });
    }

    const jobId = Date.now().toString();
    const fs = require('fs');
    fs.writeFileSync('hosts.txt', target);

    activeScanJobs.set(jobId, { status: 'running', target, startTime: new Date() });

    db.prepare('INSERT INTO scan_jobs (id, target, status) VALUES (?, ?, ?)').run(jobId, target, 'running');

    setTimeout(() => {
        const job = activeScanJobs.get(jobId);
        if (job) {
            job.status = 'completed';
            job.endTime = new Date();
            db.prepare('UPDATE scan_jobs SET status = ?, end_time = ? WHERE id = ?')
                .run('completed', job.endTime.toISOString(), jobId);
        }
    }, 5000);

    res.json({ 
        jobId, 
        status: 'started', 
        message: `Scan initiated for ${target}`,
        target 
    });
});

app.get('/api/scan/status/:jobId', (req, res) => {
    const { jobId } = req.params;
    const job = activeScanJobs.get(jobId);
    
    if (!job) {
        return res.status(404).json({ error: 'Job not found' });
    }

    res.json({
        jobId,
        status: job.status,
        target: job.target,
        startTime: job.startTime,
        endTime: job.endTime || null
    });
});

app.get('/api/export/pdf', async (req, res) => {
    try {
        const hosts = db.prepare('SELECT * FROM hosts').all();
        const services = db.prepare('SELECT * FROM services').all();
        const cves = db.prepare('SELECT * FROM cves ORDER BY cvss_score DESC').all();
        const exploits = db.prepare('SELECT * FROM exploits').all();
        
        const reportData = {
            domain: 'scanme.nmap.org',
            metrics: {
                hosts: hosts.length,
                services: services.length,
                cves: cves.length,
                exploits: exploits.length,
                criticalPaths: 2
            },
            cveSeverity: cves.map(cve => ({ 
                id: cve.label, 
                score: cve.cvss_score 
            })),
            riskScore: parseFloat(calculateRiskScore(cves, exploits.length, 2))
        };

        await generatePDF(reportData, res);
    } catch (error) {
        console.error('PDF generation error:', error);
        res.status(500).json({ error: 'Failed to generate PDF' });
    }
});

app.get('/api/export/csv', async (req, res) => {
    try {
        const cves = db.prepare('SELECT * FROM cves ORDER BY cvss_score DESC').all();
        
        const reportData = {
            domain: 'scanme.nmap.org',
            cveSeverity: cves.map(cve => ({ 
                id: cve.label, 
                score: cve.cvss_score 
            }))
        };

        await generateCSV(reportData, res);
    } catch (error) {
        console.error('CSV generation error:', error);
        res.status(500).json({ error: 'Failed to generate CSV' });
    }
});

app.post('/api/chatbot', (req, res) => {
    try {
        const { query } = req.body;
        
        if (!query) {
            return res.status(400).json({ error: 'Query is required' });
        }

        const lowerQuery = query.toLowerCase();
        let response = '';

        if (lowerQuery.includes('critical') || lowerQuery.includes('most dangerous') || lowerQuery.includes('worst')) {
            const cve = db.prepare('SELECT * FROM cves ORDER BY cvss_score DESC LIMIT 1').get();
            if (cve) {
                response = `The most critical vulnerability is ${cve.label} with a CVSS score of ${cve.cvss_score}. ${cve.description}`;
            } else {
                response = 'No critical vulnerabilities found in the current scan.';
            }
        } else if (lowerQuery.includes('service') || lowerQuery.includes('exposed')) {
            const services = db.prepare('SELECT * FROM services LIMIT 5').all();
            if (services.length > 0) {
                response = `Found ${services.length} services: ${services.map(s => s.label).join(', ')}`;
            } else {
                response = 'No services found.';
            }
        } else if (lowerQuery.includes('exploit')) {
            const exploits = db.prepare('SELECT * FROM exploits').all();
            if (exploits.length > 0) {
                response = `Found ${exploits.length} known exploits. Immediate patching recommended.`;
            } else {
                response = 'No exploitable vulnerabilities found.';
            }
        } else if (lowerQuery.match(/cve-\d{4}-\d+/i)) {
            const cveId = lowerQuery.match(/cve-\d{4}-\d+/i)[0].toUpperCase();
            const cve = db.prepare('SELECT * FROM cves WHERE id = ?').get(cveId);
            
            if (cve) {
                const severity = cve.cvss_score >= 9 ? 'CRITICAL' : cve.cvss_score >= 7 ? 'HIGH' : cve.cvss_score >= 4 ? 'MEDIUM' : 'LOW';
                response = `${cve.label}: CVSS Score ${cve.cvss_score} (${severity}). ${cve.description}`;
            } else {
                response = `${cveId} not found in current scan results.`;
            }
        } else {
            response = 'I can help you with: critical vulnerabilities, exposed services, exploits, or specific CVE information. Try asking "What is the most critical vulnerability?" or mention a CVE ID.';
        }

        res.json({ response });
    } catch (error) {
        console.error('Chatbot error:', error);
        res.status(500).json({ error: 'Failed to process query' });
    }
});

app.post('/api/feedback', (req, res) => {
    try {
        const { rating, comment } = req.body;
        
        if (!rating) {
            return res.status(400).json({ error: 'Rating is required' });
        }

        db.prepare('INSERT INTO feedback (rating, comment, user_agent) VALUES (?, ?, ?)')
            .run(rating, comment || '', req.headers['user-agent']);

        res.json({ success: true, message: 'Feedback submitted successfully' });
    } catch (error) {
        console.error('Feedback submission error:', error);
        res.status(500).json({ error: 'Failed to submit feedback' });
    }
});

app.listen(port, () => {
    console.log(`\n🚀 Server running at http://localhost:${port}`);
    console.log(`📊 Dashboard: http://localhost:${port}`);
    console.log(`\n✅ Using SQLite Database (security.db)`);
    console.log(`   - No external services required`);
    console.log(`   - All data stored locally\n`);
});
