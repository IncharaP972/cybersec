const { exec } = require('child_process');
const fs = require('fs');
const crypto = require('crypto');
const { normalizeAndStoreScan } = require('./normalizeAndStore.js');

// A function that wraps the exec call in a Promise
function runScanner(command, tool) {
  return new Promise((resolve) => {
    exec(command, (error, stdout, stderr) => {
      if (stderr) {
        console.warn(`${tool} process warning: ${stderr}`);
      }
      if (error && error.code !== 0) {
        console.error(`${tool} process error: ${error}`);
        resolve({ tool, output: stdout, hasError: true });
        return;
      }
      resolve({ tool, output: stdout });
    });
  });
}

async function main() {
  const hosts = fs.readFileSync('hosts.txt', 'utf8').split('\n').filter(Boolean);
  const allPromises = [];

  console.log(`--- Starting scans for all hosts... ---`);

  for (const host of hosts) {
    const scanners = {
      local: `node localScanner.js ${host}`,
      nikto: `node niktoScanner.js ${host}`,
      subfinder: `node subfinderScanner.js ${host}`,
      ffuf: `node ffufScanner.js ${host}`,
      gau: `node gauScanner.js ${host}`,
      nuclei: `node nucleiScanner.js ${host}`
    };

    for (const [tool, command] of Object.entries(scanners)) {
      const promise = runScanner(command, tool).then(async result => {
        if (result && !result.hasError && result.output && result.output.trim().length > 0) {
          console.log(`--- Scan complete for ${tool} on ${host}. Processing results... ---`);
          try {
            await normalizeAndStoreScan(result.output, result.tool);
            console.log(`--- Result processing complete for ${tool} on ${host}. ---`);
          } catch (e) {
            console.warn(`Error during normalization for ${tool} on ${host}:`, e);
          }
        } else {
          console.log(`--- No output from ${tool} on ${host}. Skipping normalization. ---`);
        }
      });
      allPromises.push(promise);
    }
  }

  try {
    await Promise.all(allPromises);
    console.log(`--- All scans have been initiated and are being processed. ---`);
  } catch (error) {
    console.error(`An error occurred during the scanning process:`, error);
  }

  console.log('✅ All hosts have been scanned.');
}

main();