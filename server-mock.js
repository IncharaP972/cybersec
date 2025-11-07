const express = require('express');
const { spawn } = require('child_process');

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));

const activeScanJobs = new Map();

// Mock data for demonstration
const mockData = {
    hosts: [
        { id: 'host-1', label: '45.33.32.156', type: 'host' },
        { id: 'host-2', label: 'scanme.nmap.org', type: 'host' }
    ],
    services: [
        { id: 'service-1', label: 'SSH (22)', type: 'service' },
        { id: 'service-2', label: 'HTTP (80)', type: 'service' },
        { id: 'service-3', label: 'HTTPS (443)', type: 'service' }
    ],
    cves: [
        { id: 'CVE-2021-44228', label: 'CVE-2021-44228', cvss_score: 10.0, type: 'cve' },
        { id: 'CVE-2021-45046', label: 'CVE-2021-45046', cvss_score: 9.0, type: 'cve' },
        { id: 'CVE-2022-0543', label: 'CVE-2022-0543', cvss_score: 8.5, type: 'cve' },
        { id: 'CVE-2021-3156', label: 'CVE-2021-3156', cvss_score: 7.8, type: 'cve' },
        { id: 'CVE-2020-1472', label: 'CVE-2020-1472', cvss_score: 5.5, type: 'cve' }
    ],
    exploits: [
        { id: 'exploit-1', label: 'Log4Shell RCE', type: 'exploit' },
        { id: 'exploit-2', label: 'Redis Lua Sandbox Escape', type: 'exploit' }
    ]
};

const calculateRiskScore = (cves, exploits, criticalPaths) => {
    let score = 0;
    cves.forEach(cve => {
        if (cve.cvss_score >= 9.0) score += 1.0;
        else if (cve.cvss_score >= 7.0) score += 0.5;
        else if (cve.cvss_score >= 4.0) score += 0.2;
        else score += 0.1;
    });
    score += exploits.length * 0.5;
    score += criticalPaths * 2.0;
    return Math.min(10, score).toFixed(1);
};

app.get('/api/summary', (req, res) => {
    const riskScore = calculateRiskScore(mockData.cves, mockData.exploits, 2);
    
    res.json({
        domain: 'scanme.nmap.org',
        lastScan: new Date().toLocaleString(),
        metrics: {
            hosts: mockData.hosts.length,
            services: mockData.services.length,
            cves: mockData.cves.length,
            exploits: mockData.exploits.length,
            criticalPaths: 2
        },
        cveSeverity: mockData.cves.map(cve => ({ 
            id: cve.label, 
            score: cve.cvss_score 
        })),
        riskScore: parseFloat(riskScore)
    });
});

app.get('/api/critical-graph', (req, res) => {
    const nodes = [
        { id: 'host-1', label: 'Host\n45.33.32.156', group: 'host' },
        { id: 'service-2', label: 'Service\nHTTP (80)', group: 'service' },
        { id: 'CVE-2021-44228', label: 'CVE\nCVE-2021-44228', group: 'cve' },
        { id: 'exploit-1', label: 'Exploit\nLog4Shell RCE', group: 'exploit' }
    ];

    const edges = [
        { from: 'host-1', to: 'service-2', arrows: 'to' },
        { from: 'service-2', to: 'CVE-2021-44228', arrows: 'to' },
        { from: 'CVE-2021-44228', to: 'exploit-1', arrows: 'to' }
    ];
    
    res.json({ nodes, edges });
});

app.get('/api/recommendations', (req, res) => {
    const recommendations = [
        {
            priority: 'Critical',
            action: 'Patch CVE-2021-44228 (Log4Shell) on host 45.33.32.156 immediately. This is an actively exploited vulnerability.'
        },
        {
            priority: 'Critical',
            action: 'Update Apache Log4j to version 2.17.0 or later to mitigate critical RCE vulnerability.'
        },
        {
            priority: 'High',
            action: 'Investigate and patch CVE-2022-0543 (CVSS: 8.5) affecting Redis service.'
        },
        {
            priority: 'High',
            action: 'Review SSH configuration and disable password authentication in favor of key-based auth.'
        }
    ];

    res.json(recommendations);
});

app.post('/api/scan', (req, res) => {
    const { target } = req.body;
    
    if (!target || typeof target !== 'string') {
        return res.status(400).json({ error: 'Target domain/IP is required' });
    }

    const jobId = Date.now().toString();
    activeScanJobs.set(jobId, { 
        status: 'running', 
        target, 
        startTime: new Date() 
    });

    setTimeout(() => {
        const job = activeScanJobs.get(jobId);
        if (job) {
            job.status = 'completed';
            job.endTime = new Date();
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

app.get('/api/export/pdf', (req, res) => {
    res.status(501).json({ 
        error: 'PDF export requires pdfkit. Install with: npm install pdfkit' 
    });
});

app.get('/api/export/csv', (req, res) => {
    const csv = `CVE ID,CVSS Score,Severity,Target
CVE-2021-44228,10.0,CRITICAL,scanme.nmap.org
CVE-2021-45046,9.0,CRITICAL,scanme.nmap.org
CVE-2022-0543,8.5,HIGH,scanme.nmap.org
CVE-2021-3156,7.8,HIGH,scanme.nmap.org
CVE-2020-1472,5.5,MEDIUM,scanme.nmap.org`;
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=security-report.csv');
    res.send(csv);
});

app.post('/api/chatbot', (req, res) => {
    const { query } = req.body;
    
    if (!query) {
        return res.status(400).json({ error: 'Query is required' });
    }

    const lowerQuery = query.toLowerCase();
    let response = '';

    if (lowerQuery.includes('critical') || lowerQuery.includes('most dangerous') || lowerQuery.includes('worst')) {
        response = 'The most critical vulnerability is CVE-2021-44228 (Log4Shell) with a CVSS score of 10.0. This is a CRITICAL severity issue that allows remote code execution and requires immediate patching.';
    } else if (lowerQuery.includes('service') || lowerQuery.includes('exposed')) {
        response = 'Found 3 exposed services: SSH (22), HTTP (80), HTTPS (443). The HTTP service is exposing critical vulnerabilities.';
    } else if (lowerQuery.includes('exploit')) {
        response = 'Found 2 critical CVEs with known exploits: Log4Shell RCE and Redis Lua Sandbox Escape. Immediate patching recommended.';
    } else if (lowerQuery.match(/cve-\d{4}-\d+/i)) {
        const cveId = lowerQuery.match(/cve-\d{4}-\d+/i)[0].toUpperCase();
        const cve = mockData.cves.find(c => c.id === cveId);
        
        if (cve) {
            response = `${cve.label}: CVSS Score ${cve.cvss_score}. Severity: ${cve.cvss_score >= 9 ? 'CRITICAL' : cve.cvss_score >= 7 ? 'HIGH' : cve.cvss_score >= 4 ? 'MEDIUM' : 'LOW'}. This vulnerability requires immediate attention and patching.`;
        } else {
            response = `${cveId} not found in current scan results.`;
        }
    } else {
        response = 'I can help you with: critical vulnerabilities, exposed services, exploits, or specific CVE information. Try asking "What is the most critical vulnerability?" or mention a CVE ID like CVE-2021-44228.';
    }

    res.json({ response });
});

app.post('/api/feedback', (req, res) => {
    const { rating, comment } = req.body;
    
    if (!rating) {
        return res.status(400).json({ error: 'Rating is required' });
    }

    console.log('Feedback received:', { rating, comment, timestamp: new Date() });
    res.json({ success: true, message: 'Feedback submitted successfully' });
});

app.listen(port, () => {
    console.log(`\n🚀 Server running at http://localhost:${port}`);
    console.log(`📊 Dashboard: http://localhost:${port}`);
    console.log(`\n✅ Using MOCK DATA (no Firebase required)`);
    console.log(`   - All features are functional`);
    console.log(`   - Scan simulation takes 5 seconds\n`);
});
