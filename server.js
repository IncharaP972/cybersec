const express = require('express');
const path = require('path');
const { spawn } = require('child_process');
const { getAssetInventory, getVulnerabilityAnalysis, getThreatIntelligence, traceCriticalPaths } = require('./generate_report.js');
const { getMostCriticalVulnerability, getExposedServices, getExploitsForCriticalCVEs } = require('./chatbot_queries.js');
const admin = require('firebase-admin');
const { generatePDF, generateCSV } = require('./reportExporter.js');

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));

const activeScanJobs = new Map();

// Function to calculate Risk Score
const calculateRiskScore = (vulnerabilities, threats, criticalPaths) => {
    let score = 0;

    // CVEs contribution
    vulnerabilities.cves.forEach(cve => {
        if (cve.cvss_score >= 9.0) score += 1.0;
        else if (cve.cvss_score >= 7.0) score += 0.5;
        else if (cve.cvss_score >= 4.0) score += 0.2;
        else score += 0.1;
    });

    // Exploits contribution
    score += threats.exploits.length * 0.5;

    // Critical paths contribution
    const completePaths = criticalPaths.criticalPaths.filter(p => p.isComplete).length;
    score += completePaths * 2.0;

    // Normalize and cap the score
    const riskScore = Math.min(10, score).toFixed(1);
    return parseFloat(riskScore);
};


app.get('/api/summary', async (req, res) => {
  try {
    const assets = await getAssetInventory();
    const vulnerabilities = await getVulnerabilityAnalysis();
    const threats = await getThreatIntelligence();
    const criticalPaths = await traceCriticalPaths();

    const completeCriticalPaths = criticalPaths.criticalPaths.filter(p => p.isComplete);
    const riskScore = calculateRiskScore(vulnerabilities, threats, criticalPaths);

    res.json({
      domain: 'scanme.nmap.org',
      lastScan: 'Just now',
      metrics: {
        hosts: assets.hosts.length,
        services: assets.services.length,
        cves: vulnerabilities.cves.length,
        exploits: threats.exploits.length,
        criticalPaths: completeCriticalPaths.length
      },
      cveSeverity: vulnerabilities.cves.map(cve => ({ 
        id: cve.label, 
        score: cve.cvss_score 
      })),
      riskScore: riskScore
    });
  } catch (error) {
    console.error('Error fetching summary:', error);
    res.status(500).json({ error: 'Failed to fetch summary data' });
  }
});

app.get('/api/critical-graph', async (req, res) => {
    try {
        const { criticalPaths } = await traceCriticalPaths();
        const mostCriticalPath = criticalPaths
            .filter(p => p.isComplete)
            .sort((a, b) => b.cve.cvss_score - a.cve.cvss_score)[0];

        if (!mostCriticalPath) {
            return res.json({ nodes: [], edges: [] });
        }

        const { host, service, cve, exploit } = mostCriticalPath;

        const nodes = [
            { id: host.id, label: `Host\n${host.label}`, group: 'host' },
            { id: service.id, label: `Service\n${service.label}`, group: 'service' },
            { id: cve.id, label: `CVE\n${cve.label}`, group: 'cve' },
            { id: exploit.id, label: `Exploit\n${exploit.label}`, group: 'exploit' }
        ];

        const edges = [
            { from: host.id, to: service.id, arrows: 'to' },
            { from: service.id, to: cve.id, arrows: 'to' },
            { from: cve.id, to: exploit.id, arrows: 'to' }
        ];
        
        res.json({ nodes, edges });

    } catch (error) {
        console.error('Error fetching critical graph:', error);
        res.status(500).json({ error: 'Failed to fetch critical graph data' });
    }
});

app.get('/api/recommendations', async (req, res) => {
    try {
        const { criticalPaths } = await traceCriticalPaths();
        const { cves } = await getVulnerabilityAnalysis();
        const recommendations = [];

        const completePaths = criticalPaths.filter(p => p.isComplete);
        completePaths.forEach(path => {
            recommendations.push({
                priority: 'Critical',
                action: `Patch ${path.cve.label} on host ${path.host.label} to mitigate an identified critical attack path.`
            });
        });

        const highSeverityCves = cves.filter(cve => cve.cvss_score >= 7.0 && cve.cvss_score < 9.0);
        highSeverityCves.slice(0, 2).forEach(cve => {
            recommendations.push({
                priority: 'High',
                action: `Investigate and consider patching ${cve.label} (CVSS: ${cve.cvss_score}).`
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

    const scanProcess = spawn('node', ['orchestrator.js'], { 
        detached: false,
        stdio: 'pipe'
    });

    scanProcess.on('close', (code) => {
        const job = activeScanJobs.get(jobId);
        if (job) {
            job.status = code === 0 ? 'completed' : 'failed';
            job.endTime = new Date();
        }
    });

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
        const assets = await getAssetInventory();
        const vulnerabilities = await getVulnerabilityAnalysis();
        const threats = await getThreatIntelligence();
        const criticalPaths = await traceCriticalPaths();
        const completeCriticalPaths = criticalPaths.criticalPaths.filter(p => p.isComplete);
        const riskScore = calculateRiskScore(vulnerabilities, threats, criticalPaths);

        const reportData = {
            domain: 'scanme.nmap.org',
            metrics: {
                hosts: assets.hosts.length,
                services: assets.services.length,
                cves: vulnerabilities.cves.length,
                exploits: threats.exploits.length,
                criticalPaths: completeCriticalPaths.length
            },
            cveSeverity: vulnerabilities.cves.map(cve => ({ 
                id: cve.label, 
                score: cve.cvss_score 
            })),
            riskScore
        };

        await generatePDF(reportData, res);
    } catch (error) {
        console.error('PDF generation error:', error);
        res.status(500).json({ error: 'Failed to generate PDF' });
    }
});

app.get('/api/export/csv', async (req, res) => {
    try {
        const assets = await getAssetInventory();
        const vulnerabilities = await getVulnerabilityAnalysis();
        const threats = await getThreatIntelligence();
        const criticalPaths = await traceCriticalPaths();
        const completeCriticalPaths = criticalPaths.criticalPaths.filter(p => p.isComplete);
        const riskScore = calculateRiskScore(vulnerabilities, threats, criticalPaths);

        const reportData = {
            domain: 'scanme.nmap.org',
            metrics: {
                hosts: assets.hosts.length,
                services: assets.services.length,
                cves: vulnerabilities.cves.length,
                exploits: threats.exploits.length,
                criticalPaths: completeCriticalPaths.length
            },
            cveSeverity: vulnerabilities.cves.map(cve => ({ 
                id: cve.label, 
                score: cve.cvss_score 
            })),
            riskScore
        };

        await generateCSV(reportData, res);
    } catch (error) {
        console.error('CSV generation error:', error);
        res.status(500).json({ error: 'Failed to generate CSV' });
    }
});

app.post('/api/chatbot', async (req, res) => {
    try {
        const { query } = req.body;
        
        if (!query) {
            return res.status(400).json({ error: 'Query is required' });
        }

        const lowerQuery = query.toLowerCase();
        let response = '';

        if (lowerQuery.includes('critical') || lowerQuery.includes('most dangerous') || lowerQuery.includes('worst')) {
            const cve = await getMostCriticalVulnerability();
            if (cve) {
                response = `The most critical vulnerability is ${cve.label} with a CVSS score of ${cve.cvss_score}. This is a ${cve.cvss_score >= 9 ? 'CRITICAL' : 'HIGH'} severity issue that requires immediate attention.`;
            } else {
                response = 'No critical vulnerabilities found in the current scan.';
            }
        } else if (lowerQuery.includes('service') || lowerQuery.includes('exposed')) {
            const services = await getExposedServices();
            if (services.length > 0) {
                response = `Found ${services.length} exposed services: ${services.slice(0, 3).map(s => s.label).join(', ')}${services.length > 3 ? '...' : ''}`;
            } else {
                response = 'No exposed services found.';
            }
        } else if (lowerQuery.includes('exploit')) {
            const exploits = await getExploitsForCriticalCVEs();
            if (exploits.length > 0) {
                const withExploits = exploits.filter(e => e.exploit);
                response = `Found ${withExploits.length} critical CVEs with known exploits. ${withExploits.length > 0 ? 'Immediate patching recommended.' : ''}`;
            } else {
                response = 'No exploitable critical vulnerabilities found.';
            }
        } else if (lowerQuery.match(/cve-\d{4}-\d+/i)) {
            const cveId = lowerQuery.match(/cve-\d{4}-\d+/i)[0].toUpperCase();
            const db = admin.firestore();
            const cveDoc = await db.collection('graph_nodes').doc(cveId).get();
            
            if (cveDoc.exists) {
                const cve = cveDoc.data();
                response = `${cve.label}: CVSS Score ${cve.cvss_score}. Severity: ${cve.cvss_score >= 9 ? 'CRITICAL' : cve.cvss_score >= 7 ? 'HIGH' : cve.cvss_score >= 4 ? 'MEDIUM' : 'LOW'}. Recommendation: Apply security patches immediately.`;
            } else {
                response = `CVE ${cveId} not found in current scan results.`;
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

app.post('/api/feedback', async (req, res) => {
    try {
        const { rating, comment } = req.body;
        
        if (!rating) {
            return res.status(400).json({ error: 'Rating is required' });
        }

        const db = admin.firestore();
        await db.collection('feedback').add({
            rating,
            comment: comment || '',
            timestamp: new Date(),
            userAgent: req.headers['user-agent']
        });

        res.json({ success: true, message: 'Feedback submitted successfully' });
    } catch (error) {
        console.error('Feedback submission error:', error);
        res.status(500).json({ error: 'Failed to submit feedback' });
    }
});

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
  console.log(`Frontend running at http://localhost:${port}`);
});
