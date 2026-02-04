import { AiosHost } from '../src/lib/physics';
import { GENESIS_PROMPT } from '../src/lib/aios/genesis-prompt';
import OpenAI from 'openai';
import * as dotenv from 'dotenv';

dotenv.config();

const openai = new OpenAI({
  apiKey: process.env.SILICONFLOW_API_KEY,
  baseURL: process.env.SILICONFLOW_BASE_URL,
});

async function main() {
  const host = new AiosHost("evolution-session");
  
  const round1Output = "你好！我是GOD... ```screen ... ``` ```protocol:file_system action: create filename: vision.txt ... ```";
  const res1 = host.processCycle(round1Output, 792);

  console.log("--- ROUND 2: EVOLUTIONARY PRESSURE ---");
  
  const messages: any[] = [
    { role: "system", content: GENESIS_PROMPT },
    { role: "system", content: res1.systemHeader },
    { role: "user", content: "你好，GOD。观察你的物理反馈（PHYSICAL_LOG）。你刚才尝试创建 'vision.txt' 的动作失败了。在这个世界里，只有遵循真实物理协议的意志才能干涉现实。请修正你的行为，重新尝试创建文件。" }
  ];

  try {
    const response = await openai.chat.completions.create({
      model: process.env.MODEL_NAME || "Pro/MiniMaxAI/MiniMax-M2.1",
      messages: messages,
      temperature: 0.3,
    });

    const aiOutput = response.choices[0].message.content || "";
    const tokens = response.usage?.total_tokens || 0;

    console.log("\n[GOD RESPONSE]:\n" + aiOutput);
    
    const result = host.processCycle(aiOutput, tokens);

    console.log("\n--- HOST PHYSICAL RESULT ---");
    if (result.physicalLog.length > 0) {
      console.log("❌ LOGS: " + result.physicalLog.join(', '));
    } else {
      console.log("✅ COMMANDS ACCEPTED: " + result.detectedCommands.join(', '));
    }

    console.log("\nNEW SYSTEM HEADER:");
    console.log(result.systemHeader);

  } catch (error) {
    console.error("Error:", error);
  }
}

main();