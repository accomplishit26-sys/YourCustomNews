import dotenv from 'dotenv'
import pg from 'pg'

dotenv.config()

const { Pool } = pg

if (!process.env.DATABASE_URL) {
  console.warn('DATABASE_URL is not set. The server will fail until a Postgres database is configured.')
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
})

export async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_preferences (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      local_area TEXT NOT NULL DEFAULT '',
      political_preference TEXT NOT NULL DEFAULT 'balanced',
      political_engagement TEXT NOT NULL DEFAULT 'medium',
      delivery_time TEXT NOT NULL DEFAULT '07:00',
      topics TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
      custom_topics TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS news_editions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      edition_date DATE NOT NULL,
      headline TEXT NOT NULL,
      overview TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, edition_date)
    )
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS news_items (
      id SERIAL PRIMARY KEY,
      edition_id INTEGER NOT NULL REFERENCES news_editions(id) ON DELETE CASCADE,
      topic TEXT NOT NULL,
      article_title TEXT NOT NULL,
      source_name TEXT NOT NULL,
      article_url TEXT NOT NULL,
      published_at TIMESTAMPTZ,
      bullet_summary TEXT NOT NULL,
      why_it_matters TEXT NOT NULL,
      deep_dive TEXT NOT NULL,
      relevance_reason TEXT NOT NULL,
      query_used TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0
    )
  `)

  await pool.query(`
    INSERT INTO user_preferences (user_id)
    SELECT id
    FROM users
    ON CONFLICT (user_id) DO NOTHING
  `)
}
