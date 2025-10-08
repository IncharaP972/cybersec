const { exec } = require('child_process');
const fs = require('fs');

const target = process.argv[2];
if (!target) {
  console.error('Error: Please provide a target host.');
  process.exit(1);
}

const outputFile = `/tmp/ffuf_results_${target}.json`;

const command = `ffuf -w common-web-paths.txt -u http://${target}/FUZZ -o ${outputFile} -of json -silent -maxtime 120`;

exec(command, (error, stdout, stderr) => {
  fs.readFile(outputFile, 'utf8', (readErr, data) => {
    fs.unlink(outputFile, (unlinkErr) => {
      // Ignore unlink errors
    });

    if (readErr) {
      // If ffuf fails, output an empty result to prevent downstream errors
      console.log(JSON.stringify({ results: [] }));
      return;
    }

    console.log(data);
  });
});
