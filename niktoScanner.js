
const { exec } = require('child_process');

const host = process.argv[2];

if (!host) {
  console.error('Usage: node niktoScanner.js <host>');
  process.exit(1);
}

const command = `nikto -h ${host} -o - -F json`;

exec(command, (error, stdout, stderr) => {
  if (error) {
    // Nikto exits with an error code even on successful scans, 
    // so we'll rely on stdout having content.
  }
  console.log(stdout);
});
