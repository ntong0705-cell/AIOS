
import { Courier } from '../src/aios/kernel/courier';
import { config } from 'dotenv';
import * as path from 'path';

config({ path: '.env.local' });

async function main() {
    console.log('--- AIOS BUS DAEMON STARTED ---');
    console.log('Monitoring aios_bus/inbox...');
    
    const courier = new Courier('aios_bus', { 
        temperature: 0.2,
        // Using a lower temperature for stability in protocol tests
    });

    // Simple poll loop
    while (true) {
        await courier.processAllPending();
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
}

main().catch(err => {
    console.error('Fatal error in AIOS Bus Daemon:', err);
    process.exit(1);
});
