import fs from 'node:fs/promises';
import { ensureDir } from './utils.js';

const DEFAULT_STATE = {
  processedUsernames: {},
};

export class StateStore {
  constructor(filePath = 'data/state.json') {
    this.filePath = filePath;
    this.state = structuredClone(DEFAULT_STATE);
  }

  async load() {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      this.state = { ...structuredClone(DEFAULT_STATE), ...JSON.parse(raw) };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  hasProcessed(username) {
    return Boolean(this.state.processedUsernames[username]);
  }

  markProcessed(username, details = {}) {
    this.state.processedUsernames[username] = {
      processedAt: new Date().toISOString(),
      ...details,
    };
  }

  async save() {
    await ensureDir(this.filePath);
    await fs.writeFile(this.filePath, JSON.stringify(this.state, null, 2));
  }
}
