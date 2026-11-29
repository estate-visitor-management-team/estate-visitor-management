
import { Pool } from 'pg';
import { config } from './config';

export const pool = new Pool({
  connectionString: config.DATABASE_URL,

  ssl:
    config.NODE_ENV === 'production'
      ? { rejectUnauthorized: true }
      : undefined,

  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('connect', () => {
  console.log('PostgreSQL connection established');
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});
