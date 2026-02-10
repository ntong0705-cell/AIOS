import { AIOSAgentSDK } from './src/services/bridge/sdk/aios-agent-sdk';

async function main() {
  const sdk = new AIOSAgentSDK({ busRoot: 'aios_bus', debug: false });

  try {
    // 1. Session Inspector
    console.log('=== 1. Session Inspector ===');
    const session = await sdk.getSession('sess_8df5b893');
    console.log('Session found:', session ? 'yes' : 'no');
    if (session) {
      console.log('  turnCount:', session.turnCount);
      console.log('  mode:', JSON.stringify(session.mode));
    }

    // 2. Direct Channel
    console.log('\n=== 2. Direct Channel ===');
    console.log('Connected:', sdk.devtools.isDirectChannelConnected());
    try {
      await sdk.devtools.initializeDirectChannel();
      console.log('Direct Channel initialized');
      console.log('Connected now:', sdk.devtools.isDirectChannelConnected());

      // simulateFast
      const fast = await sdk.devtools.simulateFast('<Box border="single" title="TEST" width=20 height=5><Text>Hello</Text></Box>');
      console.log('simulateFast:', JSON.stringify(fast, null, 2));
    } catch (e: any) {
      console.log('Direct Channel not available:', e.message);
    }

    // 3. simulate (legacy, through LLM — skipping as it takes 30s+)
    console.log('\n=== 3. Legacy simulate ===');
    console.log('(skipped — uses LLM, takes 30s+)');

    // 4. Cache Stats
    console.log('\n=== 4. Cache Stats ===');
    const cacheStats = sdk.devtools.getCacheStats();
    console.log(JSON.stringify(cacheStats, null, 2));

    // 5. Quick Health Check
    console.log('\n=== 5. Quick Health Check ===');
    const health = await sdk.quickHealthCheck();
    console.log(JSON.stringify(health, null, 2));

    // 6. Full Health Check
    console.log('\n=== 6. Full Health Check ===');
    const fullHealth = await sdk.healthCheck();
    console.log('Status:', fullHealth.status);
    console.log('Daemon running:', fullHealth.daemonRunning);
    console.log('Outbox writable:', fullHealth.outboxWritable);
    console.log('Notifier ready:', fullHealth.notifierReady);
    console.log('Components:', Object.keys(fullHealth.components || {}));

    // 7. Export Metrics
    console.log('\n=== 7. Exported Metrics (keys) ===');
    const metrics = sdk.exportMetrics();
    console.log('Metric keys:', Object.keys(metrics));

  } finally {
    await sdk.dispose();
  }
}

main().catch(console.error);
