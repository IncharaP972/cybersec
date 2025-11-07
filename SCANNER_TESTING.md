# 🔍 Scanner Testing Guide

## ✅ Real Scanners Now Connected!

Your dashboard will now run **actual security scans** and show real results!

---

## 🚀 What Changed

### **Before:**
- Scan button → 5-second simulation → Same sample data

### **Now:**
- Scan button → **Real Nmap scan** → New data in database → Dashboard updates

---

## 📊 What You'll See in Console

### **Server Terminal Output:**

When you run a scan, you'll see:

```
[SCAN] ===== Scan request received =====
[SCAN] Target: scanme.nmap.org
[SCAN] Written target to hosts.txt
[SCAN] Starting REAL scan with orchestrator...

========================================
🚀 Starting scans for 1 host(s)...
========================================

📍 Target: scanme.nmap.org

[LOCAL] Running: node localScanner.js scanme.nmap.org
[LOCAL] Output length: 1234 bytes
[LOCAL] Output preview:
{
  "host": "scanme.nmap.org",
  "ports": [
    {"port": 22, "state": "open", "service": "ssh"},
    {"port": 80, "state": "open", "service": "http"},
    {"port": 443, "state": "open", "service": "https"}
  ]
}

[LOCAL] ✅ Scan complete for scanme.nmap.org
[LOCAL] Parsed JSON data: {...}
[LOCAL] Storing service: ssh (22)
[LOCAL] Storing service: http (80)
[LOCAL] Storing service: https (443)

========================================
✅ All scans completed!
========================================

[SCAN] Orchestrator finished with code: 0
[SCAN] ✅ Scan completed for target: scanme.nmap.org
```

---

## 🧪 How to Test

### **Step 1: Start a Scan**
1. Enter a target: `scanme.nmap.org`
2. Click "Start Scan"
3. Watch the server terminal

### **Step 2: Watch Scanner Output**
You'll see:
- `[LOCAL]` - Nmap scanner running
- Service discovery results
- Database storage operations

### **Step 3: Check Dashboard**
After scan completes:
- Hosts count updates
- Services count updates
- New services appear in database

---

## 🔧 Available Scanners

Currently enabled:
- ✅ **Nmap (localScanner.js)** - Port scanning, service detection

To enable more scanners, edit `orchestrator-sqlite.js` line 113-118:
```javascript
const scanners = {
    local: `node localScanner.js ${host}`,
    nikto: `node niktoScanner.js ${host}`,      // Uncomment if installed
    subfinder: `node subfinderScanner.js ${host}`, // Uncomment if installed
    nuclei: `node nucleiScanner.js ${host}`     // Uncomment if installed
};
```

---

## 📝 Scanner Output Format

### **Nmap (localScanner.js)**
```json
{
  "host": "scanme.nmap.org",
  "ports": [
    {
      "port": 22,
      "state": "open",
      "service": "ssh",
      "version": "OpenSSH 7.4"
    }
  ]
}
```

### **Nuclei (if enabled)**
```json
{
  "vulnerabilities": [
    {
      "cve": "CVE-2021-44228",
      "severity": 10.0,
      "description": "Log4Shell RCE"
    }
  ]
}
```

---

## 🎯 What Gets Stored

After each scan:

### **Hosts Table:**
```sql
INSERT INTO hosts (id, label) 
VALUES ('host-scanme.nmap.org', 'scanme.nmap.org')
```

### **Services Table:**
```sql
INSERT INTO services (id, label, host_id, port, protocol)
VALUES ('service-scanme.nmap.org-22', 'ssh (22)', 'host-scanme.nmap.org', 22, 'tcp')
```

### **CVEs Table (if vulnerabilities found):**
```sql
INSERT INTO cves (id, label, cvss_score, description)
VALUES ('CVE-2021-44228', 'CVE-2021-44228', 10.0, 'Log4Shell RCE')
```

---

## 🔍 Verify Results

### **Check Database:**
```bash
# View all hosts
sqlite3 security.db "SELECT * FROM hosts;"

# View all services
sqlite3 security.db "SELECT * FROM services;"

# View scan jobs
sqlite3 security.db "SELECT * FROM scan_jobs ORDER BY start_time DESC LIMIT 5;"
```

### **Check Dashboard:**
- Hosts count should increase
- Services count should increase
- New entries in database

---

## ⚠️ Requirements

### **For Nmap Scanner:**
- Nmap must be installed: `nmap --version`
- If not installed: Download from https://nmap.org/download.html

### **For Other Scanners:**
- Nikto: `nikto -Version`
- Subfinder: `subfinder -version`
- Nuclei: `nuclei -version`

---

## 🐛 Troubleshooting

### **Issue: "Nmap not found"**
**Solution:** Install Nmap or update PATH

### **Issue: Scan takes too long**
**Solution:** Normal! Real scans take 30s-5min depending on target

### **Issue: No new data after scan**
**Check:**
1. Server terminal for `[LOCAL] Storing service` messages
2. Any errors in `[SCANNER ERROR]` logs
3. Database: `SELECT COUNT(*) FROM services;`

---

## 💡 Tips

1. **Use safe targets:** `scanme.nmap.org`, `testphp.vulnweb.com`
2. **Watch the terminal:** All scanner output is logged
3. **Be patient:** Real scans take time (30s-5min)
4. **Check database:** Verify data is actually stored

---

## 🎉 Now Try It!

1. **Refresh browser** (Ctrl+Shift+R)
2. **Enter target:** `scanme.nmap.org`
3. **Click "Start Scan"**
4. **Watch server terminal** for scanner output
5. **Wait for completion** (30-60 seconds)
6. **See dashboard update** with real data!

**You're now running REAL security scans!** 🚀
