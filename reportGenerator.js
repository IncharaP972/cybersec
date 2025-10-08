
const admin = require('firebase-admin');
const fs = require('fs');

// Initialize Firebase Admin SDK
try {
  admin.initializeApp({
    credential: admin.credential.cert(require('./serviceAccountKey.json'))
  });
} catch (e) {
  // Already initialized
}

const db = admin.firestore();

async function generateReport() {
  const findingsSnapshot = await db.collection('enriched_findings').get();
  const findings = findingsSnapshot.docs.map(doc => doc.data());

  const findingsByHost = findings.reduce((acc, finding) => {
    const host = finding.endpoint;
    if (!acc[host]) {
      acc[host] = [];
    }
    acc[host].push(finding);
    return acc;
  }, {});

  for (const host in findingsByHost) {
    let html = `<h1>Report for ${host}</h1>`;
    findingsByHost[host].forEach(finding => {
      html += `
        <h2>${finding.summary}</h2>
        <p><strong>Tool:</strong> ${finding.tool}</p>
        <p><strong>Severity:</strong> ${finding.severity}</p>
        <p><strong>CVSS:</strong> ${finding.cvss || 'N/A'}</p>
        <p><strong>CVE:</strong> ${finding.cve_id || 'N/A'}</p>
        <p><strong>Exploits:</strong> ${finding.known_exploits?.join(', ') || 'None'}</p>
      `;
    });
    fs.writeFileSync(`${host.replace(/\//g, '_')}_report.html`, html);
  }
}

generateReport();
