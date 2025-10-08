const xml2js = require('xml2js');

/**
 * Normalizes Nmap XML output into a structured format.
 * @param {string} data The Nmap XML output.
 * @returns {Promise<Array<Object>>} A promise that resolves to an array of findings.
 */
async function normalizeNmap(data) {
    console.log('Normalizing Nmap data...');
    try {
        const parser = new xml2js.Parser();
        const result = await parser.parseStringPromise(data);
        const findings = [];

        if (result.nmaprun && result.nmaprun.host) {
            for (const host of result.nmaprun.host) {
                const address = host.address[0].$.addr;
                if (host.ports && host.ports[0].port) {
                    for (const port of host.ports[0].port) {
                        findings.push({
                            type: 'nmap',
                            host: address,
                            port: port.$.portid,
                            protocol: port.$.protocol,
                            service: port.service ? port.service[0].$.name : 'unknown',
                            product: port.service && port.service[0].$.product ? port.service[0].$.product : '',
                            version: port.service && port.service[0].$.version ? port.service[0].$.version : '',
                            raw: port
                        });
                    }
                }
            }
        }
        return findings;
    } catch (error) {
        console.error('Error parsing Nmap XML:', error);
        return [];
    }
}

/**
 * Normalizes Nikto JSON output.
 * @param {Object} data The Nikto JSON output.
 * @param {string} domain The domain scanned.
 * @returns {Array<Object>} An array of findings.
 */
function normalizeNikto(data, domain) {
    console.log(`Normalizing Nikto data for ${domain}...`);
    if (data && data.vulnerabilities) {
        const host = data.host || domain;
        return data.vulnerabilities.map(v => ({ type: 'nikto', host, ...v }));
    }
    return [];
}

/**
 * Normalizes Nuclei JSON output.
 * @param {Object} data The Nuclei JSON output.
 * @param {string} domain The domain scanned.
 * @returns {Array<Object>} An array containing a single finding.
 */
function normalizeNuclei(data, domain) {
    console.log(`Normalizing Nuclei data for ${domain}...`);
    if (data) {
        const host = data.host || domain;
        return [{ type: 'nuclei', host, ...data }];
    }
    return [];
}

/**
 * Normalizes Gobuster text output.
 * @param {string} data The Gobuster text output.
 * @param {string} domain The domain scanned.
 * @returns {Array<Object>} An array of findings.
 */
function normalizeGobuster(data, domain) {
    console.log(`Normalizing Gobuster data for ${domain}...`);
    const findings = [];
    const lines = data.split('\n');
    const regex = /(.+) \(Status: (\d{3})\)/;

    for (const line of lines) {
        const match = line.match(regex);
        if (match) {
            findings.push({
                type: 'gobuster',
                host: domain,
                path: match[1].trim(),
                status: parseInt(match[2], 10)
            });
        }
    }
    return findings;
}

/**
 * Normalizes Sslyze JSON output.
 * @param {Object} data The Sslyze JSON output.
 * @param {string} domain The domain scanned.
 * @returns {Array<Object>} An array of findings.
 */
function normalizeSslyze(data, domain) {
    console.log(`Normalizing Sslyze data for ${domain}...`);
    if (data && data.server_scan_results) {
        return data.server_scan_results.map(result => {
            const host = result.server_info?.server_location?.hostname || domain;
            return {
                type: 'sslyze',
                host: host,
                ...result
            };
        });
    }
    return [];
}

/**
 * Dynamically normalizes a scan result based on the scanner type.
 * @param {{scanner: string, domain: string, data: any}} result The structured scan result.
 * @returns {Promise<Array<Object>>} A promise that resolves to an array of findings.
 */
async function normalizeScanResult(result) {
    const { scanner, domain, data } = result;

    if (!data) {
        return [];
    }

    switch (scanner) {
        case 'nmap':
            return await normalizeNmap(data);
        case 'nikto':
            return normalizeNikto(data, domain);
        case 'nuclei':
            return normalizeNuclei(data, domain);
        case 'gobuster':
            return normalizeGobuster(data, domain);
        case 'sslyze':
            return normalizeSslyze(data, domain);
        default:
            console.log('Unknown scanner type:', scanner);
            return [];
    }
}

module.exports = { normalizeScanResult };
