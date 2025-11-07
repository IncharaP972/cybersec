# 🔍 Debug Logging Guide

## ✅ Enhanced Logging Added

I've added comprehensive logging to help you see exactly what's happening in real-time.

---

## 📊 Where to See Logs

### **Browser Console (F12)**
Open Developer Tools → Console tab

You'll now see detailed logs like:
```
[DASHBOARD] Fetching dashboard data...
[DASHBOARD] Response status: 200
[DASHBOARD] Data received: {domain: "www.google.com", ...}
[UI] Updating UI with data: {...}
[UI] Header updated - Domain: www.google.com
[GRAPH] Fetching critical graph data...
[RECOMMENDATIONS] Fetching recommendations...
[POLLING] Starting status polling for job: 1730999999999
[POLLING] Checking status for job: 1730999999999
[POLLING] Status response: {status: "running", ...}
[POLLING] Scan completed! Starting refresh...
[POLLING] Waiting 2 seconds before refresh...
[POLLING] Starting data refresh now...
```

### **Server Terminal**
The terminal where you ran `node server-simple.js`

You'll see logs like:
```
[SCAN] ===== Scan request received =====
[SCAN] Target: www.google.com
[SCAN] Created job ID: 1730999999999
[SCAN] Storing job in database...
[SCAN] Starting 5-second scan simulation...
[STATUS] Checking status for job: 1730999999999
[STATUS] Job status: {status: "running", ...}
[SCAN] Scan timer completed for job: 1730999999999
[SCAN] Job marked as completed
[SCAN] ✅ Scan completed for target: www.google.com
[API] ===== /api/summary called =====
[API] Database ready: true
[API] Querying database...
[API] Hosts found: 2
[API] Risk score calculated: 6.2
[API] Current target: www.google.com
[API] Sending response: {...}
```

---

## 🎯 What Each Log Prefix Means

| Prefix | Location | Purpose |
|--------|----------|---------|
| `[DASHBOARD]` | Browser | Dashboard data fetching |
| `[GRAPH]` | Browser | Attack graph loading |
| `[RECOMMENDATIONS]` | Browser | Recommendations loading |
| `[UI]` | Browser | UI updates |
| `[POLLING]` | Browser | Scan status checking |
| `[SCAN]` | Server | Scan initiation & completion |
| `[STATUS]` | Server | Status check requests |
| `[API]` | Server | API endpoint calls |

---

## 🧪 How to Debug Issues

### **Issue: Dashboard not updating after scan**

**Check Browser Console:**
1. Look for `[POLLING] Scan completed!`
2. Then `[POLLING] Starting data refresh now...`
3. Then `[DASHBOARD] Fetching dashboard data...`
4. Then `[UI] Updating UI with data`

**Check Server Terminal:**
1. Look for `[SCAN] ✅ Scan completed`
2. Then `[API] ===== /api/summary called =====`
3. Then `[API] Sending response`

### **Issue: Scan not starting**

**Check Browser Console:**
- Should see: `[POLLING] Starting status polling`
- If not, check for errors

**Check Server Terminal:**
- Should see: `[SCAN] ===== Scan request received =====`
- If not, check network tab in browser

### **Issue: Data not loading on page load**

**Check Browser Console:**
- Should see: `[DASHBOARD] Fetching dashboard data...`
- Then: `[DASHBOARD] Data received`
- Then: `[UI] Updating UI`

**Check Server Terminal:**
- Should see: `[API] ===== /api/summary called =====`
- Then: `[API] Sending response`

---

## 📝 Example Full Scan Flow

### **Browser Console:**
```
[POLLING] Starting status polling for job: 1730999999999
[POLLING] Checking status for job: 1730999999999
[POLLING] Status response: {status: "running"}
[POLLING] Scan still running...
[POLLING] Checking status for job: 1730999999999
[POLLING] Status response: {status: "completed"}
[POLLING] Scan completed! Starting refresh...
[POLLING] Waiting 2 seconds before refresh...
[POLLING] Starting data refresh now...
[DASHBOARD] Fetching dashboard data...
[DASHBOARD] Response status: 200
[DASHBOARD] Data received: {...}
[UI] Updating UI with data
[UI] Header updated - Domain: www.google.com
[GRAPH] Fetching critical graph data...
[GRAPH] Graph data received
[RECOMMENDATIONS] Fetching recommendations...
[RECOMMENDATIONS] Data received
```

### **Server Terminal:**
```
[SCAN] ===== Scan request received =====
[SCAN] Target: www.google.com
[SCAN] Created job ID: 1730999999999
[SCAN] Starting 5-second scan simulation...
[STATUS] Checking status for job: 1730999999999
[STATUS] Job status: {status: "running"}
[SCAN] Scan timer completed for job: 1730999999999
[SCAN] ✅ Scan completed for target: www.google.com
[STATUS] Checking status for job: 1730999999999
[STATUS] Job status: {status: "completed"}
[API] ===== /api/summary called =====
[API] Hosts found: 2
[API] Current target: www.google.com
[API] Sending response
```

---

## 🎯 Quick Troubleshooting

**If you see this in browser:**
- `[DASHBOARD] Failed to fetch` → Server is down or wrong URL
- `[POLLING] Status check error` → Status endpoint failing
- `[UI] Updating UI` but no visual change → Check for JS errors

**If you see this in server:**
- `[API] ERROR: Database not ready` → Database initialization failed
- `[STATUS] ERROR: Job not found` → Job expired or wrong ID
- `[API] ERROR fetching summary` → Database query failed

---

## 💡 Tips

1. **Keep both consoles open** - Browser (F12) + Server Terminal
2. **Clear console before testing** - Easier to see new logs
3. **Look for ERROR or FAILED** - Quick way to spot issues
4. **Check timestamps** - Ensure logs are recent
5. **Follow the flow** - SCAN → STATUS → API → DASHBOARD → UI

---

## 🚀 Now Try It!

1. Open browser console (F12)
2. Refresh the page
3. Watch the logs flow
4. Run a scan
5. See exactly what happens at each step!

**You now have full visibility into the entire system!** 🎉
