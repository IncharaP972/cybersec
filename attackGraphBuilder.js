const { getFirestore } = require('firebase-admin/firestore');

const db = getFirestore();

/**
 * Fetches all nodes and edges from the Firestore database.
 * @returns {Promise<{nodes: Array, edges: Array}>} An object containing the nodes and edges from the database.
 */
async function getGraphData() {
    const nodesSnapshot = await db.collection('graph_nodes').get();
    const edgesSnapshot = await db.collection('graph_edges').get();

    const nodes = nodesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    const edges = edgesSnapshot.docs.map(doc => doc.data());

    return { nodes, edges };
}

/**
 * Builds an attack graph from the data in the Firestore database.
 * This is a placeholder and will be expanded to include more sophisticated logic.
 */
async function buildAttackGraph() {
    console.log('Building attack graph...');

    const { nodes, edges } = await getGraphData();

    console.log(`Loaded ${nodes.length} nodes and ${edges.length} edges.`);

    // In a real implementation, you would process the nodes and edges 
    // to create a more specific attack graph, potentially adding weights, 
    // probabilities, or other metadata.

    const attackGraph = {
        nodes,
        edges
    };

    console.log('Attack graph built.');
    return attackGraph;
}

module.exports = { buildAttackGraph };
