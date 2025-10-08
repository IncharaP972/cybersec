
const admin = require('firebase-admin');

// Initialize Firebase Admin SDK
if (!admin.apps.length) {
  try {
    const serviceAccount = require('./serviceAccountKey.json');
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
  } catch (error) {
    console.error("Failed to initialize Firebase Admin SDK. Make sure serviceAccountKey.json is present.", error);
    process.exit(1);
  }
}

const db = admin.firestore();

async function deleteCollection(collectionPath, batchSize = 500) {
  const collectionRef = db.collection(collectionPath);
  const query = collectionRef.orderBy('__name__').limit(batchSize);

  return new Promise((resolve, reject) => {
    deleteQueryBatch(query, resolve).catch(reject);
  });
}

async function deleteQueryBatch(query, resolve) {
  const snapshot = await query.get();

  if (snapshot.size === 0) {
    // When there are no documents left, we are done
    resolve();
    return;
  }

  // Delete documents in a batch
  const batch = db.batch();
  snapshot.docs.forEach((doc) => {
    batch.delete(doc.ref);
  });
  await batch.commit();

  // Recurse on the next process tick, to avoid
  // exploding the stack.
  process.nextTick(() => {
    deleteQueryBatch(query, resolve);
  });
}

const collectionName = process.argv[2];
if (!collectionName) {
  console.error('Please provide a collection name to delete.');
  process.exit(1);
}

console.log(`Deleting all documents from the '${collectionName}' collection...`);
deleteCollection(collectionName)
  .then(() => {
    console.log(`Successfully deleted all documents from '${collectionName}'.`);
  })
  .catch((error) => {
    console.error(`Error deleting collection '${collectionName}':`, error);
  });
