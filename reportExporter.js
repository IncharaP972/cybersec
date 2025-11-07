const PDFDocument = require('pdfkit');
const { Parser } = require('json2csv');

async function generatePDF(data, res) {
    const doc = new PDFDocument({ margin: 50 });
    
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=security-report.pdf');
    
    doc.pipe(res);
    
    doc.fontSize(24).text('Security Intelligence Report', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(`Target: ${data.domain}`, { align: 'center' });
    doc.text(`Generated: ${new Date().toLocaleString()}`, { align: 'center' });
    doc.moveDown(2);
    
    doc.fontSize(16).text('Risk Score', { underline: true });
    doc.fontSize(14).text(`Overall Risk: ${data.riskScore}/10`, { bold: true });
    doc.moveDown();
    
    doc.fontSize(16).text('Summary', { underline: true });
    doc.fontSize(12).text(`Hosts: ${data.metrics.hosts}`);
    doc.text(`Services: ${data.metrics.services}`);
    doc.text(`CVEs Found: ${data.metrics.cves}`);
    doc.text(`Exploits: ${data.metrics.exploits}`);
    doc.text(`Critical Paths: ${data.metrics.criticalPaths}`);
    doc.moveDown(2);
    
    doc.fontSize(16).text('Vulnerabilities', { underline: true });
    doc.fontSize(10);
    
    const vulnerabilities = data.cveSeverity || [];
    vulnerabilities.slice(0, 20).forEach((cve, idx) => {
        const severity = cve.score >= 9 ? 'CRITICAL' : cve.score >= 7 ? 'HIGH' : cve.score >= 4 ? 'MEDIUM' : 'LOW';
        doc.text(`${idx + 1}. ${cve.id} - CVSS: ${cve.score} (${severity})`);
    });
    
    if (vulnerabilities.length > 20) {
        doc.text(`... and ${vulnerabilities.length - 20} more vulnerabilities`);
    }
    
    doc.end();
}

async function generateCSV(data, res) {
    const vulnerabilities = data.cveSeverity || [];
    
    const csvData = vulnerabilities.map(cve => ({
        'CVE ID': cve.id,
        'CVSS Score': cve.score,
        'Severity': cve.score >= 9 ? 'CRITICAL' : cve.score >= 7 ? 'HIGH' : cve.score >= 4 ? 'MEDIUM' : 'LOW',
        'Target': data.domain
    }));
    
    const parser = new Parser();
    const csv = parser.parse(csvData);
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=security-report.csv');
    res.send(csv);
}

module.exports = { generatePDF, generateCSV };
