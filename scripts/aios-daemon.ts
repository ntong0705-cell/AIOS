
import { TMLAgent, createTMLSession } from '../src/aios/kernel/agent-tml';
import { config } from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

config({ path: '.env.local' });

const INBOX = 'aios_inbox.json';
const OUTBOX = 'aios_outbox.json';

async function startDaemon() {
  console.log('--- AIOS DAEMON STARTED ---');
  const agent = new TMLAgent({ temperature: 0.7 });
  const sessions = new Map();

  // Init
  if (!fs.existsSync(INBOX)) fs.writeFileSync(INBOX, JSON.stringify({ pending: false }));
  if (!fs.existsSync(OUTBOX)) fs.writeFileSync(OUTBOX, JSON.stringify({ updated: false }));

  setInterval(async () => {
    try {
      const rawInput = fs.readFileSync(INBOX, 'utf-8');
      if (!rawInput.trim()) return;
      
      const input = JSON.parse(rawInput);
      
      if (input.pending) {
        console.log(`[Daemon] Processing: ${input.message}`);
        
        let session = sessions.get(input.sessionId);
        if (!session) {
            session = agent.createSession({ debug: true });
            sessions.set(input.sessionId, session);
        }

        const start = Date.now();
        const output = await agent.process({ message: input.message, session });
        const duration = Date.now() - start;
        
        sessions.set(input.sessionId, output.session);

        const response = {
          updated: true,
          timestamp: Date.now(),
          duration,
          reply: output.session.history[output.session.history.length - 1].content,
          snapshot: output.tmlState?.snapshot || 'NO_SNAPSHOT',
          logs: output.session.context?.lastContextAudit || {},
          heat: output.tmlState?.metadata?.visualHeat || 0
        };

        fs.writeFileSync(OUTBOX, JSON.stringify(response, null, 2));
        fs.writeFileSync(INBOX, JSON.stringify({ pending: false }));
        console.log('[Daemon] Done.');
      }
    } catch (e) {
      // Ignore read errors (race conditions)
    }
  }, 500);
}

startDaemon();
