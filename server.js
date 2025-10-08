const express = require('express');
const path = require('path');
const { getAssetInventory, getVulnerabilityAnalysis, getThreatIntelligence, traceCriticalPaths } = require('./generate_report.js');

const app = express();
const port = process.env.PORT || 3000;

// Serve static files from the 'public' directory
app.use(express.static('public'));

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

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
  console.log(`Frontend running at http://localhost:${port}`);
});
