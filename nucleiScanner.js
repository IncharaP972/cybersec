
const { exec } = require('child_process');
const fs = require('fs');

const target = process.argv[2];

if (!target) {
  console.error('Usage: node nucleiScanner.js <target>');
  process.exit(1);
}

// Find nuclei executable
const nucleiPaths = [
  'nuclei', // If in PATH
  'C:\\SecurityTools\\nuclei.exe',
  'C:\\Program Files\\nuclei\\nuclei.exe'
];

let nucleiPath = 'nuclei';
for (const path of nucleiPaths) {
  if (path.includes('\\')) {
    if (fs.existsSync(path)) {
      nucleiPath = `"${path}"`;
      break;
    }
  }
}

// The -jsonl flag outputs results in JSON Lines format (one JSON object per line).
// The -silent flag suppresses noisy metadata that isn't part of the JSON output.
// -severity critical,high,medium - Only scan for important vulnerabilities
const command = `${nucleiPath} -u http://${target} -jsonl -silent -severity critical,high,medium`;

console.error(`Running: ${command}`); // Use stderr so it doesn't mix with JSON output

exec(command, { timeout: 300000 }, (error, stdout, stderr) => {
    if (error && !stdout) {
        console.error(`Nuclei error: ${error.message}`);
        // Output empty JSON array so orchestrator doesn't fail
        console.log(JSON.stringify({ vulnerabilities: [] }));
        return;
    }
    
    // Parse JSONL output and convert to JSON array
    if (stdout && stdout.trim()) {
        const lines = stdout.trim().split('\n');
        const vulnerabilities = [];
        
        lines.forEach(line => {
            try {
                const vuln = JSON.parse(line);
                vulnerabilities.push({
                    cve: vuln.info?.classification?.['cve-id']?.[0] || vuln.info?.name || 'UNKNOWN',
                    severity: vuln.info?.severity || 'medium',
                    name: vuln.info?.name || 'Unknown vulnerability',
                    description: vuln.info?.description || 'No description',
                    matched: vuln.matched || target
                });
            } catch (e) {
                // Skip invalid JSON lines
            }
        });
        
        console.log(JSON.stringify({ vulnerabilities }));
    } else {
        // No vulnerabilities found
        console.log(JSON.stringify({ vulnerabilities: [] }));
    }
});
