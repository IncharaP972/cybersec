
const admin = require('firebase-admin');

// Initialize Firebase Admin SDK
try {
  admin.initializeApp({
    credential: admin.credential.cert(require('./serviceAccountKey.json'))
  });
} catch (e) {
  // Already initialized
}

const db = admin.firestore();

async function buildAttackPaths() {
  const findingsSnapshot = await db.collection('enriched_findings').get();
  const findings = findingsSnapshot.docs.map(doc => doc.data());

  const graph = {
    nodes: [],
    edges: []
  };

  // Add nodes for each finding
  findings.forEach(finding => {
    graph.nodes.push({ id: finding.finding_id, label: finding.summary, type: 'vulnerability' });
  });

  // Rule 1: Web directory discovery -> Known vulnerability
  const ffufFindings = findings.filter(f => f.tool === 'FFUF');
  const nucleiFindings = findings.filter(f => f.tool === 'Nuclei');

  ffufFindings.forEach(ffuf => {
    nucleiFindings.forEach(nuclei => {
      if (ffuf.endpoint === nuclei.endpoint) {
        graph.edges.push({ from: ffuf.finding_id, to: nuclei.finding_id, label: 'potential exploit' });
      }
    });
  });

  console.log(JSON.stringify(graph, null, 2));
}

buildAttackPaths();
