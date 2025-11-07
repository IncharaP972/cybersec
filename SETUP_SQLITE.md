# 🗄️ SQLite Setup Guide

## Why SQLite?

✅ **No external services** - No Firebase, no cloud database  
✅ **Zero configuration** - Just install and run  
✅ **File-based** - All data in `security.db` file  
✅ **Fast & lightweight** - Perfect for local development  
✅ **SQL queries** - Standard SQL, easy to understand  

---

## 🚀 Quick Start

### Step 1: Install Dependencies
```bash
npm install
```

This installs `better-sqlite3` (SQLite driver for Node.js)

### Step 2: Start the Server
```bash
node server-sqlite.js
```

The database will be **automatically created** with sample data on first run!

### Step 3: Open Browser
```
http://localhost:3000
```

---

## 📊 What's Included

The database comes pre-populated with:
- **2 Hosts** (45.33.32.156, scanme.nmap.org)
- **3 Services** (SSH, HTTP, HTTPS)
- **5 CVEs** (including Log4Shell)
- **2 Exploits**
- **Attack path relationships**

---

## 🗃️ Database Schema

### Tables:
- `hosts` - Scanned hosts/targets
- `services` - Running services on hosts
- `cves` - Discovered vulnerabilities
- `exploits` - Known exploits for CVEs
- `edges` - Relationships (host→service→CVE→exploit)
- `feedback` - User feedback
- `scan_jobs` - Scan history

---

## 🔧 Database Management

### View Database (Optional)
Install SQLite browser: https://sqlitebrowser.org/

Or use command line:
```bash
sqlite3 security.db
.tables
SELECT * FROM cves;
```

### Reset Database
Just delete `security.db` and restart the server - it will recreate with sample data.

---

## 📝 Adding Your Own Data

Edit `database.js` to add more sample data, or the scanners will populate it automatically when you run scans.

---

## ✅ All Features Working

- ✅ Scan triggering
- ✅ Real-time status updates
- ✅ Dashboard with metrics
- ✅ Chatbot (queries SQLite)
- ✅ PDF/CSV export
- ✅ Feedback system
- ✅ Attack path visualization

**No Firebase. No cloud. Just local SQLite!** 🎉
