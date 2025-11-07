const { exec } = require('child_process');
const xml2js = require('xml2js');
const fs = require('fs');

const target = process.argv[2];
if (!target) {
  console.error('Usage: node localScanner.js <target>');
  process.exit(1);
}

// Try to find nmap in common locations
const nmapPaths = [
  'nmap', // If in PATH
  'C:\\Program Files (x86)\\Nmap\\nmap.exe',
  'C:\\Program Files\\Nmap\\nmap.exe'
];

let nmapPath = 'nmap';
for (const path of nmapPaths) {
  if (path.includes('\\')) {
    if (fs.existsSync(path)) {
      nmapPath = `"${path}"`;
      break;
    }
  } else {
    nmapPath = path;
  }
}

const nmapCommand = `${nmapPath} -sV -oX - ${target}`;
console.error(`Running: ${nmapCommand}`); // Use stderr so it doesn't mix with JSON output

exec(nmapCommand, { timeout: 120000 }, (error, stdout, stderr) => {
    if (error && !stdout) {
        console.error(`Nmap execution error: ${error.message}`);
        // Output empty array so orchestrator doesn't fail
        console.log('[]');
        return;
    }
    
    if (!stdout || stdout.trim().length === 0) {
        console.error('Nmap returned no output - target may be blocking scans');
        console.log('[]');
        return;
    }

    xml2js.parseString(stdout, (err, result) => {
        if (err) {
            // Don't log, the output will be empty and the orchestrator will continue
            return;
        }

        if (!result.nmaprun.host || result.nmaprun.host.length === 0) {
            // No host found, output nothing
            return;
        }

        const host = result.nmaprun.host[0];
        const findings = [];

        if (host.ports && host.ports[0].port && host.ports[0].port.length > 0) {
            host.ports[0].port.forEach(port => {
                if (port.state[0].$.state === 'open') {
                    const service = port.service ? port.service[0] : null;
                    findings.push({
                        host: host.address[0].$.addr,
                        port: port.$.portid,
                        service: service && service.$ ? service.$.name : 'unknown',
                        protocol: port.$.protocol,
                        status: port.state[0].$.state,
                        product: service && service.$ && service.$.product ? service.$.product : null,
                        version: service && service.$ && service.$.version ? service.$.version : null,
                    });
                }
            });
        }
        // Output the findings as a JSON string to be processed by the orchestrator
        if(findings.length > 0){
            console.log(JSON.stringify(findings));
        }
    });
});
