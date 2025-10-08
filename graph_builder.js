const { db } = require('./firebaseAdmin');

/**
 * Creates or updates a node in the graph.
 * @param {string} nodeId The unique ID for the node.
 * @param {Object} nodeData The data for the node.
 */
async function createNode(nodeId, nodeData) {
    const nodeRef = db.collection('graph_nodes').doc(nodeId);
    await nodeRef.set(nodeData, { merge: true });
    console.log(`Created/updated node: ${nodeId}`);
}

/**
 * Creates an edge between two nodes in the graph.
 * @param {string} sourceId The ID of the source node.
 * @param {string} targetId The ID of the target node.
 * @param {string} label The label for the edge.
 * @param {Object} edgeData Additional data for the edge.
 */
async function createEdge(sourceId, targetId, label, edgeData = {}) {
    const edgeId = `${sourceId}_${label}_${targetId}`.replace(/[^a-zA-Z0-9_]/g, '_');
    const edgeRef = db.collection('graph_edges').doc(edgeId);
    await edgeRef.set({
        source: sourceId,
        target: targetId,
        label: label,
        ...edgeData
    });
    console.log(`Created edge: ${edgeId}`);
}

/**
 * Builds the graph in Firestore from a single normalized finding.
 * @param {Object} finding A normalized finding object.
 */
async function buildGraphFromFinding(finding) {
    if (!finding || !finding.type || !finding.host) {
        console.log('Skipping finding due to missing type or host:', finding);
        return;
    }

    console.log(`Building graph for a '${finding.type}' finding on ${finding.host}`);

    const hostId = `host_${finding.host.replace(/\./g, '_')}`;
    await createNode(hostId, { type: 'host', label: finding.host, discoveredBy: { [finding.type]: true } });

    switch (finding.type) {
        case 'nmap':
            if (finding.port) {
                const portId = `port_${finding.host.replace(/\./g, '_')}_${finding.port}`;
                await createNode(portId, { type: 'port', label: `${finding.port}/${finding.protocol}`, ...finding });
                await createEdge(hostId, portId, 'HAS_OPEN_PORT');
            }
            break;

        case 'nikto':
            if (finding.id) {
                const vulnId = `vulnerability_nikto_${finding.id}`;
                await createNode(vulnId, { type: 'vulnerability', source: 'nikto', ...finding });
                await createEdge(hostId, vulnId, 'HAS_VULNERABILITY');
            }
            break;

        case 'nuclei':
            if (finding.templateID) {
                const vulnId = `vulnerability_nuclei_${finding.templateID.replace(/[^a-zA-Z0-9]/g, '_')}`;
                await createNode(vulnId, { type: 'vulnerability', source: 'nuclei', ...finding });
                await createEdge(hostId, vulnId, 'HAS_VULNERABILITY');
            }
            break;

        case 'gobuster':
            if (finding.path) {
                const pathId = `webpath_${finding.host.replace(/\./g, '_')}_${finding.path.replace(/[^a-zA-Z0-9]/g, '_')}`;
                await createNode(pathId, { type: 'web_path', ...finding });
                await createEdge(hostId, pathId, 'HAS_WEB_PATH');
            }
            break;

        case 'sslyze':
            if (finding.scan_result && finding.scan_result.scan_commands_errors) {
                 const port = finding.server_info.server_location.port;
                 const portId = `port_${finding.host.replace(/\./g, '_')}_${port}`;
                 const errorId = `sslyze_error_${port}`;
                 await createNode(errorId, {type: 'tls_error', ...finding.scan_result.scan_commands_errors});
                 await createEdge(portId, errorId, 'HAS_TLS_ERROR');
            }
            break;

        default:
            console.log(`No specific graph logic for finding type: ${finding.type}`);
            break;
    }
}

module.exports = { buildGraphFromFinding };
