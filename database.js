const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'security.db');
const db = new Database(dbPath);

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS hosts (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    type TEXT DEFAULT 'host',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS services (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    host_id TEXT,
    port INTEGER,
    protocol TEXT,
    type TEXT DEFAULT 'service',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (host_id) REFERENCES hosts(id)
  );

  CREATE TABLE IF NOT EXISTS cves (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    cvss_score REAL NOT NULL,
    description TEXT,
    type TEXT DEFAULT 'cve',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS exploits (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    cve_id TEXT,
    type TEXT DEFAULT 'exploit',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (cve_id) REFERENCES cves(id)
  );

  CREATE TABLE IF NOT EXISTS edges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    target TEXT NOT NULL,
    relation TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rating TEXT NOT NULL,
    comment TEXT,
    user_agent TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS scan_jobs (
    id TEXT PRIMARY KEY,
    target TEXT NOT NULL,
    status TEXT DEFAULT 'running',
    start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    end_time DATETIME
  );
`);

// Insert sample data if tables are empty
const hostCount = db.prepare('SELECT COUNT(*) as count FROM hosts').get();

if (hostCount.count === 0) {
  console.log('Initializing database with sample data...');
  
  const insertHost = db.prepare('INSERT INTO hosts (id, label) VALUES (?, ?)');
  const insertService = db.prepare('INSERT INTO services (id, label, host_id, port, protocol) VALUES (?, ?, ?, ?, ?)');
  const insertCVE = db.prepare('INSERT INTO cves (id, label, cvss_score, description) VALUES (?, ?, ?, ?)');
  const insertExploit = db.prepare('INSERT INTO exploits (id, label, cve_id) VALUES (?, ?, ?)');
  const insertEdge = db.prepare('INSERT INTO edges (source, target, relation) VALUES (?, ?, ?)');

  // Hosts
  insertHost.run('host-1', '45.33.32.156');
  insertHost.run('host-2', 'scanme.nmap.org');

  // Services
  insertService.run('service-1', 'SSH (22)', 'host-1', 22, 'tcp');
  insertService.run('service-2', 'HTTP (80)', 'host-1', 80, 'tcp');
  insertService.run('service-3', 'HTTPS (443)', 'host-2', 443, 'tcp');

  // CVEs
  insertCVE.run('CVE-2021-44228', 'CVE-2021-44228', 10.0, 'Apache Log4j2 Remote Code Execution (Log4Shell)');
  insertCVE.run('CVE-2021-45046', 'CVE-2021-45046', 9.0, 'Apache Log4j2 DoS via crafted data');
  insertCVE.run('CVE-2022-0543', 'CVE-2022-0543', 8.5, 'Redis Lua Sandbox Escape');
  insertCVE.run('CVE-2021-3156', 'CVE-2021-3156', 7.8, 'Sudo Heap-Based Buffer Overflow');
  insertCVE.run('CVE-2020-1472', 'CVE-2020-1472', 5.5, 'Netlogon Elevation of Privilege');

  // Exploits
  insertExploit.run('exploit-1', 'Log4Shell RCE Exploit', 'CVE-2021-44228');
  insertExploit.run('exploit-2', 'Redis Lua Sandbox Escape', 'CVE-2022-0543');

  // Edges (relationships)
  insertEdge.run('host-1', 'service-2', 'runs_service');
  insertEdge.run('service-2', 'CVE-2021-44228', 'exposes');
  insertEdge.run('CVE-2021-44228', 'exploit-1', 'exploited_by');
  
  insertEdge.run('host-2', 'service-3', 'runs_service');
  insertEdge.run('service-3', 'CVE-2022-0543', 'exposes');
  insertEdge.run('CVE-2022-0543', 'exploit-2', 'exploited_by');

  console.log('✅ Sample data inserted successfully!');
}

module.exports = db;
