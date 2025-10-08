const functions = require('firebase-functions');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();

/**
 * Normalize raw scanner output to unified findings
 * @param {string|object} scannerOutput Raw output as JSON string or already parsed object
 * @returns {Array} Array of normalized findings objects
 */
function normalizeScanResult(scannerOutput) {
  let outputObj;
  if (typeof scannerOutput === 'string') {
    try {
      outputObj = JSON.parse(scannerOutput);
    } catch {
      // Not JSON, treat as raw text fallback for tools like Nikto's plain text output
      // Simple Nikto text parsing
      const niktoRegex = /\+ Target IP:\s+(?<ip>[\d.]+)\s+\+ Target Hostname:\s+(?<host>[\w.-]+)\s+\+ Target Port:\s+(?<port>\d+)/;
      const match = scannerOutput.match(niktoRegex);
      if (match && match.groups) {
          return [{
              tool: 'Nikto',
              endpoint: match.groups.host || match.groups.ip,
              cve_id: null,
              service: '',
              port: match.groups.port,
              raw_log: scannerOutput.substring(0, 500) // Truncate long logs
          }];
      }
      return [{
        tool: 'Unknown',
        endpoint: '',
        cve_id: null,
        service: '',
        port: '',
        raw_log: scannerOutput
      }];
    }
  } else {
    outputObj = scannerOutput;
  }

  const findings = [];

  // Example Nuclei detection
  if (outputObj.templateID && outputObj.info) {
    let cve = null;
    const tags = (outputObj.info.tags || '').split(',');
    for (const tag of tags) {
      if (tag.trim().startsWith('CVE-')) {
        cve = tag.trim();
        break;
      }
    }
    findings.push({
      tool: 'Nuclei',
      endpoint: outputObj.host || '',
      cve_id: cve,
      service: outputObj.info.name || '',
      port: outputObj.port || '',
      raw_log: outputObj
    });
  }
  // Example Nmap detection (simplified)
  else if (outputObj.nmaprun || outputObj.hosts) {
    for (const host of outputObj.hosts || []) {
      for (const portObj of host.ports?.port || []) {
        findings.push({
          tool: 'Nmap',
          endpoint: host.address?.addr || '',
          cve_id: null,
          service: portObj.service?.name || '',
          port: portObj.portid || '',
          raw_log: portObj
        });
      }
    }
  }
  // Nikto JSON detection
  else if (outputObj.host && outputObj.vulnerabilities) {
      for (const vuln of outputObj.vulnerabilities) {
          findings.push({
              tool: 'Nikto',
              endpoint: outputObj.host,
              cve_id: (vuln.id && vuln.id.startsWith('CVE-')) ? vuln.id : null, // Basic check if ID is a CVE
              service: vuln.uri,
              port: outputObj.port,
              raw_log: vuln
          });
      }
  }
  // FFUF JSON detection
  else if (outputObj.commandline && outputObj.results) {
      for (const result of outputObj.results) {
          findings.push({
              tool: 'FFUF',
              endpoint: result.url,
              cve_id: null,
              service: `Status: ${result.status}, Length: ${result.length}`,
              port: '', // FFUF doesn't typically specify a port in results
              raw_log: result
          });
      }
  } else {
    // Unknown or unparsed output: add raw
    findings.push({
      tool: 'Unknown',
      endpoint: '',
      cve_id: null,
      service: '',
      port: '',
      raw_log: outputObj
    });
  }

  return findings;
}

exports.normalizeAndStoreScan = functions.https.onCall(async (data, context) => {
  const { scannerOutput } = data;

  // Normalize the findings
  const normalizedFindings = normalizeScanResult(scannerOutput);

  // Batch write to Firestore
  const batch = db.batch();
  normalizedFindings.forEach(finding => {
    const docRef = db.collection('normalized_findings').doc();
    batch.set(docRef, finding);
  });

  await batch.commit();

  return {
    success: true,
    message: `Stored ${normalizedFindings.length} normalized findings.`,
    findingsCount: normalizedFindings.length
  };
});

const { loadApiKeys } = require('./loadKeys.js');
exports.loadApiKeys = loadApiKeys;
