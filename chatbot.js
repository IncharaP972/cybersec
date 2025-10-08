const admin = require('firebase-admin');
const readline = require('readline');
// Initialize Firebase Admin SDK
try {
  admin.initializeApp({
    credential: admin.credential.cert(require('./serviceAccountKey.json'))
  });
} catch (e) {
  // Already initialized
}

const db = admin.firestore();

async function main() {
  const findingsSnapshot = await db.collection('enriched_findings').get();
  const corpus = findingsSnapshot.docs.map(doc => doc.data());

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  console.log('Chatbot is ready. Ask me a question about the findings!');

  rl.on('line', (input) => {
    const results = corpus.filter(finding => JSON.stringify(finding).toLowerCase().includes(input.toLowerCase()));
    if (results.length > 0) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      console.log('No relevant findings found.');
    }
  });
}

main();
