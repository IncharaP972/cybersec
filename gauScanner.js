
const { exec } = require('child_process');

const domain = process.argv[2];

if (!domain) {
  console.error('Error: Please provide a domain to scan.');
  process.exit(1);
}

// Execute the 'gau' command on the target domain
const gauProcess = exec(`gau ${domain}`);

// Process the stream of URLs from gau's stdout
gauProcess.stdout.on('data', (data) => {
  // Output the raw URLs to be processed by the orchestrator
  console.log(data.toString());
});

// Log any errors from the gau process to stderr
gauProcess.stderr.on('data', (data) => {
  // Don't log to console.error, let the orchestrator handle it
});
