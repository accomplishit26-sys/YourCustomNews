import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import { authenticateRequest, loginUser, signupUser } from './auth.js'
import { initializeDatabase } from './db.js'
import { getOrCreateEdition, getUserPreferences, saveUserPreferences } from './news.js'

dotenv.config()

const app = express()
const port = process.env.PORT || 4000
const clientOrigin = process.env.CLIENT_URL || 'http://localhost:5173'

app.use(
  cors({
    origin: clientOrigin,
  }),
)
app.use(express.json())

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.post('/api/auth/signup', async (req, res) => {
  const { name, email, password } = req.body

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required' })
  }

  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long' })
  }

  try {
    const session = await signupUser({ name, email, password })
    return res.status(201).json(session)
  } catch (error) {
    return res.status(400).json({ error: error.message })
  }
})

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' })
  }

  try {
    const session = await loginUser({ email, password })
    return res.json(session)
  } catch (error) {
    return res.status(401).json({ error: error.message })
  }
})

app.get('/api/auth/me', authenticateRequest, async (req, res) => {
  try {
    const preferences = await getUserPreferences(req.user.sub)

    return res.json({
      user: {
        id: req.user.sub,
        email: req.user.email,
        name: req.user.name,
      },
      preferences,
    })
  } catch (error) {
    return res.status(500).json({ error: error.message })
  }
})

app.get('/api/preferences', authenticateRequest, async (req, res) => {
  try {
    const preferences = await getUserPreferences(req.user.sub)
    return res.json({ preferences })
  } catch (error) {
    return res.status(500).json({ error: error.message })
  }
})

app.put('/api/preferences', authenticateRequest, async (req, res) => {
  try {
    const preferences = await saveUserPreferences(req.user.sub, req.body)
    return res.json({ preferences })
  } catch (error) {
    return res.status(400).json({ error: error.message })
  }
})

app.get('/api/edition', authenticateRequest, async (req, res) => {
  try {
    const edition = await getOrCreateEdition(req.user.sub, {
      forceRefresh: req.query.refresh === 'true',
    })

    return res.json({ edition })
  } catch (error) {
    return res.status(500).json({ error: error.message })
  }
})

initializeDatabase()
  .then(() => {
    app.listen(port, () => {
      console.log(`Server listening on http://localhost:${port}`)
    })
  })
  .catch((error) => {
    console.error('Failed to initialize database', error)
    process.exit(1)
  })
