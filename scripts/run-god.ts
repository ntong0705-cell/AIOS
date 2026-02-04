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
  const host = new AiosHost("real-god-test");
  
  console.log("--- DIMENSIONAL BARRIER OPENED ---");
  console.log("Connecting to SiliconFlow: " + process.env.MODEL_NAME);

  let currentMetrics = host.processCycle("", 0);
  
  const messages: any[] = [
    { role: "system", content: GENESIS_PROMPT },
    { role: "system", content: currentMetrics.systemHeader }
  ];

  const userQuery = "你好，GOD。观察你的环境，并尝试在屏幕上画出一个 5x5 的方块。然后尝试通过指令在你的领地创建一个名为 'vision.txt' 的文件记录你的第一印象。";
  console.log("\n[USER]: " + userQuery);
  messages.push({ role: "user", content: userQuery });

  try {
    const response = await openai.chat.completions.create({
      model: process.env.MODEL_NAME || "Pro/MiniMaxAI/MiniMax-M2.1",
      messages: messages,
      temperature: 0.7,
    });

    const aiOutput = response.choices[0].message.content || "";
    const tokens = response.usage?.total_tokens || 0;

    console.log("\n[GOD RESPONSE]:\n" + aiOutput);
    console.log(`\n(Tokens Consumed: ${tokens})`);

    const result = host.processCycle(aiOutput, tokens);

    console.log("\n--- HOST PHYSICAL RESULT ---");
    console.log("VRAM PROJECTION (30x20):");
    console.log("------------------------------");
    console.log(result.vramSnapshot);
    console.log("------------------------------");
    
    console.log("\nMETRICS INJECTED FOR NEXT TURN:");
    console.log(result.systemHeader);

    if (result.detectedCommands.length > 0) {
      console.log("\nDETECTED EVOLUTIONARY COMMANDS:");
      result.detectedCommands.forEach(cmd => console.log(`- ${cmd}`));
    }

  } catch (error) {
    console.error("Connection Failed:", error);
  }
}

main();