document.addEventListener('DOMContentLoaded', () => {
    // Register the datalabels plugin
    Chart.register(ChartDataLabels);
    fetchDashboardData();
    fetchCriticalGraphData(); 
    fetchRecommendations();
});

async function fetchDashboardData() {
    try {
        const response = await fetch('/api/summary');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        updateUI(data);
    } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
        // Display error state in UI
        document.getElementById('domain').textContent = 'Error loading data';
    }
}

async function fetchCriticalGraphData() {
    try {
        const response = await fetch('/api/critical-graph');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const graphData = await response.json();
        renderGraphPreview(graphData);
    } catch (error) {
        console.error('Failed to fetch critical graph data:', error);
    }
}

async function fetchRecommendations() {
    try {
        const response = await fetch('/api/recommendations');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const recommendations = await response.json();
        renderRecommendations(recommendations);
    } catch (error) {
        console.error('Failed to fetch recommendations:', error);
    }
}


function updateUI(data) {
    // Update header
    document.getElementById('domain').textContent = data.domain;
    document.getElementById('last-scan').textContent = data.lastScan;

    // Update metrics
    document.getElementById('metric-hosts').textContent = data.metrics.hosts;
    document.getElementById('metric-services').textContent = data.metrics.services;
    document.getElementById('metric-cves').textContent = data.metrics.cves;
    document.getElementById('metric-exploits').textContent = data.metrics.exploits;
    document.getElementById('metric-critical-paths').textContent = data.metrics.criticalPaths;
    updateRiskScore(data.riskScore);

    // Render CVE Severity Chart
    renderSeverityChart(data.cveSeverity);
}

function updateRiskScore(riskScore) {
    const riskScoreElement = document.getElementById('metric-risk-score');
    const riskScoreCard = document.getElementById('risk-score-card');

    riskScoreElement.textContent = riskScore;

    let colorClass = 'bg-gray-800'; // Default color

    if (riskScore >= 7.5) {
        colorClass = 'bg-red-900/50';
    } else if (riskScore >= 4.0) {
        colorClass = 'bg-yellow-600/50';
    } else {
        colorClass = 'bg-green-600/50';
    }

    riskScoreCard.className = `card risk-score-card col-span-1 md:col-span-2 lg:col-span-1 ${colorClass}`;
}

function renderRecommendations(recommendations) {
    const listElement = document.getElementById('recommendations-list');
    listElement.innerHTML = ''; // Clear existing recommendations

    recommendations.forEach(rec => {
        const item = document.createElement('div');
        let borderColorClass = 'border-gray-500'; // Default for Info

        if (rec.priority === 'Critical') {
            borderColorClass = 'border-red-500';
        } else if (rec.priority === 'High') {
            borderColorClass = 'border-yellow-500';
        }

        item.className = `recommendation-item ${borderColorClass}`;
        item.innerHTML = `
            <div class="font-semibold">${rec.priority}</div>
            <p class="text-gray-300">${rec.action}</p>
        `;
        listElement.appendChild(item);
    });
}

function renderSeverityChart(cveData) {
    const ctx = document.getElementById('cve-chart').getContext('2d');

    const severityCounts = {
        'Critical': 0, // 9.0 - 10.0
        'High': 0,     // 7.0 - 8.9
        'Medium': 0,   // 4.0 - 6.9
        'Low': 0       // 0.1 - 3.9
    };
    
    cveData.forEach(cve => {
        const score = cve.score;
        if (score >= 9.0) severityCounts.Critical++;
        else if (score >= 7.0) severityCounts.High++;
        else if (score >= 4.0) severityCounts.Medium++;
        else if (score > 0) severityCounts.Low++;
    });
    
    const totalCves = cveData.length;

    new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: Object.keys(severityCounts),
            datasets: [{
                data: Object.values(severityCounts),
                backgroundColor: ['#7f1d1d', '#b91c1c', '#f59e0b', '#10b981'],
                borderColor: '#1F2937',
                borderWidth: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: {
                legend: {
                    position: 'right',
                    labels: {
                        color: '#D1D5DB',
                        font: {
                            size: 14
                        }
                    }
                },
                datalabels: {
                    color: '#FFFFFF',
                    formatter: (value, ctx) => {
                        if (totalCves === 0) return '0%';
                        const percentage = (value / totalCves * 100).toFixed(1) + '%';
                        return percentage;
                    },
                    font: {
                        weight: 'bold',
                        size: 12,
                    }
                }
            }
        }
    });
}

function renderGraphPreview(graphData) {
    const container = document.getElementById('graph-preview');
    const data = {
        nodes: new vis.DataSet(graphData.nodes),
        edges: new vis.DataSet(graphData.edges),
    };
    const options = {
        nodes: {
            shape: 'box',
            margin: 10,
            font: { color: '#E5E7EB', size: 12 },
            borderWidth: 1,
        },
        edges: {
            arrows: 'to',
            color: { inherit: 'from' },
            smooth: { type: 'cubicBezier', forceDirection: 'horizontal', roundness: 0.4 },
        },
        groups: {
            host: { color: { background: '#3B82F6', border: '#2563EB' } },
            service: { color: { background: '#10B981', border: '#059669' } },
            cve: { color: { background: '#F59E0B', border: '#D97706' } },
            exploit: { color: { background: '#EF4444', border: '#DC2626' } },
        },
        interaction: { 
            dragNodes: false,
            dragView: true,
            zoomView: false
        },
        layout: {
            hierarchical: {
                direction: 'LR', // Left-to-Right
                sortMethod: 'directed',
                levelSeparation: 150,
            },
        },
    };
    new vis.Network(container, data, options);
}
