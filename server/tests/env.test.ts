import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect } from 'vitest';
import { loadEnv } from '../src/env.js';

describe('Environment loading', () => {
  it('loads the repository root .env when running from the server directory', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'daymark-env-'));
    const serverDir = path.join(root, 'server');
    fs.mkdirSync(serverDir);
    const key = `DAYMARK_ENV_TEST_${Date.now()}`;
    fs.writeFileSync(path.join(root, '.env'), `${key}=from-parent\n`);

    try {
      delete process.env[key];
      const loaded = loadEnv(serverDir);
      expect(process.env[key]).toBe('from-parent');
      expect(loaded).toContain(path.join(root, '.env'));
    } finally {
      delete process.env[key];
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
