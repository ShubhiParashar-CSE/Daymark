import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));

export function loadEnv(cwd = process.cwd()): string[] {
  const candidates = [
    path.resolve(cwd, '.env'),
    path.resolve(cwd, '..', '.env'),
    path.resolve(here, '..', '.env'),
    path.resolve(here, '..', '..', '.env'),
  ];
  const loaded: string[] = [];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    dotenv.config({ path: file });
    loaded.push(file);
  }
  return loaded;
}

loadEnv();
