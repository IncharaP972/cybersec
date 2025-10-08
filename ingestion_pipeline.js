const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const serviceAccount = require('./serviceAccountKey.json');
const fs = require('fs');
const util = require('util');
const exec = util.promisify(require('child_process').exec);

const { runNikto } = require('./scanners/niktoScanner');
const { runNuclei } = require('./scanners/nucleiScanner');
const { runGobuster } = require('./scanners/gobusterScanner');
const { runSslyze } = require('./scanners/sslyzeScanner');
const { normalizeAndStore } = require('./normalizeAndStore');

// Initialize Firebase Admin SDK
initializeApp({
  credential: cert(serviceAccount)
});

/**
 * Runs scanners against a domain and returns a structured array of scanner outputs.
 * @param {string} domain The domain to scan.
 * @returns {Promise<Array<{scanner: string, domain: string, data: any}>>} A promise that resolves to an array of structured scanner outputs.
 */
async function runScanners(domain) {
    console.log(`Running scans for: ${domain}`);
    
    const nmapCommand = `nmap -T4 -A -v ${domain} -oX /tmp/nmap_output.xml`;
    let nmapOutput = null;
    try {
        await exec(nmapCommand);
        nmapOutput = fs.readFileSync('/tmp/nmap_output.xml', 'utf-8');
    } catch (error) {
        console.error(`Error running Nmap for ${domain}:`, error);
    }

    const [niktoResults, nucleiResults, gobusterOutput, sslyzeResults] = await Promise.all([
        runNikto(domain),
        runNuclei(domain),
        runGobuster(domain),
        runSslyze(domain)
    ]);

    const results = [
        { scanner: 'nmap', domain, data: nmapOutput },
        { scanner: 'nikto', domain, data: niktoResults },
        ...nucleiResults.map(data => ({ scanner: 'nuclei', domain, data })),
        { scanner: 'gobuster', domain, data: gobusterOutput },
        { scanner: 'sslyze', domain, data: sslyzeResults }
    ].filter(result => result.data);
    
    return results;
}


/**
 * Orchestrates the full recon-to-graph ingestion process for a given domain.
 * @param {string} domain The domain to ingest.
 */
async function ingestDomain(domain) {
  console.log(`--- Starting ingestion for ${domain} ---`);

  const scanResults = await runScanners(domain);
  await normalizeAndStore(scanResults);

  console.log(`
--- Ingestion complete for ${domain} ---
`);
}

// Run the pipeline for each domain in hosts.txt
const hosts = fs.readFileSync('hosts.txt', 'utf-8').split('\n').filter(Boolean);
for (const host of hosts) {
    ingestDomain(host.trim()).catch(console.error);
}
