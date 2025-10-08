const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const serviceAccount = require('./serviceAccountKey.json');

// Initialize Firebase Admin SDK if not already initialized
if (!require('firebase-admin').apps.length) {
  initializeApp({
    credential: cert(serviceAccount)
  });
}

const db = getFirestore();

async function getAssetInventory() {
  const hostsSnapshot = await db.collection('graph_nodes').where('type', '==', 'host').get();
  const hosts = hostsSnapshot.docs.map(doc => doc.data());

  const servicesSnapshot = await db.collection('graph_nodes').where('type', '==', 'service').get();
  const services = servicesSnapshot.docs.map(doc => doc.data());

  return { hosts, services };
}

async function getVulnerabilityAnalysis() {
  const cvesSnapshot = await db.collection('graph_nodes').where('type', '==', 'cve').orderBy('cvss_score', 'desc').get();
  const cves = cvesSnapshot.docs.map(doc => doc.data());
  return { cves };
}

async function getThreatIntelligence() {
  const exploitsSnapshot = await db.collection('graph_nodes').where('type', '==', 'exploit').get();
  const exploits = exploitsSnapshot.docs.map(doc => doc.data());
  return { exploits };
}

async function traceCriticalPaths() {
  const criticalPaths = [];
  const criticalCvesSnapshot = await db.collection('graph_nodes').where('type', '==', 'cve').where('cvss_score', '>=', 9.0).get();

  for (const doc of criticalCvesSnapshot.docs) {
    const cve = doc.data();
    const cveId = cve.id;

    const path = {
      cve: cve,
      service: null,
      host: null,
      exploit: null,
      isComplete: false,
      steps: [`- Tracing for ${cveId} (CVSS: ${cve.cvss_score})`]
    };

    const serviceEdgeSnapshot = await db.collection('graph_edges').where('target', '==', cveId).where('relation', '==', 'exposes').get();
    if (serviceEdgeSnapshot.empty) {
      path.steps.push('  - [!] Path broken: No service found exposing this CVE.');
      criticalPaths.push(path);
      continue;
    }
    const serviceId = serviceEdgeSnapshot.docs[0].data().source;
    const serviceDoc = await db.collection('graph_nodes').doc(serviceId).get();
    path.service = serviceDoc.data();
    path.steps.push(`  - Found service: ${path.service.label}`);

    const hostEdgeSnapshot = await db.collection('graph_edges').where('target', '==', serviceId).where('relation', '==', 'runs_service').get();
    if (hostEdgeSnapshot.empty) {
      path.steps.push(`  - [!] Path broken: No host found running service ${serviceId}`);
      criticalPaths.push(path);
      continue;
    }
    const hostId = hostEdgeSnapshot.docs[0].data().source;
    const hostDoc = await db.collection('graph_nodes').doc(hostId).get();
    path.host = hostDoc.data();
    path.steps.push(`  - Found host: ${path.host.label}`);

    const exploitEdgeSnapshot = await db.collection('graph_edges').where('source', '==', cveId).where('relation', '==', 'exploited_by').get();
    if (exploitEdgeSnapshot.empty) {
      path.steps.push(`  - [!] Path broken: No exploit found for CVE ${cveId}`);
      criticalPaths.push(path);
      continue;
    }
    const exploitId = exploitEdgeSnapshot.docs[0].data().target;
    const exploitDoc = await db.collection('graph_nodes').doc(exploitId).get();
    path.exploit = exploitDoc.data();
    path.steps.push(`  - 🔥 Found exploit: ${path.exploit.label}`);
    path.isComplete = true;
    
    criticalPaths.push(path);
  }
  return { criticalPaths };
}


// Main function to generate full report (for CLI use)
async function generateReport() {
    console.log('# Security Intelligence Report');
    console.log('----------------------------------');

    const { hosts, services } = await getAssetInventory();
    console.log('\n## 1. Asset Inventory');
    console.log('\n### Hosts Scanned (' + hosts.length + ')');
    hosts.forEach(h => console.log('  - ' + h.label));
    console.log('\n### Services Detected (' + services.length + ')');
    services.forEach(s => console.log('  - ' + s.label));

    const { cves } = await getVulnerabilityAnalysis();
    console.log('\n## 2. Vulnerability Analysis');
    console.log('\n### CVEs Found (' + cves.length + ')');
    cves.forEach(c => console.log('  - ' + c.label + ' (CVSS: ' + c.cvss_score + ')'));

    const { exploits } = await getThreatIntelligence();
    console.log('\n## 3. Threat Intelligence');
    console.log('\n### Exploits Linked (' + exploits.length + ')');
    exploits.forEach(e => console.log('  - ' + e.label));

    const { criticalPaths } = await traceCriticalPaths();
    console.log('\n## 4. Triage & Diagnosis');
    console.log('\n### Critical Attack Path Trace (CVSS >= 9.0)');
    criticalPaths.forEach(p => {
        console.log('\n--- Tracing for ' + p.cve.id + ' (CVSS: ' + p.cve.cvss_score + ') ---');
        if (p.isComplete) {
            console.log('  🔥 Critical Path Found!');
            console.log('    Host: ' + p.host.label);
            console.log('    -> Service: ' + p.service.label);
            console.log('    -> CVE: ' + p.cve.label + ' (CVSS: ' + p.cve.cvss_score + ')');
            console.log('    -> Exploit: ' + p.exploit.label);
        } else {
            console.log(p.steps[p.steps.length - 1]);
        }
    });
}

module.exports = {
  getAssetInventory,
  getVulnerabilityAnalysis,
  getThreatIntelligence,
  traceCriticalPaths,
  generateReport
};

// If called directly from CLI, run the report
if (require.main === module) {
  generateReport().catch(console.error);
}
