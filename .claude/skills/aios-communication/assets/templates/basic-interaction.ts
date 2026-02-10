#!/usr/bin/env tsx
/**
 * Basic Interaction Template
 *
 * Simple example of sending a message to AIOS and displaying the result.
 * This is the minimal code needed to interact with AIOS.
 */

import { AIOSAgentSDK } from '../../../../src/services/bridge/sdk';

async function main() {
  // 1. Create SDK instance
  const sdk = new AIOSAgentSDK({
    busRoot: 'aios_bus',
    notifierType: 'auto',
    debug: false
  });

  try {
    // 2. Send message and wait for result
    console.log('Sending message...\n');

    const result = await sdk.send('Draw a box with HELLO', {
      waitForCompletion: true,
      timeout: 60000
    });

    // 3. Display result
    console.log('Session ID:', result.sessionId);
    console.log('Status:', result.status);

    if (result.receipt?.success) {
      console.log('\nASCII Output:');
      console.log(result.receipt.snapshot);
    } else {
      console.error('Error:', result.receipt?.error);
    }

  } catch (error) {
    console.error('Failed:', error instanceof Error ? error.message : error);
  } finally {
    // 4. Always cleanup
    sdk.dispose();
  }
}

main();
