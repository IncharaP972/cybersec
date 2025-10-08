const util = require('util');
const exec = util.promisify(require('child_process').exec);

async function runGobuster(domain) {
    console.log(`Running Gobuster for: ${domain}`);
    const command = `gobuster dir -u ${domain} -w /usr/share/wordlists/dirb/common.txt -o /tmp/gobuster_output.txt`;
    try {
        await exec(command);
        // Gobuster output is not easily parsable as JSON, so we'll return the path to the output file for now.
        return '/tmp/gobuster_output.txt';
    } catch (error) {
        console.error(`Error running Gobuster for ${domain}:`, error);
        return null;
    }
}

module.exports = { runGobuster };
