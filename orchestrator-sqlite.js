const { exec } = require('child_process');
const fs = require('fs');
const dbModule = require('./database-sqljs');

// Initialize database
let dbReady = false;
dbModule.initDatabase().then(() => {
    dbReady = true;
    console.log('✅ Database initialized for orchestrator');
    main();
}).catch(err => {
    console.error('Database initialization error:', err);
    process.exit(1);
});

// A function that wraps the exec call in a Promise
function runScanner(command, tool) {
    return new Promise((resolve) => {
        console.log(`\n[${tool.toUpperCase()}] Running: ${command}`);
        exec(command, { timeout: 60000 }, (error, stdout, stderr) => {
            if (stderr) {
                console.warn(`[${tool.toUpperCase()}] Warning: ${stderr}`);
            }
            if (error && error.code !== 0) {
                console.error(`[${tool.toUpperCase()}] Error: ${error.message}`);
                resolve({ tool, output: stdout, hasError: true });
                return;
            }
            console.log(`[${tool.toUpperCase()}] Output length: ${stdout.length} bytes`);
            if (stdout.trim()) {
                console.log(`[${tool.toUpperCase()}] Output preview:\n${stdout.substring(0, 500)}...`);
            }
            resolve({ tool, output: stdout });
        });
    });
}

async function processResults(output, tool, host) {
    if (!output || output.trim().length === 0) {
        console.log(`[${tool.toUpperCase()}] No output to process`);
        return;
    }

    try {
        // Try to parse JSON output - handle both array and object formats
        let data;
        const trimmed = output.trim();
        
        // Check if it's a JSON array (from localScanner)
        if (trimmed.startsWith('[')) {
            data = JSON.parse(trimmed);
            console.log(`[${tool.toUpperCase()}] Parsed JSON array with ${data.length} items`);
            
            // Nmap results - array of port objects
            if (tool === 'local' && Array.isArray(data)) {
                // Store host first
                const hostId = `host-${host}`;
                dbModule.run(
                    'INSERT OR REPLACE INTO hosts (id, label) VALUES (?, ?)',
                    [hostId, host]
                );
                console.log(`[${tool.toUpperCase()}] Stored host: ${host}`);
                
                // Store each service
                data.forEach(port => {
                    const serviceId = `service-${host}-${port.port}`;
                    const serviceName = `${port.service || 'unknown'} (${port.port})`;
                    
                    console.log(`[${tool.toUpperCase()}] Storing service: ${serviceName}`);
                    dbModule.run(
                        'INSERT OR REPLACE INTO services (id, label, host_id, port, protocol) VALUES (?, ?, ?, ?, ?)',
                        [serviceId, serviceName, hostId, port.port, port.protocol || 'tcp']
                    );
                });
                
                dbModule.saveDatabase();
                console.log(`[${tool.toUpperCase()}] ✅ Stored ${data.length} services for ${host}`);
            }
        } else {
            // Parse as object (from nucleiScanner)
            data = JSON.parse(trimmed);
            console.log(`[${tool.toUpperCase()}] Parsed JSON object`);
            
            if (tool === 'nuclei' && data.vulnerabilities) {
                // Nuclei results - store CVEs
                console.log(`[${tool.toUpperCase()}] Found ${data.vulnerabilities.length} vulnerabilities`);
                data.vulnerabilities.forEach(vuln => {
                    const cveId = vuln.cve || `VULN-${Date.now()}`;
                    const severity = vuln.severity === 'critical' ? 10.0 : 
                                   vuln.severity === 'high' ? 8.0 : 
                                   vuln.severity === 'medium' ? 5.0 : 3.0;
                    
                    console.log(`[${tool.toUpperCase()}] Storing vulnerability: ${cveId} (${vuln.severity})`);
                    dbModule.run(
                        'INSERT OR REPLACE INTO cves (id, label, cvss_score, description) VALUES (?, ?, ?, ?)',
                        [cveId, cveId, severity, vuln.description || vuln.name || 'No description']
                    );
                });
                
                dbModule.saveDatabase();
                console.log(`[${tool.toUpperCase()}] ✅ Stored ${data.vulnerabilities.length} CVEs`);
            }
        }

    } catch (e) {
        console.log(`[${tool.toUpperCase()}] Parse error: ${e.message}`);
        console.log(`[${tool.toUpperCase()}] Raw output:\n${output.substring(0, 500)}`);
    }
}

async function main() {
    if (!dbReady) {
        console.log('Waiting for database...');
        return;
    }

    const hosts = fs.readFileSync('hosts.txt', 'utf8').split('\n').filter(Boolean);
    const allPromises = [];

    console.log(`\n========================================`);
    console.log(`🚀 Starting scans for ${hosts.length} host(s)...`);
    console.log(`========================================\n`);

    for (const host of hosts) {
        console.log(`\n📍 Target: ${host}`);
        
        const scanners = {
            local: `node localScanner.js ${host}`,
            nuclei: `node nucleiScanner.js ${host}`,
            // Uncomment these if you have the tools installed:
            // nikto: `node niktoScanner.js ${host}`,
            // subfinder: `node subfinderScanner.js ${host}`,
            // ffuf: `node ffufScanner.js ${host}`,
            // gau: `node gauScanner.js ${host}`
        };

        for (const [tool, command] of Object.entries(scanners)) {
            const promise = runScanner(command, tool).then(async result => {
                if (result && !result.hasError) {
                    console.log(`\n[${tool.toUpperCase()}] ✅ Scan complete for ${host}`);
                    await processResults(result.output, result.tool, host);
                } else {
                    console.log(`\n[${tool.toUpperCase()}] ❌ Scan failed for ${host}`);
                }
            });
            allPromises.push(promise);
        }
    }

    try {
        await Promise.all(allPromises);
        console.log(`\n========================================`);
        console.log(`✅ All scans completed!`);
        console.log(`========================================\n`);
    } catch (error) {
        console.error(`\n❌ Error during scanning:`, error);
    }
}
// At the end of orchestrator-sqlite.js
module.exports = { runScan };
