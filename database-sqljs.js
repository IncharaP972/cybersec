const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

let db = null;
const dbPath = path.join(__dirname, 'security.db');

async function initDatabase() {
    const SQL = await initSqlJs();
    
    // Load existing database or create new one
    if (fs.existsSync(dbPath)) {
        const buffer = fs.readFileSync(dbPath);
        db = new SQL.Database(buffer);
    } else {
        db = new SQL.Database();
        createTables();
        insertSampleData();
        saveDatabase();
    }
    
    return db;
}

function createTables() {
    db.run(`
        CREATE TABLE IF NOT EXISTS hosts (
            id TEXT PRIMARY KEY,
            label TEXT NOT NULL,
            type TEXT DEFAULT 'host',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS services (
            id TEXT PRIMARY KEY,
            label TEXT NOT NULL,
            host_id TEXT,
            port INTEGER,
            protocol TEXT,
            type TEXT DEFAULT 'service',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS cves (
            id TEXT PRIMARY KEY,
            label TEXT NOT NULL,
            cvss_score REAL NOT NULL,
            description TEXT,
            type TEXT DEFAULT 'cve',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS exploits (
            id TEXT PRIMARY KEY,
            label TEXT NOT NULL,
            cve_id TEXT,
            type TEXT DEFAULT 'exploit',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS edges (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source TEXT NOT NULL,
            target TEXT NOT NULL,
            relation TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS feedback (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            rating TEXT NOT NULL,
            comment TEXT,
            user_agent TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS scan_jobs (
            id TEXT PRIMARY KEY,
            target TEXT NOT NULL,
            status TEXT DEFAULT 'running',
            start_time TEXT DEFAULT CURRENT_TIMESTAMP,
            end_time TEXT
        );
    `);
}

function insertSampleData() {
    console.log('Initializing database with sample data...');
    
    // Hosts
    db.run("INSERT INTO hosts (id, label) VALUES ('host-1', '45.33.32.156')");
    db.run("INSERT INTO hosts (id, label) VALUES ('host-2', 'scanme.nmap.org')");

    // Services
    db.run("INSERT INTO services (id, label, host_id, port, protocol) VALUES ('service-1', 'SSH (22)', 'host-1', 22, 'tcp')");
    db.run("INSERT INTO services (id, label, host_id, port, protocol) VALUES ('service-2', 'HTTP (80)', 'host-1', 80, 'tcp')");
    db.run("INSERT INTO services (id, label, host_id, port, protocol) VALUES ('service-3', 'HTTPS (443)', 'host-2', 443, 'tcp')");

    // CVEs
    db.run("INSERT INTO cves (id, label, cvss_score, description) VALUES ('CVE-2021-44228', 'CVE-2021-44228', 10.0, 'Apache Log4j2 Remote Code Execution (Log4Shell)')");
    db.run("INSERT INTO cves (id, label, cvss_score, description) VALUES ('CVE-2021-45046', 'CVE-2021-45046', 9.0, 'Apache Log4j2 DoS via crafted data')");
    db.run("INSERT INTO cves (id, label, cvss_score, description) VALUES ('CVE-2022-0543', 'CVE-2022-0543', 8.5, 'Redis Lua Sandbox Escape')");
    db.run("INSERT INTO cves (id, label, cvss_score, description) VALUES ('CVE-2021-3156', 'CVE-2021-3156', 7.8, 'Sudo Heap-Based Buffer Overflow')");
    db.run("INSERT INTO cves (id, label, cvss_score, description) VALUES ('CVE-2020-1472', 'CVE-2020-1472', 5.5, 'Netlogon Elevation of Privilege')");

    // Exploits
    db.run("INSERT INTO exploits (id, label, cve_id) VALUES ('exploit-1', 'Log4Shell RCE Exploit', 'CVE-2021-44228')");
    db.run("INSERT INTO exploits (id, label, cve_id) VALUES ('exploit-2', 'Redis Lua Sandbox Escape', 'CVE-2022-0543')");

    // Edges
    db.run("INSERT INTO edges (source, target, relation) VALUES ('host-1', 'service-2', 'runs_service')");
    db.run("INSERT INTO edges (source, target, relation) VALUES ('service-2', 'CVE-2021-44228', 'exposes')");
    db.run("INSERT INTO edges (source, target, relation) VALUES ('CVE-2021-44228', 'exploit-1', 'exploited_by')");
    db.run("INSERT INTO edges (source, target, relation) VALUES ('host-2', 'service-3', 'runs_service')");
    db.run("INSERT INTO edges (source, target, relation) VALUES ('service-3', 'CVE-2022-0543', 'exposes')");
    db.run("INSERT INTO edges (source, target, relation) VALUES ('CVE-2022-0543', 'exploit-2', 'exploited_by')");

    console.log('✅ Sample data inserted successfully!');
}

function saveDatabase() {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
}

function query(sql, params = []) {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const results = [];
    while (stmt.step()) {
        results.push(stmt.getAsObject());
    }
    stmt.free();
    return results;
}

function run(sql, params = []) {
    db.run(sql, params);
    saveDatabase();
}

module.exports = {
    initDatabase,
    query,
    run,
    saveDatabase,
    getDb: () => db
};
