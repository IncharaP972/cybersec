
const { exec } = require('child_process');
const xml2js = require('xml2js');

const target = process.argv[2];
if (!target) {
    console.error('Error: Please provide a target IP address or domain.');
    process.exit(1);
}

// Run Nmap with service detection and XML output
exec(`nmap -sV -oX - ${target}`, (error, stdout, stderr) => {
    if (error && !stdout) {
        console.error(`Nmap execution error: ${error.message}`);
        return;
    }
    if (stderr && !stderr.includes("Note: Host seems down")) {
        // Don't log warnings to stderr, let the orchestrator handle it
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
