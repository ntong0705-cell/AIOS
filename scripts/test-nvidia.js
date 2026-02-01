const fs = require('fs');
const path = require('path');

// Read API Key from .env.local
const envPath = path.join(process.cwd(), '.env.local');
let apiKey = '';
try {
  const envContent = fs.readFileSync(envPath, 'utf8');
  const match = envContent.match(/NVIDIA_API_KEY=(.+)/);
  if (match) apiKey = match[1].trim();
} catch (e) {
  console.error("Error reading .env.local:", e.message);
  process.exit(1);
}

if (!apiKey) {
  console.error("NVIDIA_API_KEY not found in .env.local");
  process.exit(1);
}

console.log(`Testing NVIDIA API connection... (Model: minimaxai/minimax-m2.1)`);

const invokeUrl = "https://integrate.api.nvidia.com/v1/chat/completions";

const payload = {
  model: "minimaxai/minimax-m2.1",
  messages: [
    { role: "user", content: "Say 'MiniMax 2.1 Connection Successful' if you can read this." }
  ],
  max_tokens: 50,
  temperature: 0.7
};

(async () => {
  try {
    const response = await fetch(invokeUrl, {
      method: 'POST',
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`API Error ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    console.log("\nResponse Received:");
    console.log("------------------");
    console.log(data.choices[0].message.content.trim());
    console.log("------------------");
    console.log("Test Passed.");
  } catch (error) {
    console.error("\nTest Failed:", error.message);
  }
})();
