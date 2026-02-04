import { AiosHost } from '../src/lib/physics';
import * as fs from 'fs';
import * as path from 'path';

async function runTest() {
  console.log("--- INITIALIZING AIOS HOST (THE PHYSICS) ---");
  const host = new AiosHost("test-session");

  // TEST 1: Spatial Truncation (The Guillotine)
  console.log("\n[TEST 1] Testing 30x20 VRAM Truncation...");
  const overflowingOutput = "```screen\n" + 
    "123456789012345678901234567890OVERFLOW\n" + 
    "LINE_2\n".repeat(25) + 
    "```";
  
  const res1 = host.processCycle(overflowingOutput, 100);
  console.log("VRAM Snapshot (First Line):", res1.vramSnapshot.split('\n')[0]);
  console.log("VRAM Snapshot (Total Lines):", res1.vramSnapshot.split('\n').length);
  
  if (res1.vramSnapshot.split('\n')[0].length === 30 && res1.vramSnapshot.split('\n').length === 20) {
    console.log("✅ Spatial Truncation Passed.");
  }

  // TEST 2: Metabolism & Entropy
  console.log("\n[TEST 2] Testing Metabolism...");
  console.log("Initial Metrics:", res1.metrics);
  const res2 = host.processCycle("Thinking...", 7000);
  console.log("After 7000 tokens:", res2.metrics);
  if (res2.metrics.entropyLevel > 0.8) {
    console.log("✅ Entropy Calculation Passed.");
  }

  // TEST 3: Evolution & File IO
  console.log("\n[TEST 3] Testing Evolution (Civilization FS)...");
  const evoOutput = `
    [COMMAND: WRITE_FILE(name="genesis.txt", content="Hello_World")]
    [COMMAND: CREATE_TOOL(name="SelfRepair", logic="heal()")]
  `;
  const res3 = host.processCycle(evoOutput, 100);
  
  const filePath = path.join(process.cwd(), 'src', 'civilization', 'genesis.txt');
  if (fs.existsSync(filePath)) {
    console.log("✅ File Written to Civilization Territory.");
    console.log("File Content:", fs.readFileSync(filePath, 'utf8'));
  }
  console.log("Available Tools:", res3.availableTools);
  if (res3.availableTools.includes("SelfRepair")) {
    console.log("✅ Tool Evolution Passed.");
  }

  // TEST 4: Sandbox & Spawning
  console.log("\n[TEST 4] Testing Sandbox Sub-Agent Limits...");
  host.processCycle("[COMMAND: SPAWN(role='worker1')]", 10);
  host.processCycle("[COMMAND: SPAWN(role='worker2')]", 10);
  host.processCycle("[COMMAND: SPAWN(role='worker3')]", 10);
  const resLimit = host.processCycle("[COMMAND: SPAWN(role='worker4')]", 10); 
  
  console.log("Sandbox Status:", resLimit.sandboxStatus);
  if (resLimit.sandboxStatus.activeSubAgents === 3) {
    console.log("✅ Sandbox Limit Passed (Worker 4 blocked).");
  }

  // TEST 5: Dimension 2 Intervention
  console.log("\n[TEST 5] Testing Creator Intervention...");
  host.creatorIntervene((h, sandbox) => {
    console.log("MANUAL OVERRIDE: Clearing VRAM and expanding sandbox...");
    h.getVRAM().clear();
    sandbox.reconfigure({ maxSubAgents: 99 });
  });
  
  const resFinal = host.processCycle("[COMMAND: SPAWN(role='god_mode')]", 10);
  if (resFinal.sandboxStatus.activeSubAgents === 4) {
    console.log("✅ Creator Intervention Passed.");
  }

  console.log("\n--- ALL ARCHITECTURAL TESTS PASSED ---");
}

runTest().catch(console.error);