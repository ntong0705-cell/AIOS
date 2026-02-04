import { NextResponse } from 'next/server';
import { AiosHost } from '@/lib/physics/host';
import * as fs from 'fs';
import * as path from 'path';

const host = new AiosHost("global-evolution");

export async function GET() {
  const state = host.processCycle("", 0);
  
  // Get territory files
  const dir = path.join(process.cwd(), 'src', 'civilization');
  let files: string[] = [];
  if (fs.existsSync(dir)) {
    files = fs.readdirSync(dir).filter(f => !f.startsWith('.host'));
  }

  return NextResponse.json({
    vram: state.vramSnapshot,
    metrics: state.metrics,
    tools: state.availableTools,
    files: files,
    logs: state.physicalLog
  });
}
