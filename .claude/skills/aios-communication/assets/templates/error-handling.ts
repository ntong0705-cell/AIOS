#!/usr/bin/env tsx
/**
 * Error Handling Template
 *
 * Comprehensive error handling patterns for AIOS communication.
 */

import { AIOSAgentSDK } from '../../../../src/services/bridge/sdk';
import {
  AIOSAgentTimeoutError,
  AIOSAgentNetworkError,
  AIOSAgentProcessingError,
  isAIOSAgentTimeoutError,
  isAIOSAgentNetworkError
} from '../../../../src/services/bridge/errors';

// Configuration
const CONFIG = {
  maxRetries: 3,
  baseDelay: 1000,
  defaultTimeout: 60000
};

/**
 * Retry an operation with exponential backoff
 */
async function withRetry<T>(
  operation: () => Promise<T>,
  operationName: string,
  maxRetries = CONFIG.maxRetries
): Promise<T> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`  Attempt ${attempt}/${maxRetries}...`);
      return await operation();
    } catch (error) {
      const isRetryable =
        error instanceof AIOSAgentNetworkError ||
        (error instanceof AIOSAgentProcessingError &&
          error.receiptError?.includes('rate limit'));

      if (!isRetryable || attempt === maxRetries) {
        throw error;
      }

      const delay = CONFIG.baseDelay * Math.pow(2, attempt - 1);
      console.log(`  Retrying in ${delay}ms...`);
      await new Promise(r => setTimeout(r, delay));
    }
  }

  throw new Error('Max retries exceeded');
}

/**
 * Send message with comprehensive error handling
 */
async function sendWithErrorHandling(
  sdk: AIOSAgentSDK,
  message: string,
  sessionId?: string
): Promise<{ success: boolean; result?: any; error?: string; recoverable?: boolean }> {
  try {
    const result = await sdk.send(message, {
      sessionId,
      waitForCompletion: true,
      timeout: CONFIG.defaultTimeout,
      onProgress: (status) => {
        console.log(`  Status: ${status}`);
      }
    });

    return { success: true, result };

  } catch (error) {
    // Handle specific error types
    if (isAIOSAgentTimeoutError(error)) {
      console.error('  → Timeout error');
      console.error(`     Mail ID: ${error.mailId}`);
      console.error(`     Timeout: ${error.timeoutMs}ms`);

      // Try to recover the receipt
      try {
        console.log('  → Attempting to recover receipt...');
        const receipt = await sdk.waitForReceipt(error.mailId, 30000);
        if (receipt) {
          console.log('  → Receipt recovered!');
          return { success: true, result: { receipt } };
        }
      } catch {
        // Recovery failed
      }

      return {
        success: false,
        error: `Timeout after ${error.timeoutMs}ms`,
        recoverable: true
      };
    }

    if (isAIOSAgentNetworkError(error)) {
      console.error('  → Network error');
      console.error(`     Message: ${error.message}`);

      if (error.cause) {
        console.error(`     Cause: ${error.cause.message}`);
      }

      return {
        success: false,
        error: `Network error: ${error.message}`,
        recoverable: true
      };
    }

    if (error instanceof AIOSAgentProcessingError) {
      console.error('  → Processing error');
      console.error(`     Message: ${error.message}`);
      console.error(`     Receipt error: ${error.receiptError}`);

      // Check for specific error patterns
      if (error.receiptError?.includes('API key')) {
        return {
          success: false,
          error: 'Invalid API key - check .env.local',
          recoverable: false
        };
      }

      if (error.receiptError?.includes('rate limit')) {
        return {
          success: false,
          error: 'Rate limited - retry later',
          recoverable: true
        };
      }

      return {
        success: false,
        error: error.receiptError || error.message,
        recoverable: false
      };
    }

    // Unknown error
    console.error('  → Unexpected error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
      recoverable: false
    };
  }
}

/**
 * Health check with detailed diagnostics
 */
async function checkHealth(sdk: AIOSAgentSDK): Promise<{
  healthy: boolean;
  issues: string[];
  recommendations: string[];
}> {
  const issues: string[] = [];
  const recommendations: string[] = [];

  try {
    const health = await sdk.healthCheck();

    if (!health.daemonRunning) {
      issues.push('Daemon not running');
      recommendations.push('Start daemon: npx tsx scripts/aios-enhanced-daemon.ts');
    }

    if (!health.notifierReady) {
      issues.push('Notifier not ready');
      recommendations.push('Check aios_bus/callbacks/ directory permissions');
    }

    if (!health.outboxWritable) {
      issues.push('Cannot write to outbox');
      recommendations.push('Check aios_bus/outbox/ permissions');
    }

    return {
      healthy: issues.length === 0,
      issues,
      recommendations
    };

  } catch (error) {
    return {
      healthy: false,
      issues: [`Health check failed: ${error}`],
      recommendations: ['Check SDK configuration', 'Verify aios_bus/ directory exists']
    };
  }
}

// Example usage
async function main() {
  console.log('=== Error Handling Demo ===\n');

  const sdk = new AIOSAgentSDK({ debug: true });

  try {
    // 1. Health check
    console.log('1. Checking health...');
    const health = await checkHealth(sdk);

    if (!health.healthy) {
      console.error('   Health check failed:');
      for (const issue of health.issues) {
        console.error(`   - ${issue}`);
      }
      for (const rec of health.recommendations) {
        console.log(`   → ${rec}`);
      }
      return;
    }
    console.log('   ✓ Healthy\n');

    // 2. Send with retry
    console.log('2. Sending message with retry...');
    const result = await withRetry(
      () => sendWithErrorHandling(sdk, 'Draw a box'),
      'Send message'
    );

    if (result.success) {
      console.log('   ✓ Success!');
      console.log('   Output:', result.result?.receipt?.snapshot?.slice(0, 100));
    } else {
      console.error('   ✗ Failed:', result.error);
      if (result.recoverable) {
        console.log('   → This error is recoverable, you can retry');
      }
    }

    // 3. Demonstrate error handling
    console.log('\n3. Testing error scenarios...');

    // Simulate timeout with very short timeout
    console.log('   Testing timeout handling...');
    try {
      await sdk.send('Test', {
        waitForCompletion: true,
        timeout: 1  // 1ms - will definitely timeout
      });
    } catch (error) {
      if (isAIOSAgentTimeoutError(error)) {
        console.log('   ✓ Timeout handled correctly');
      }
    }

  } finally {
    sdk.dispose();
    console.log('\n=== Demo Complete ===');
  }
}

main().catch(console.error);
