import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { pool } from './db.js'

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me'

function createToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' },
  )
}

function formatUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
  }
}

export async function ensureUserPreferences(userId) {
  await pool.query(
    `
      INSERT INTO user_preferences (user_id)
      VALUES ($1)
      ON CONFLICT (user_id) DO NOTHING
    `,
    [userId],
  )
}

export async function signupUser({ name, email, password }) {
  const normalizedEmail = email.trim().toLowerCase()
  const existingUser = await pool.query('SELECT id FROM users WHERE email = $1', [normalizedEmail])

  if (existingUser.rowCount > 0) {
    throw new Error('An account with that email already exists')
  }

  const passwordHash = await bcrypt.hash(password, 10)
  const result = await pool.query(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, name, email`,
    [name.trim(), normalizedEmail, passwordHash],
  )

  const user = formatUser(result.rows[0])
  await ensureUserPreferences(user.id)

  return { token: createToken(user), user }
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase()
  const result = await pool.query(
    'SELECT id, name, email, password_hash FROM users WHERE email = $1',
    [normalizedEmail],
  )

  if (result.rowCount === 0) {
    throw new Error('Invalid email or password')
  }

  const userRow = result.rows[0]
  const isValid = await bcrypt.compare(password, userRow.password_hash)

  if (!isValid) {
    throw new Error('Invalid email or password')
  }

  const user = formatUser(userRow)
  await ensureUserPreferences(user.id)

  return { token: createToken(user), user }
}

export function authenticateRequest(req, res, next) {
  const header = req.headers.authorization

  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  const token = header.replace('Bearer ', '')

  try {
    req.user = jwt.verify(token, JWT_SECRET)
    return next()
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }
}
