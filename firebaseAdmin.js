const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const serviceAccount = require('./serviceAccountKey.json');

// Initialize Firebase Admin SDK, handling potential re-initialization
if (!require('firebase-admin').apps.length) {
  initializeApp({
    credential: cert(serviceAccount)
  });
} else {
  // Do nothing, app is already initialized
}

const db = getFirestore();

module.exports = { db };
