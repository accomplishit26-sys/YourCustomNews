import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { fetchMe, getEdition, updatePreferences } from '../lib/api.js'

const TOPIC_OPTIONS = [
  'technology',
  'business',
  'science',
  'health',
  'world',
  'sports',
  'politics',
  'ai',
  'startups',
]

const EMPTY_PREFERENCES = {
  localArea: '',
  politicalPreference: 'balanced',
  politicalEngagement: 'medium',
  deliveryTime: '07:00',
  topics: ['technology', 'business', 'science'],
  customTopics: [],
}

export function HomePage() {
  const navigate = useNavigate()
  const { token, user, setSession, logout } = useAuth()
  const [preferences, setPreferences] = useState(EMPTY_PREFERENCES)
  const [customTopicsInput, setCustomTopicsInput] = useState('')
  const [edition, setEdition] = useState(null)
  const [selectedStory, setSelectedStory] = useState(null)
  const [status, setStatus] = useState({
    loading: true,
    saving: false,
    refreshing: false,
    error: '',
  })

  useEffect(() => {
    let isActive = true

    async function loadDashboard() {
      try {
        const payload = await fetchMe(token)

        if (!isActive) {
          return
        }

        setSession({ token, user: payload.user })
        setPreferences(payload.preferences)
        setCustomTopicsInput(payload.preferences.customTopics.join(', '))

        const editionPayload = await getEdition(token)

        if (!isActive) {
          return
        }

        setEdition(editionPayload.edition)
        const firstStory = editionPayload.edition?.sections?.[0]?.items?.[0] ?? null
        setSelectedStory(firstStory)
        setStatus({ loading: false, saving: false, refreshing: false, error: '' })
      } catch (error) {
        if (!isActive) {
          return
        }

        setStatus({
          loading: false,
          saving: false,
          refreshing: false,
          error: error.message,
        })
      }
    }

    loadDashboard()

    return () => {
      isActive = false
    }
  }, [setSession, token])

  const greetingName = useMemo(() => user?.name || 'there', [user?.name])

  const handleTopicToggle = (topic) => {
    setPreferences((current) => {
      const exists = current.topics.includes(topic)
      const topics = exists
        ? current.topics.filter((value) => value !== topic)
        : [...current.topics, topic]

      return {
        ...current,
        topics,
      }
    })
  }

  const handleChange = (event) => {
    const { name, value } = event.target
    setPreferences((current) => ({
      ...current,
      [name]: value,
    }))
  }

  const saveAndRefresh = async (event) => {
    event.preventDefault()
    setStatus((current) => ({ ...current, saving: true, error: '' }))

    try {
      const customTopics = customTopicsInput
        .split(',')
        .map((topic) => topic.trim())
        .filter(Boolean)

      const payload = await updatePreferences(token, {
        ...preferences,
        customTopics,
      })

      setPreferences(payload.preferences)
      setCustomTopicsInput(payload.preferences.customTopics.join(', '))
      setStatus((current) => ({ ...current, saving: false, refreshing: true }))

      const editionPayload = await getEdition(token, { refresh: true })
      setEdition(editionPayload.edition)
      setSelectedStory(editionPayload.edition?.sections?.[0]?.items?.[0] ?? null)
      setStatus({
        loading: false,
        saving: false,
        refreshing: false,
        error: '',
      })
    } catch (error) {
      setStatus({
        loading: false,
        saving: false,
        refreshing: false,
        error: error.message,
      })
    }
  }

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  if (status.loading) {
    return (
      <main className="dashboard-shell">
        <section className="dashboard-loading">
          <p className="eyebrow">Building your briefing</p>
          <h1>Gathering live news and tailoring it to your interests.</h1>
        </section>
      </main>
    )
  }

  return (
    <main className="dashboard-shell">
      <aside className="control-panel">
        <div className="control-panel__top">
          <p className="eyebrow">Preferences</p>
          <h2>Shape your daily edition</h2>
          <p className="supporting-copy">
            Save the areas, topics, and political lens you care about, then regenerate
            the front page with live news.
          </p>
        </div>

        <form className="preferences-form" onSubmit={saveAndRefresh}>
          <label className="field">
            <span>Local area</span>
            <input
              name="localArea"
              onChange={handleChange}
              placeholder="Denver, CO"
              type="text"
              value={preferences.localArea}
            />
          </label>

          <label className="field">
            <span>Political preference</span>
            <select name="politicalPreference" onChange={handleChange} value={preferences.politicalPreference}>
              <option value="balanced">Balanced</option>
              <option value="progressive">Progressive</option>
              <option value="conservative">Conservative</option>
              <option value="libertarian">Libertarian</option>
              <option value="apolitical">Apolitical</option>
            </select>
          </label>

          <label className="field">
            <span>How much politics to include</span>
            <select name="politicalEngagement" onChange={handleChange} value={preferences.politicalEngagement}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>

          <label className="field">
            <span>Delivery time</span>
            <input
              name="deliveryTime"
              onChange={handleChange}
              type="time"
              value={preferences.deliveryTime}
            />
          </label>

          <div className="field">
            <span>Core topics</span>
            <div className="chip-grid">
              {TOPIC_OPTIONS.map((topic) => (
                <button
                  className={preferences.topics.includes(topic) ? 'chip chip--active' : 'chip'}
                  key={topic}
                  onClick={() => handleTopicToggle(topic)}
                  type="button"
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>

          <label className="field">
            <span>Custom interests</span>
            <input
              onChange={(event) => setCustomTopicsInput(event.target.value)}
              placeholder="3D printing, Formula 1, climate startups"
              type="text"
              value={customTopicsInput}
            />
          </label>

          {status.error ? <p className="form-error">{status.error}</p> : null}

          <button className="primary-button" disabled={status.saving || status.refreshing} type="submit">
            {status.saving || status.refreshing ? 'Refreshing your edition...' : 'Save preferences and refresh'}
          </button>
        </form>
      </aside>

      <section className="edition-panel">
        <header className="edition-hero">
          <div>
            <p className="eyebrow">Today&apos;s Front Page</p>
            <h1>Good morning, {greetingName}.</h1>
            <p className="supporting-copy">
              {edition?.overview}
            </p>
          </div>

          <div className="hero-actions">
            <div className="hero-pill">
              <span>Headline</span>
              <strong>{edition?.headline}</strong>
            </div>
            <button className="secondary-button" onClick={handleLogout} type="button">
              Log out
            </button>
          </div>
        </header>

        <section className="section-list">
          {edition?.sections?.map((section) => (
            <article className="section-card" key={section.title}>
              <div className="section-card__header">
                <div>
                  <p className="eyebrow">{section.title}</p>
                  <h2>{section.items.length} live stories</h2>
                </div>
              </div>

              <div className="story-grid">
                {section.items.map((story) => {
                  const isActive = selectedStory?.url === story.url

                  return (
                    <button
                      className={isActive ? 'story-card story-card--active' : 'story-card'}
                      key={story.url}
                      onClick={() => setSelectedStory(story)}
                      type="button"
                    >
                      <div className="story-card__meta">
                        <span>{story.source}</span>
                        <span>{story.queryUsed}</span>
                      </div>
                      <h3>{story.title}</h3>
                      <p>{story.bulletSummary}</p>
                    </button>
                  )
                })}
              </div>
            </article>
          ))}
        </section>

        {selectedStory ? (
          <section className="detail-card">
            <div className="detail-card__header">
              <div>
                <p className="eyebrow">Deep Dive</p>
                <h2>{selectedStory.title}</h2>
              </div>
              <a className="secondary-button secondary-button--link" href={selectedStory.url} rel="noreferrer" target="_blank">
                Read source
              </a>
            </div>

            <div className="detail-grid">
              <div>
                <span className="detail-label">Summary</span>
                <p>{selectedStory.bulletSummary}</p>
              </div>
              <div>
                <span className="detail-label">Why it matters</span>
                <p>{selectedStory.whyItMatters}</p>
              </div>
              <div className="detail-grid__wide">
                <span className="detail-label">AI deep dive</span>
                <p>{selectedStory.deepDive}</p>
              </div>
              <div className="detail-grid__wide">
                <span className="detail-label">Why it is in your edition</span>
                <p>{selectedStory.relevanceReason}</p>
              </div>
            </div>
          </section>
        ) : null}
      </section>
    </main>
  )
}
