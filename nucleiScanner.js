
const { exec } = require('child_process');

const target = process.argv[2];

if (!target) {
  console.error('Usage: node nucleiScanner.js <target>');
  process.exit(1);
}

// The -jsonl flag outputs results in JSON Lines format (one JSON object per line).
// The -silent flag suppresses noisy metadata that isn't part of the JSON output.
const command = `nuclei -u ${target} -jsonl -silent`;

exec(command, (error, stdout, stderr) => {
    // The orchestrator will capture stderr and log it as a warning.
    // We only care about stdout which contains the JSONL data.
    console.log(stdout);
});
