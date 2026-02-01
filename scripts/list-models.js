const fs = require('fs');
const path = require('path');

const envPath = path.join(process.cwd(), '.env.local');
let apiKey = '';
try {
  const envContent = fs.readFileSync(envPath, 'utf8');
  const match = envContent.match(/NVIDIA_API_KEY=(.+)/);
  if (match) apiKey = match[1].trim();
} catch (e) {}

if (!apiKey) {
  apiKey = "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";
}

const url = "https://integrate.api.nvidia.com/v1/models";

(async () => {
  try {
    const response = await fetch(url, {
      headers: { "Authorization": `Bearer ${apiKey}` }
    });
    const data = await response.json();
    const modelIds = data.data.map(m => m.id).sort();
    console.log(modelIds.join('\n'));
  } catch (error) {
    console.error(error);
  }
})();
