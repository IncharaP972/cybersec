const functions = require('firebase-functions');

exports.loadApiKeys = functions.https.onCall((data, context) => {
  // Access the configured API keys and URLs from Firebase environment config
  const vulnersKey = functions.config().vulners.key;
  const shodanKey = functions.config().shodan.key;
  const openrouterKey = functions.config().openrouter.key;
  const nvdCveUrl = functions.config().nvd.cve_api_url;
  const nvdCveHistoryUrl = functions.config().nvd.cve_history_api_url;

  // In a real application, you would use these keys and URLs to make API calls.
  // For this demonstration, we'll just return them to show they were loaded.
  return {
    vulnersKey: vulnersKey,
    shodanKey: shodanKey,
    openrouterKey: openrouterKey,
    nvdCveUrl: nvdCveUrl,
    nvdCveHistoryUrl: nvdCveHistoryUrl
  };
});
