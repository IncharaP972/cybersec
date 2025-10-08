
const { exec } = require('child_process');

const domain = process.argv[2];

if (!domain) {
  console.error('Error: Please provide a domain to scan.');
  process.exit(1);
}

const subfinderProcess = exec(`subfinder -d ${domain} -silent`);

subfinderProcess.stdout.on('data', (data) => {
    // Output each subdomain on a new line
    console.log(data.toString());
});
