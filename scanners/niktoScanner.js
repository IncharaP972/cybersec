const util = require('util');
const exec = util.promisify(require('child_process').exec);
const fs = require('fs');

async function runNikto(domain) {
    console.log(`Running Nikto for: ${domain}`);
    const command = `nikto -h ${domain} -o /tmp/nikto_output.json -Format json`;
    try {
        await exec(command);
        const output = fs.readFileSync('/tmp/nikto_output.json', 'utf-8');
        return JSON.parse(output);
    } catch (error) {
        // Nikto exits with a non-zero code if it finds vulnerabilities.
        // We need to check if the output file was created.
        if (fs.existsSync('/tmp/nikto_output.json')) {
            const output = fs.readFileSync('/tmp/nikto_output.json', 'utf-8');
            return JSON.parse(output);
        }
        console.error(`Error running Nikto for ${domain}:`, error);
        return null;
    }
}

module.exports = { runNikto };
