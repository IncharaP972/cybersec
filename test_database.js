const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const serviceAccount = require('./serviceAccountKey.json');

initializeApp({
  credential: cert(serviceAccount)
});

const db = getFirestore();

async function traceCriticalAttackPaths() {
  console.log('🚨 Simulating Triage: Tracing critical attack paths (CVSS >= 9.0)...');

  const criticalCvesSnapshot = await db.collection('graph_nodes')
    .where('type', '==', 'cve')
    .where('cvss_score', '>=', 9.0)
    .get();

  if (criticalCvesSnapshot.empty) {
    console.log('✅ No critical CVEs found. Nothing to trace.');
    return;
  }

  console.log('Found ' + criticalCvesSnapshot.size + ' critical CVE(s). Tracing each path...');

  for (const doc of criticalCvesSnapshot.docs) {
    const cve = doc.data();
    const cveId = cve.id;
    console.log('\n--- Tracing for ' + cveId + ' (CVSS: ' + cve.cvss_score + ') ---');

    const serviceEdgeSnapshot = await db.collection('graph_edges').where('target', '==', cveId).where('relation', '==', 'exposes').get();
    if (serviceEdgeSnapshot.empty) {
      console.log('  [!] Path broken: No service found exposing this CVE.');
      continue;
    }
    const serviceId = serviceEdgeSnapshot.docs[0].data().source;
    console.log('  [->] Found Service: ' + serviceId);

    const hostEdgeSnapshot = await db.collection('graph_edges').where('target', '==', serviceId).where('relation', '==', 'runs_service').get();
    if (hostEdgeSnapshot.empty) {
      console.log('  [!] Path broken: No host found running service ' + serviceId);
      continue;
    }
    const hostId = hostEdgeSnapshot.docs[0].data().source;
    console.log('  [->] Found Host: ' + hostId);

    const exploitEdgeSnapshot = await db.collection('graph_edges').where('source', '==', cveId).where('relation', '==', 'exploited_by').get();
    if (exploitEdgeSnapshot.empty) {
      console.log('  [!] Path broken: No exploit found for CVE ' + cveId);
      continue;
    }
    const exploitId = exploitEdgeSnapshot.docs[0].data().target;
    console.log('  [->] Found Exploit: ' + exploitId);

    console.log('\n  🔥 Critical Path Found!');
    console.log('    Host: ' + hostId);
    console.log('    -> Service: ' + serviceId);
    console.log('    -> CVE: ' + cveId + ' (CVSS: ' + cve.cvss_score + ')');
    console.log('    -> Exploit: ' + exploitId + '\n');
  }
}

traceCriticalAttackPaths().catch(console.error);