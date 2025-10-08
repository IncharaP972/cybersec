const util = require('util');
const exec = util.promisify(require('child_process').exec);
const fs = require('fs');

async function runNuclei(domain) {
    console.log(`Running Nuclei for: ${domain}`);
    const command = `nuclei -u ${domain} -j -o /tmp/nuclei_output.json`;
    try {
        await exec(command);
        const output = fs.readFileSync('/tmp/nuclei_output.json', 'utf-8');
        return output.split('\n').filter(Boolean).map(JSON.parse);
    } catch (error) {
        console.error(`Error running Nuclei for ${domain}:`, error);
        return [];
    }
}

module.exports = { runNuclei };
