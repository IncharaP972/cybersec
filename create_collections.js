
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore, Timestamp, FieldValue, Filter } = require('firebase-admin/firestore');

const serviceAccount = require('./serviceAccountKey.json');

initializeApp({
  credential: cert(serviceAccount)
});

const db = getFirestore();

async function createCollections() {
  console.log('Creating collections...');
  const collections = [
    'raw_scans',
    'normalized_findings',
    'enriched_findings',
    'graph_nodes',
    'graph_edges',
    'cve_metadata',
    'exploitdb_index',
    'attack_tactics'
  ];

  for (const collection of collections) {
    await db.collection(collection).doc('placeholder').set({init: true});
  }

  console.log('Collections created successfully!');
}

createCollections();
