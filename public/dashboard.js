let currentJobId = null;
let cveChart = null; // Store chart instance

document.addEventListener('DOMContentLoaded', () => {
    Chart.register(ChartDataLabels);
    fetchDashboardData();
    fetchCriticalGraphData(); 
    fetchRecommendations();
    
    const scanButton = document.getElementById('scan-button');
    const domainInput = document.getElementById('domain-input');
    
    const chatToggle = document.getElementById('chat-toggle');
    const chatWindow = document.getElementById('chat-window');
    const chatClose = document.getElementById('chat-close');
    const chatSend = document.getElementById('chat-send');
    const chatInput = document.getElementById('chat-input');
    
    chatToggle.addEventListener('click', () => {
        chatWindow.classList.toggle('hidden');
    });
    
    chatClose.addEventListener('click', () => {
        chatWindow.classList.add('hidden');
    });
    
    chatSend.addEventListener('click', () => sendChatMessage());
    chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendChatMessage();
    });
    
    const feedbackHelpful = document.getElementById('feedback-helpful');
    const feedbackNotHelpful = document.getElementById('feedback-not-helpful');
    const feedbackCommentBox = document.getElementById('feedback-comment-box');
    const feedbackSubmit = document.getElementById('feedback-submit');
    let selectedRating = null;
    
    feedbackHelpful.addEventListener('click', () => {
        selectedRating = 'helpful';
        feedbackCommentBox.classList.remove('hidden');
    });
    
    feedbackNotHelpful.addEventListener('click', () => {
        selectedRating = 'not_helpful';
        feedbackCommentBox.classList.remove('hidden');
    });
    
    feedbackSubmit.addEventListener('click', async () => {
        const comment = document.getElementById('feedback-comment').value;
        await submitFeedback(selectedRating, comment);
    });
    
    scanButton.addEventListener('click', async () => {
        const target = domainInput.value.trim();
        if (!target) {
            updateScanStatus('Please enter a domain or IP address', 'error');
            return;
        }
        
        scanButton.disabled = true;
        scanButton.textContent = 'Scanning...';
        updateScanStatus('Initiating scan...', 'info');
        
        try {
            const response = await fetch('/api/scan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ target })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                currentJobId = data.jobId;
                updateScanStatus(`Scan started for ${data.target}`, 'success');
                startStatusPolling(data.jobId);
            } else {
                updateScanStatus(data.error || 'Scan failed', 'error');
                scanButton.disabled = false;
                scanButton.textContent = 'Start Scan';
            }
        } catch (error) {
            updateScanStatus('Network error. Please try again.', 'error');
            scanButton.disabled = false;
            scanButton.textContent = 'Start Scan';
        }
    });
});

async function fetchDashboardData() {
    console.log('[DASHBOARD] Fetching dashboard data...');
    try {
        const response = await fetch('/api/summary');
        console.log('[DASHBOARD] Response status:', response.status);
        const data = await response.json();
        console.log('[DASHBOARD] Data received:', data);
        updateUI(data);
        console.log('[DASHBOARD] UI updated successfully');
    } catch (error) {
        console.error('[DASHBOARD] Failed to fetch dashboard data:', error);
        document.getElementById('domain').textContent = 'Error loading data';
    }
}

async function fetchCriticalGraphData() {
    console.log('[GRAPH] Fetching critical graph data...');
    try {
        const response = await fetch('/api/critical-graph');
        console.log('[GRAPH] Response status:', response.status);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        console.log('[GRAPH] Graph data received:', data);
        renderGraphPreview(data);
        console.log('[GRAPH] Graph rendered successfully');
    } catch (error) {
        console.error('[GRAPH] Failed to fetch critical graph:', error);
    }
}

async function fetchRecommendations() {
    console.log('[RECOMMENDATIONS] Fetching recommendations...');
    try {
        const response = await fetch('/api/recommendations');
        console.log('[RECOMMENDATIONS] Response status:', response.status);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const recommendations = await response.json();
        console.log('[RECOMMENDATIONS] Data received:', recommendations);
        renderRecommendations(recommendations);
        console.log('[RECOMMENDATIONS] Rendered successfully');
    } catch (error) {
        console.error('[RECOMMENDATIONS] Failed to fetch:', error);
    }
}


function updateUI(data) {
    console.log('[UI] Updating UI with data:', data);
    // Update header
    document.getElementById('domain').textContent = data.domain;
    document.getElementById('last-scan').textContent = data.lastScan;
    console.log('[UI] Header updated - Domain:', data.domain);

    // Update metrics
    console.log('[UI] Updating metrics:', data.metrics);
    document.getElementById('metric-hosts').textContent = data.metrics.hosts;
    document.getElementById('metric-services').textContent = data.metrics.services;
    document.getElementById('metric-cves').textContent = data.metrics.cves;
    document.getElementById('metric-exploits').textContent = data.metrics.exploits;
    document.getElementById('metric-critical-paths').textContent = data.metrics.criticalPaths;
    console.log('[UI] Metrics updated');
    
    console.log('[UI] Updating risk score:', data.riskScore);
    updateRiskScore(data.riskScore);
    console.log('[UI] Risk score updated');

    // Render CVE Severity Chart
    console.log('[UI] Rendering chart with', data.cveSeverity.length, 'CVEs');
    renderSeverityChart(data.cveSeverity);
    console.log('[UI] Chart rendered');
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

    // Destroy existing chart if it exists
    if (cveChart) {
        cveChart.destroy();
    }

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

    cveChart = new Chart(ctx, {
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

function updateScanStatus(message, type) {
    const statusElement = document.getElementById('scan-status');
    const statusIndicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');
    
    statusElement.textContent = message;
    statusText.textContent = message;
    
    statusIndicator.className = 'status-indicator';
    if (type === 'success') {
        statusIndicator.classList.add('bg-green-500');
    } else if (type === 'error') {
        statusIndicator.classList.add('bg-red-500');
    } else if (type === 'info') {
        statusIndicator.classList.add('bg-blue-500');
    } else {
        statusIndicator.classList.add('bg-yellow-500');
    }
}

function startStatusPolling(jobId) {
    console.log('[POLLING] Starting status polling for job:', jobId);
    const pollInterval = setInterval(async () => {
        try {
            console.log('[POLLING] Checking status for job:', jobId);
            const response = await fetch(`/api/scan/status/${jobId}`);
            const data = await response.json();
            console.log('[POLLING] Status response:', data);
            
            if (data.status === 'completed') {
                console.log('[POLLING] Scan completed! Starting refresh...');
                clearInterval(pollInterval);
                updateScanStatus('Scan completed! Refreshing data...', 'success');
                document.getElementById('scan-button').disabled = false;
                document.getElementById('scan-button').textContent = 'Start Scan';
                
                console.log('[POLLING] Waiting 2 seconds before refresh...');
                setTimeout(() => {
                    console.log('[POLLING] Starting data refresh now...');
                    fetchDashboardData();
                    fetchCriticalGraphData();
                    fetchRecommendations();
                }, 2000);
            } else if (data.status === 'failed') {
                console.log('[POLLING] Scan failed');
                clearInterval(pollInterval);
                updateScanStatus('Scan failed. Please try again.', 'error');
                document.getElementById('scan-button').disabled = false;
                document.getElementById('scan-button').textContent = 'Start Scan';
            } else {
                console.log('[POLLING] Scan still running...');
                updateScanStatus(`Scanning ${data.target}...`, 'info');
            }
        } catch (error) {
            console.error('[POLLING] Status check error:', error);
            clearInterval(pollInterval);
            updateScanStatus('Status check failed', 'error');
        }
    }, 3000);
}

function addChatMessage(message, isUser = false) {
    const messagesContainer = document.getElementById('chat-messages');
    const messageDiv = document.createElement('div');
    messageDiv.className = `p-3 rounded ${isUser ? 'bg-blue-600 ml-8' : 'bg-gray-700 mr-8'}`;
    messageDiv.textContent = message;
    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

async function sendChatMessage() {
    const chatInput = document.getElementById('chat-input');
    const message = chatInput.value.trim();
    
    if (!message) return;
    
    addChatMessage(message, true);
    chatInput.value = '';
    
    try {
        const response = await fetch('/api/chatbot', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: message })
        });
        
        const data = await response.json();
        addChatMessage(data.response || 'No information found.');
    } catch (error) {
        addChatMessage('Sorry, I encountered an error. Please try again.');
    }
}

async function submitFeedback(rating, comment) {
    try {
        const response = await fetch('/api/feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rating, comment })
        });
        
        if (response.ok) {
            const feedbackMessage = document.getElementById('feedback-message');
            feedbackMessage.textContent = 'Thank you for your feedback!';
            feedbackMessage.classList.remove('hidden');
            
            document.getElementById('feedback-helpful').disabled = true;
            document.getElementById('feedback-not-helpful').disabled = true;
            document.getElementById('feedback-submit').disabled = true;
        }
    } catch (error) {
        console.error('Feedback submission error:', error);
    }
}
