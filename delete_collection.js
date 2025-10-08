
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const serviceAccount = require('./serviceAccountKey.json');

initializeApp({
  credential: cert(serviceAccount)
});

const db = getFirestore();

async function deleteCollection(collectionPath) {
  const collectionRef = db.collection(collectionPath);
  const snapshot = await collectionRef.limit(500).get();

  if (snapshot.empty) {
    console.log(`Collection '${collectionPath}' is already empty.`);
    return;
  }

  const batch = db.batch();
  snapshot.docs.forEach(doc => {
    batch.delete(doc.ref);
  });

  await batch.commit();
  console.log(`Deleted ${snapshot.size} documents from '${collectionPath}'.`);

  if (snapshot.size > 0) {
    await deleteCollection(collectionPath);
  }
}

async function main() {
    await deleteCollection('graph_edges');
    await deleteCollection('graph_nodes');
}

main().catch(console.error);
