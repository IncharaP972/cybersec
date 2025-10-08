const admin = require('firebase-admin');
const fs = require('fs').promises;
const path = require('path');

const DRY_RUN = false; // Set to true to test without writing to Firestore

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

async function loadJsonFile(filePath) {
  try {
    const data = await fs.readFile(filePath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error(`Error reading or parsing ${filePath}:`, error);
    return null;
  }
}

async function loadNvdData() {
  const nvdDir = path.join(__dirname, 'datasets', 'nvd');
  const nvdData = {};
  try {
    const files = await fs.readdir(nvdDir);
    for (const file of files) {
      if (file.startsWith('nvdcve-2.0-') && file.endsWith('.json')) {
        const yearMatch = file.match(/nvdcve-2.0-(\d{4}|modified|recent)/);
        if (!yearMatch) continue;
        console.log(`Loading NVD data from ${file}...`);
        const filePath = path.join(nvdDir, file);
        const json = await loadJsonFile(filePath);
        if (json && Array.isArray(json.vulnerabilities)) {
          json.vulnerabilities.forEach(item => {
            const cve = item.cve;
            if (cve && cve.id) {
              nvdData[cve.id.toUpperCase()] = cve; // Store keys uppercase for consistent matching
            }
          });
        }
      }
    }
  } catch (error) {
    console.error("Error loading NVD data:", error);
  }
  console.log(`Total NVD records loaded: ${Object.keys(nvdData).length}`);
  return nvdData;
}

function extractCVE(text) {
  if (!text) return null;
  const match = text.match(/CVE-\d{4}-\d{4,7}/i); // case-insensitive
  return match ? match[0].toUpperCase() : null;
}

async function loadExploitDbData() {
  console.log('Loading ExploitDB & Shellcode data...');
  const exploitDbDir = path.join(__dirname, 'datasets', 'exploitdb');
  const filesToLoad = ['exploitdb_node_link.json', 'shellcodes_node_link.json'];
  let allNodes = [];
  let allLinks = [];

  for (const file of filesToLoad) {
    const filePath = path.join(exploitDbDir, file);
    const data = await loadJsonFile(filePath);
    if (data && Array.isArray(data.nodes) && Array.isArray(data.links)) {
      allNodes.push(...data.nodes);
      allLinks.push(...data.links);
      console.log(`Successfully loaded ${data.nodes.length} nodes and ${data.links.length} links from ${file}.`);
    }
  }

  const nodesById = allNodes.reduce((acc, node) => {
    if (node && node.id) acc[node.id] = node;
    return acc;
  }, {});

  const exploitMap = {};

  // 1. Extract CVEs from description or desc field for all relevant nodes,
  //    considering flexible exploit types ("exploit", "shellcode", or any node that HAS cves linkage)
  allNodes.forEach(node => {
    // Consider nodes of type 'exploit', 'shellcode', or any node having a 'cves' field or linked to CVEs
    const exploitTypes = ['exploit', 'shellcode', 'dos', 'local']; // broadened type list
    if (exploitTypes.includes(node.type) || (node.cves && node.cves.length > 0)) {
      const cveFromDesc = extractCVE(node.description || node.desc || '') ||  
                          (node.cves && node.cves[0]); // fallback to first in cves if any

      if (cveFromDesc) {
        if (!exploitMap[cveFromDesc]) exploitMap[cveFromDesc] = [];
        if (!exploitMap[cveFromDesc].some(e => e.id === node.id)) {
          exploitMap[cveFromDesc].push(node);
        }
      }
    }
  });

  // 2. Extract CVEs from links explicitly - check both ends and any exploit type
  allLinks.forEach(link => {
    const sourceNode = nodesById[link.source];
    const targetNode = nodesById[link.target];

    if (sourceNode && targetNode) {
      // Normalize IDs (uppercase for CVEs)
      let cveId = null;
      let exploitNode = null;

      const sourceIsCVE = sourceNode.id.toUpperCase().startsWith('CVE-');
      const targetIsCVE = targetNode.id.toUpperCase().startsWith('CVE-');

      const exploitTypes = ['exploit', 'shellcode', 'dos', 'local'];

      if (targetIsCVE && exploitTypes.includes(sourceNode.type)) {
        cveId = targetNode.id.toUpperCase();
        exploitNode = sourceNode;
      } else if (sourceIsCVE && exploitTypes.includes(targetNode.type)) {
        cveId = sourceNode.id.toUpperCase();
        exploitNode = targetNode;
      }

      if (cveId && exploitNode) {
        if (!exploitMap[cveId]) exploitMap[cveId] = [];
        if (!exploitMap[cveId].some(e => e.id === exploitNode.id)) {
          exploitMap[cveId].push(exploitNode);
        }
      }
    }
  });

  console.log(`Total ExploitDB/Shellcode records mapped to CVEs: ${Object.keys(exploitMap).length}`);
  return exploitMap;
}

async function enrichFindings() {
  console.log('Starting enrichment process...');
  if (DRY_RUN) {
    console.log('--- DRY RUN MODE ENABLED: No changes will be written to Firestore.');
  }

  const [nvdData, exploitDbData] = await Promise.all([loadNvdData(), loadExploitDbData()]);

  const normalizedFindingsRef = db.collection('normalized_findings');
  const snapshot = await normalizedFindingsRef
    .where('cve_id', '!=', null)
    .get();

  if (snapshot.empty) {
    console.log('No findings with a non-null cve_id to enrich.');
    return;
  }

  console.log(`Found ${snapshot.docs.length} findings with a non-null cve_id to process.`);

  let batch = db.batch();
  let committedCount = 0;

  for (const [i, doc] of snapshot.docs.entries()) {
    const finding = doc.data();
    const rawCveId = finding.cve_id;

    try {
      const normalizedCveId = (rawCveId || '').trim().toUpperCase();

      if (normalizedCveId === 'N/A' || !/^CVE-\d{4}-\d{4,7}$/.test(normalizedCveId)) {
        console.warn(`Skipping finding with malformed or invalid cve_id: ${rawCveId || 'N/A'}`);
        continue;
      }

      const enrichedFinding = {
        ...finding,
        cve_id: normalizedCveId,
        enriched: true,
        enrichment_timestamp: new Date(),
        enrichment_data: {},
      };

      // NVD Enrichment
      const nvdRecord = nvdData[normalizedCveId];
      if (nvdRecord) {
        const description = nvdRecord?.descriptions?.find(d => d.lang === 'en')?.value || '';
        const cvssV3_1 = nvdRecord?.metrics?.cvssMetricV31?.[0]?.cvssData || null;
        const cvssV2 = nvdRecord?.metrics?.cvssMetricV2?.[0]?.cvssData || null;
        const cwes = Array.isArray(nvdRecord?.weaknesses?.[0]?.description)
          ? nvdRecord.weaknesses[0].description.map(d => d.value).join(', ')
          : null;

        enrichedFinding.enrichment_data.nvd = { description, cvss_v3: cvssV3_1, cvss_v2: cvssV2, cwe: cwes };
      } else {
        console.log(`No NVD match for ${normalizedCveId}`);
      }

      // ExploitDB Enrichment
      const exploits = exploitDbData[normalizedCveId];
      if (exploits) {
        enrichedFinding.enrichment_data.exploitdb = exploits.map(exploit => ({
          id: exploit.id,
          description: exploit.desc || exploit.description,
          type: exploit.kind || exploit.type,
          platform: exploit.platform,
          port: exploit.port,
          url: exploit.url
        }));
      } else {
        console.log(`No ExploitDB match for ${normalizedCveId}`);
      }

      const enrichedFindingRef = db.collection('enriched_findings').doc(doc.id);
      if (!DRY_RUN) {
        batch.set(enrichedFindingRef, enrichedFinding, { merge: true });
      }

      if ((i + 1) % 500 === 0) {
        if (!DRY_RUN) {
          await batch.commit();
          console.log(`Committed a batch of ${i + 1 - committedCount} findings.`);
          committedCount = i + 1;
        }
        batch = db.batch();
      }
    } catch (e) {
      console.warn(`Error enriching finding for CVE ID ${rawCveId}:`, e);
    }
  }

  if (!DRY_RUN && snapshot.docs.length > committedCount) {
    await batch.commit();
  }

  console.log('Enrichment process complete.');
  console.log(`Committed ${DRY_RUN ? 0 : snapshot.docs.length} enriched findings to Firestore.`);
}

enrichFindings().catch(console.error);

module.exports = { enrichFindings };
