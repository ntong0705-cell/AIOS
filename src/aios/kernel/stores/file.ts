import * as fs from 'fs';
import * as path from 'path';
import type { ISession } from '../../protocol';
import type { ISessionStore } from './base';

export class FileSessionStore implements ISessionStore {
  private sessionsDir: string;

  constructor(sessionsDir: string = 'aios_bus/sessions') {
    this.sessionsDir = sessionsDir;
    if (!fs.existsSync(this.sessionsDir)) {
      fs.mkdirSync(this.sessionsDir, { recursive: true });
    }
  }

  async get(id: string): Promise<ISession | undefined> {
    const filePath = path.join(this.sessionsDir, `${id}.json`);
    if (!fs.existsSync(filePath)) return undefined;
    try {
      const data = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(data);
    } catch (e) {
      return undefined;
    }
  }

  async save(session: ISession): Promise<void> {
    const filePath = path.join(this.sessionsDir, `${session.id}.json`);
    fs.writeFileSync(filePath, JSON.stringify(session, null, 2));
  }

  async delete(id: string): Promise<void> {
    const filePath = path.join(this.sessionsDir, `${id}.json`);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }

  async list(): Promise<string[]> {
    return fs.readdirSync(this.sessionsDir)
      .filter(f => f.endsWith('.json'))
      .map(f => f.replace('.json', ''));
  }

  async clear(): Promise<void> {
    const files = fs.readdirSync(this.sessionsDir).filter(f => f.endsWith('.json'));
    for (const file of files) {
      fs.unlinkSync(path.join(this.sessionsDir, file));
    }
  }
}
