const { findAttackPaths } = require('./attackPathFinder');
const { suggestMitigations } = require('./mitigation_suggester');

async function runAttackPathAnalysis(startNode, endNode) {
    console.log(`--- Starting Attack Path Analysis from ${startNode} to ${endNode} ---`);

    const paths = await findAttackPaths(startNode, endNode);

    console.log(`
Found ${paths.length} potential attack paths:`);
    for (let i = 0; i < paths.length; i++) {
        const path = paths[i];
        console.log(`
Path ${i + 1}: ${path.join(' -> ')}`);
        
        const mitigations = suggestMitigations(path);
        console.log('Suggested Mitigations:');
        for (const mitigation of mitigations) {
            console.log(`- ${mitigation}`);
        }
    }

    console.log('
--- Attack Path Analysis Complete ---');
}

// Example usage:
const startNode = 'host_example.com'; // This should be a valid node ID from your graph
const endNode = 'some_vulnerability_id'; // This should be a valid node ID

runAttackPathAnalysis(startNode, endNode).catch(console.error);
