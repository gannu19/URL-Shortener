import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const connectionString = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/url_shortener';

export const pool = new Pool({
  connectionString,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

export async function initDb() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS short_urls (
        id BIGSERIAL PRIMARY KEY,
        code VARCHAR(32) UNIQUE NOT NULL,
        original_url TEXT NOT NULL,
        custom_alias BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NULL,
        click_count BIGINT NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS link_clicks (
        id BIGSERIAL PRIMARY KEY,
        short_url_id BIGINT NOT NULL REFERENCES short_urls(id) ON DELETE CASCADE,
        clicked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        ip_address VARCHAR(64),
        user_agent TEXT,
        referer TEXT,
        browser VARCHAR(64),
        os VARCHAR(64),
        device VARCHAR(64)
      );

      CREATE INDEX IF NOT EXISTS idx_short_urls_code ON short_urls(code);
      CREATE INDEX IF NOT EXISTS idx_short_urls_original ON short_urls(original_url);
      CREATE INDEX IF NOT EXISTS idx_link_clicks_short_url_id ON link_clicks(short_url_id);
      CREATE INDEX IF NOT EXISTS idx_link_clicks_clicked_at ON link_clicks(clicked_at);
    `);
    console.log('Database schema & indexes initialized successfully.');
  } catch (err) {
    console.error('Failed to initialize database schema:', err);
    throw err;
  } finally {
    client.release();
  }
}
