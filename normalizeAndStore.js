const { normalizeScanResult } = require('./normalizer');
const { buildGraphFromFinding } = require('./graph_builder');

async function normalizeAndStore(scanResults) {
    console.log('Normalizing and storing scan results...');
    let allFindings = [];

    for (const result of scanResults) {
        const findings = await normalizeScanResult(result);
        if (findings) {
            allFindings = allFindings.concat(findings);
        }
    }

    console.log(`
Normalized ${allFindings.length} findings...`);

    // Build the graph from the normalized findings
    console.log('Building graph from findings...');
    for (const finding of allFindings) {
        await buildGraphFromFinding(finding);
    }
}

module.exports = { normalizeAndStore };
