import pg, { Pool, PoolClient } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const connectionString = process.env.DATABASE_URL;
const configuredPoolMax = Number(process.env.DB_POOL_MAX);
const poolOptions = {
  max: Number.isInteger(configuredPoolMax) && configuredPoolMax > 0 ? configuredPoolMax : 10,
  connectionTimeoutMillis: 5000,
};

export const pool = new Pool(
  connectionString
    ? { ...poolOptions, connectionString }
    : {
        ...poolOptions,
        host: process.env.PGHOST || '/tmp',
        port: Number(process.env.PGPORT) || 5433,
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD || undefined,
        database: process.env.PGDATABASE || 'daymark',
      }
);

export async function query<T extends pg.QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
