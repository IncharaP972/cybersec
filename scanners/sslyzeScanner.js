const util = require('util');
const exec = util.promisify(require('child_process').exec);
const fs = require('fs');

async function runSslyze(domain) {
    console.log(`Running Sslyze for: ${domain}`);
    const command = `sslyze --json_out=/tmp/sslyze_output.json ${domain}`;
    try {
        await exec(command);
        const output = fs.readFileSync('/tmp/sslyze_output.json', 'utf-8');
        return JSON.parse(output);
    } catch (error) {
        console.error(`Error running Sslyze for ${domain}:`, error);
        return null;
    }
}

module.exports = { runSslyze };
