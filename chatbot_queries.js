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

/**
 * Finds the most critical vulnerability based on CVSS score.
 * @returns {Promise<object|null>} The most critical CVE object or null.
 */
async function getMostCriticalVulnerability() {
  const cvesSnapshot = await db.collection('graph_nodes')
    .where('type', '==', 'cve')
    .orderBy('cvss_score', 'desc')
    .limit(1)
    .get();

  if (cvesSnapshot.empty) {
    return null;
  }

  return cvesSnapshot.docs[0].data();
}

/**
 * Finds all services that are linked to a CVE.
 * @returns {Promise<Array<object>>} A list of exposed service objects.
 */
async function getExposedServices() {
  const edgesSnapshot = await db.collection('graph_edges').where('relation', '==', 'exposes').get();
  if (edgesSnapshot.empty) {
    return [];
  }

  const serviceIds = new Set();
  edgesSnapshot.forEach(doc => {
    serviceIds.add(doc.data().source);
  });

  const exposedServices = [];
  for (const serviceId of serviceIds) {
    const serviceDoc = await db.collection('graph_nodes').doc(serviceId).get();
    if (serviceDoc.exists) {
      exposedServices.push(serviceDoc.data());
    }
  }
  return exposedServices;
}

/**
 * Finds all exploits linked to CVEs with a CVSS score of 9.0 or higher.
 * @returns {Promise<Array<object>>} A list of exploit paths for critical CVEs.
 */
async function getExploitsForCriticalCVEs() {
  const edgesSnapshot = await db.collection('graph_edges').where('relation', '==', 'exploited_by').get();

  const cveToExploitMap = new Map();
  edgesSnapshot.forEach(doc => {
    cveToExploitMap.set(doc.data().source, doc.data().target);
  });

  const criticalCvesSnapshot = await db.collection('graph_nodes')
    .where('type', '==', 'cve')
    .where('cvss_score', '>=', 9.0)
    .get();

  if (criticalCvesSnapshot.empty) {
    return [];
  }

  const exploitPaths = [];
  for (const cveDoc of criticalCvesSnapshot.docs) {
    const cve = cveDoc.data();
    const exploitId = cveToExploitMap.get(cve.id);
    let exploit = null;
    if (exploitId) {
      const exploitDoc = await db.collection('graph_nodes').doc(exploitId).get();
      if(exploitDoc.exists){
        exploit = exploitDoc.data();
      }
    }
    exploitPaths.push({ cve, exploit });
  }
  return exploitPaths;
}

// Main function for CLI execution
async function runQueries() {
    const criticalVuln = await getMostCriticalVulnerability();
    console.log('\n--- Query: What is the most critical vulnerability? ---');
    if(criticalVuln) {
        console.log(`🔥 Most Critical CVE: ${criticalVuln.label} (CVSS: ${criticalVuln.cvss_score})`);
    } else {
        console.log('No CVEs found.');
    }

    const exposedServices = await getExposedServices();
    console.log('\n--- Query: Which services are exposed to CVEs? ---');
    if(exposedServices.length > 0) {
        console.log(`Found ${exposedServices.length} exposed services:`);
        exposedServices.forEach(s => console.log(`  - ${s.label} (ID: ${s.id})`));
    } else {
        console.log('No services found to be exposed to any CVE.');
    }

    const criticalExploits = await getExploitsForCriticalCVEs();
    console.log('\n--- Query: Show me all exploits for critical CVEs (CVSS >= 9.0) ---');
    if(criticalExploits.length > 0) {
        console.log('Found the following exploit paths for critical CVEs:');
        criticalExploits.forEach(p => {
            if (p.exploit) {
                console.log(`  - ${p.cve.label} (CVSS: ${p.cve.cvss_score}) -> Exploit: ${p.exploit.label}`);
            } else {
                console.log(`  - ${p.cve.label} (CVSS: ${p.cve.cvss_score}) -> No exploit found in graph.`);
            }
        });
    } else {
        console.log('No critical CVEs found.');
    }
}

module.exports = {
    getMostCriticalVulnerability,
    getExposedServices,
    getExploitsForCriticalCVEs
};

// If called directly from CLI, run the queries
if (require.main === module) {
  runQueries().catch(console.error);
}
