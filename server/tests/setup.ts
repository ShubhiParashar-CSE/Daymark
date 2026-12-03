import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { beforeAll } from 'vitest';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function extractDatabaseName(connectionString: string): string {
  const uriMatch = connectionString.match(/^[a-zA-Z0-9+.-]+:\/\/[^/?]*\/([^?#]*)/);
  if (uriMatch) {
    return decodeURIComponent(uriMatch[1]);
  }
  const kvMatch = connectionString.match(/(?:^|\s)dbname=([^\s]+)/i);
  if (kvMatch) {
    return kvMatch[1].replace(/^['"]|['"]$/g, '');
  }
  return '';
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const devDatabaseUrl = process.env.DATABASE_URL?.trim();

if (!testDatabaseUrl) {
  throw new Error(
    'Refusing to run tests: TEST_DATABASE_URL is not set. Create the daymark_test database and set TEST_DATABASE_URL in .env.'
  );
}

if (devDatabaseUrl && testDatabaseUrl === devDatabaseUrl) {
  throw new Error(
    'Refusing to run tests: TEST_DATABASE_URL must not equal DATABASE_URL.'
  );
}

const testDatabaseName = extractDatabaseName(testDatabaseUrl);
if (!testDatabaseName || !testDatabaseName.toLowerCase().includes('test')) {
  throw new Error(
    `Refusing to run tests: TEST_DATABASE_URL database name ("${testDatabaseName || 'unknown'}") must contain "test".`
  );
}

// Switch DATABASE_URL before any application module imports and creates the pg Pool.
process.env.DATABASE_URL = testDatabaseUrl;
process.env.NODE_ENV = 'test';

beforeAll(async () => {
  const [{ runMigrations }, { query }] = await Promise.all([
    import('../src/db/migrate.js'),
    import('../src/db/index.js'),
  ]);
  await runMigrations();
  await query('TRUNCATE TABLE bookings, slots, providers, users RESTART IDENTITY CASCADE');
});
