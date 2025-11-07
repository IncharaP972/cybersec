const express = require('express');
const path = require('path');
const fs = require('fs');
const dbModule = require('./database-sqljs');
const { exec } = require('child_process');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.static('public'));

// Track if database is ready
let dbReady = false;

// Initialize database
dbModule.initDatabase().then(() => {
    dbReady = true;
    console.log('✅ Database initialized');
}).catch(err => {
    console.error('❌ Database initialization failed:', err);
    process.exit(1);
});

// Helper function to calculate risk score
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

// API Endpoints
app.get('/api/summary', (req, res) => {
    console.log('\n[API] ===== /api/summary called =====');
    console.log('[API] Database ready:', dbReady);
    if (!dbReady) {
        console.log('[API] ERROR: Database not ready!');
        return res.status(503).json({ error: 'Database not ready' });
    }
    
    try {
        console.log('[API] Querying database...');
        
        // Get the most recent scan target
        const recentScan = dbModule.query('SELECT target FROM scan_jobs ORDER BY start_time DESC LIMIT 1')[0];
        const currentTarget = recentScan ? recentScan.target : 'scanme.nmap.org';
        console.log('[API] Current target:', currentTarget);

        // Get data only for the current target
        const hosts = dbModule.query(`
            SELECT * FROM hosts 
            WHERE label = ? OR id = ?
        `, [currentTarget, `host-${currentTarget}`]);

        const services = dbModule.query(`
            SELECT s.* FROM services s
            JOIN hosts h ON s.host_id = h.id
            WHERE h.label = ? OR h.id = ?
        `, [currentTarget, `host-${currentTarget}`]);

        const cves = dbModule.query(`
            SELECT DISTINCT c.* FROM cves c
            JOIN edges e ON c.id = e.source OR c.id = e.target
            JOIN services s ON e.source = s.id OR e.target = s.id
            JOIN hosts h ON s.host_id = h.id
            WHERE h.label = ? OR h.id = ?
            ORDER BY c.cvss_score DESC
        `, [currentTarget, `host-${currentTarget}`]);

        const exploits = dbModule.query(`
            SELECT e.* FROM exploits e
            JOIN edges ed ON e.id = ed.source OR e.id = ed.target
            JOIN cves c ON ed.source = c.id OR ed.target = c.id
            JOIN edges e2 ON c.id = e2.source OR c.id = e2.target
            JOIN services s ON e2.source = s.id OR e2.target = s.id
            JOIN hosts h ON s.host_id = h.id
            WHERE h.label = ? OR h.id = ?
        `, [currentTarget, `host-${currentTarget}`]);

        const criticalPaths = dbModule.query(`
            SELECT COUNT(DISTINCT c.id) as count
            FROM cves c
            JOIN edges e ON c.id = e.source
            JOIN exploits ex ON e.target = ex.id
            JOIN edges e2 ON c.id = e2.source
            JOIN services s ON e2.target = s.id
            JOIN hosts h ON s.host_id = h.id
            WHERE (h.label = ? OR h.id = ?) AND c.cvss_score >= 9.0
        `, [currentTarget, `host-${currentTarget}`])[0]?.count || 0;

        const riskScore = calculateRiskScore(cves, exploits.length, criticalPaths);
        console.log('[API] Risk score calculated:', riskScore);

        const responseData = {
            domain: currentTarget,
            lastScan: new Date().toLocaleString(),
            metrics: {
                hosts: Math.min(1, hosts.length), // Max 1 since we're filtering by target
                services: services.length,
                cves: cves.length,
                exploits: exploits.length,
                criticalPaths: criticalPaths
            },
            cveSeverity: cves.map(cve => ({ 
                id: cve.id, 
                score: cve.cvss_score,
                name: cve.label || 'Unknown CVE'
            })),
            riskScore: parseFloat(riskScore)
        };

        console.log('[API] Sending response:', JSON.stringify(responseData, null, 2));
        res.json(responseData);
    } catch (error) {
        console.error('[API] ERROR fetching summary:', error);
        console.error('[API] Stack trace:', error.stack);
        res.status(500).json({ error: 'Failed to fetch summary data' });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`\n🚀 Server running at http://localhost:${PORT}`);
    console.log(`📊 Dashboard: http://localhost:${PORT}\n`);
    
    if (process.env.NODE_ENV !== 'production') {
        console.log('✅ Using SQL.js (Pure JavaScript SQLite)');
        console.log('   - No compilation required');
        console.log('   - Works on all platforms\n');
    }

    console.log('Press Ctrl+C to stop the server\n');
});