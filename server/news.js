import OpenAI from 'openai'
import Parser from 'rss-parser'
import { pool } from './db.js'

const parser = new Parser()
const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null

const DEFAULT_TOPICS = ['technology', 'business', 'science']
const AVAILABLE_TOPICS = [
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

const POLITICS_QUERY_BY_PREFERENCE = {
  balanced: 'US politics latest',
  progressive: 'US politics climate labor healthcare housing',
  conservative: 'US politics border taxes energy defense',
  libertarian: 'US politics regulation civil liberties crypto markets',
  apolitical: 'US civic policy public services economy',
}

function cleanList(items = []) {
  return [...new Set(
    items
      .map((item) => String(item).trim().toLowerCase())
      .filter(Boolean),
  )]
}

function titleCase(value) {
  return value
    .split(' ')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function extractSource(contentSnippet = '') {
  const parts = contentSnippet.split('  ')
  return parts.at(-1)?.trim() || 'Unknown source'
}

function buildGoogleNewsUrl(query) {
  const params = new URLSearchParams({
    q: query,
    hl: 'en-US',
    gl: 'US',
    ceid: 'US:en',
  })

  return `https://news.google.com/rss/search?${params.toString()}`
}

function buildSectionPlan(preferences) {
  const sections = []
  const topics = preferences.topics.length > 0 ? preferences.topics : DEFAULT_TOPICS

  if (preferences.localArea) {
    sections.push({
      id: 'local',
      title: `${preferences.localArea} Local`,
      query: `${preferences.localArea} local news`,
    })
  }

  for (const topic of topics.slice(0, 4)) {
    if (topic === 'politics') {
      continue
    }

    sections.push({
      id: topic,
      title: titleCase(topic),
      query: `${topic} news`,
    })
  }

  if (
    topics.includes('politics') ||
    preferences.politicalEngagement === 'high' ||
    preferences.politicalEngagement === 'medium'
  ) {
    sections.push({
      id: 'politics',
      title: 'Politics',
      query: POLITICS_QUERY_BY_PREFERENCE[preferences.politicalPreference] ?? POLITICS_QUERY_BY_PREFERENCE.balanced,
    })
  }

  for (const customTopic of preferences.customTopics.slice(0, 2)) {
    sections.push({
      id: customTopic.replace(/\s+/g, '-'),
      title: titleCase(customTopic),
      query: `${customTopic} news`,
    })
  }

  return sections.slice(0, 5)
}

function dedupeArticles(items) {
  const seen = new Set()

  return items.filter((item) => {
    const key = `${item.title}`.toLowerCase()

    if (seen.has(key)) {
      return false
    }

    seen.add(key)
    return true
  })
}

async function fetchSectionArticles(section) {
  const feed = await parser.parseURL(buildGoogleNewsUrl(section.query))
  const items = dedupeArticles(feed.items ?? [])
    .slice(0, 4)
    .map((item, index) => ({
      articleKey: `${section.id}-${index + 1}`,
      articleTitle: item.title,
      articleUrl: item.link,
      sourceName: extractSource(item.contentSnippet),
      publishedAt: item.isoDate || item.pubDate || null,
      queryUsed: section.query,
      topic: section.title,
    }))

  return {
    ...section,
    items,
  }
}

function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    const match = text.match(/\{[\s\S]*\}/)
    if (!match) {
      throw new Error('The AI response was not valid JSON')
    }

    return JSON.parse(match[0])
  }
}

function fallbackEdition(preferences, sections) {
  const topicSummary = preferences.topics.length > 0
    ? preferences.topics.map(titleCase).join(', ')
    : DEFAULT_TOPICS.map(titleCase).join(', ')

  return {
    headline: `Your ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} briefing`,
    overview: `A fact-first briefing focused on ${topicSummary}${preferences.localArea ? ` with extra attention to ${preferences.localArea}` : ''}.`,
    sections: sections.map((section) => ({
      id: section.id,
      title: section.title,
      summary: `Latest headlines for ${section.title}.`,
      items: section.items.map((item) => ({
        articleKey: item.articleKey,
        bulletSummary: `${item.articleTitle} is one of the latest stories surfaced for this section.`,
        whyItMatters: `This is included because it matches your interests in ${section.title}.`,
        deepDive: `Headline: ${item.articleTitle}. Source: ${item.sourceName}. Open the article to review the original reporting while we improve the depth of this briefing.`,
        relevanceReason: preferences.localArea
          ? `Relevant to your selected interests and your local area preference for ${preferences.localArea}.`
          : `Relevant to your selected interests in ${section.title}.`,
      })),
    })),
  }
}

async function summarizeEdition(preferences, sections) {
  if (!openai) {
    return fallbackEdition(preferences, sections)
  }

  const prompt = `
You are building a personalized daily news edition.

User preferences:
- Local area: ${preferences.localArea || 'none'}
- Political preference: ${preferences.politicalPreference}
- Political engagement: ${preferences.politicalEngagement}
- Delivery time: ${preferences.deliveryTime}
- Selected topics: ${preferences.topics.join(', ') || DEFAULT_TOPICS.join(', ')}
- Custom topics: ${preferences.customTopics.join(', ') || 'none'}

Rules:
- Be fact-first and neutral. Do not add political spin.
- Use only the article titles, source names, topic labels, and dates provided.
- Tailor why-it-matters and relevance to the user's preferences without changing the facts.
- Keep bulletSummary to 1 sentence.
- Keep whyItMatters to 1 short sentence.
- Keep deepDive to 2 to 4 sentences.
- Return ONLY valid JSON.

JSON shape:
{
  "headline": "string",
  "overview": "string",
  "sections": [
    {
      "id": "string",
      "title": "string",
      "summary": "string",
      "items": [
        {
          "articleKey": "string",
          "bulletSummary": "string",
          "whyItMatters": "string",
          "deepDive": "string",
          "relevanceReason": "string"
        }
      ]
    }
  ]
}

Sections input:
${JSON.stringify(sections, null, 2)}
`

  const response = await openai.responses.create({
    model: 'gpt-5-mini',
    input: prompt,
  })

  return parseJson(response.output_text)
}

function normalizePreferencesRow(row) {
  return {
    localArea: row?.local_area ?? '',
    politicalPreference: row?.political_preference ?? 'balanced',
    politicalEngagement: row?.political_engagement ?? 'medium',
    deliveryTime: row?.delivery_time ?? '07:00',
    topics: cleanList(row?.topics ?? []),
    customTopics: cleanList(row?.custom_topics ?? []),
  }
}

export async function getUserPreferences(userId) {
  const result = await pool.query(
    'SELECT * FROM user_preferences WHERE user_id = $1',
    [userId],
  )

  if (result.rowCount === 0) {
    await pool.query('INSERT INTO user_preferences (user_id) VALUES ($1)', [userId])
    return {
      localArea: '',
      politicalPreference: 'balanced',
      politicalEngagement: 'medium',
      deliveryTime: '07:00',
      topics: DEFAULT_TOPICS,
      customTopics: [],
    }
  }

  const preferences = normalizePreferencesRow(result.rows[0])

  return {
    ...preferences,
    topics: preferences.topics.length > 0 ? preferences.topics : DEFAULT_TOPICS,
  }
}

export async function saveUserPreferences(userId, input = {}) {
  const normalizedInput =
    input && typeof input === 'object' && !Array.isArray(input) ? input : {}

  const rawTopics = Array.isArray(normalizedInput.topics) ? normalizedInput.topics : []
  const rawCustomTopics = Array.isArray(normalizedInput.customTopics)
    ? normalizedInput.customTopics
    : []

  const topics = cleanList(rawTopics).filter((topic) => AVAILABLE_TOPICS.includes(topic))
  const customTopics = cleanList(rawCustomTopics)
  const nextPreferences = {
    localArea: String(normalizedInput.localArea ?? '').trim(),
    politicalPreference: ['balanced', 'progressive', 'conservative', 'libertarian', 'apolitical'].includes(normalizedInput.politicalPreference)
      ? normalizedInput.politicalPreference
      : 'balanced',
    politicalEngagement: ['low', 'medium', 'high'].includes(normalizedInput.politicalEngagement)
      ? normalizedInput.politicalEngagement
      : 'medium',
    deliveryTime: String(normalizedInput.deliveryTime ?? '07:00').slice(0, 5) || '07:00',
    topics: topics.length > 0 ? topics : DEFAULT_TOPICS,
    customTopics,
  }

  await pool.query(
    `
      INSERT INTO user_preferences (
        user_id,
        local_area,
        political_preference,
        political_engagement,
        delivery_time,
        topics,
        custom_topics,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        local_area = EXCLUDED.local_area,
        political_preference = EXCLUDED.political_preference,
        political_engagement = EXCLUDED.political_engagement,
        delivery_time = EXCLUDED.delivery_time,
        topics = EXCLUDED.topics,
        custom_topics = EXCLUDED.custom_topics,
        updated_at = NOW()
    `,
    [
      userId,
      nextPreferences.localArea,
      nextPreferences.politicalPreference,
      nextPreferences.politicalEngagement,
      nextPreferences.deliveryTime,
      nextPreferences.topics,
      nextPreferences.customTopics,
    ],
  )

  return nextPreferences
}

async function loadEditionByDate(userId, editionDate) {
  const result = await pool.query(
    `
      SELECT
        e.id AS edition_id,
        e.edition_date,
        e.headline,
        e.overview,
        e.created_at,
        i.id AS item_id,
        i.topic,
        i.article_title,
        i.source_name,
        i.article_url,
        i.published_at,
        i.bullet_summary,
        i.why_it_matters,
        i.deep_dive,
        i.relevance_reason,
        i.query_used,
        i.position
      FROM news_editions e
      LEFT JOIN news_items i ON i.edition_id = e.id
      WHERE e.user_id = $1 AND e.edition_date = $2
      ORDER BY i.topic, i.position
    `,
    [userId, editionDate],
  )

  if (result.rowCount === 0) {
    return null
  }

  const [firstRow] = result.rows
  const sectionsMap = new Map()

  for (const row of result.rows) {
    if (!row.item_id) {
      continue
    }

    if (!sectionsMap.has(row.topic)) {
      sectionsMap.set(row.topic, {
        title: row.topic,
        items: [],
      })
    }

    sectionsMap.get(row.topic).items.push({
      id: row.item_id,
      title: row.article_title,
      source: row.source_name,
      url: row.article_url,
      publishedAt: row.published_at,
      bulletSummary: row.bullet_summary,
      whyItMatters: row.why_it_matters,
      deepDive: row.deep_dive,
      relevanceReason: row.relevance_reason,
      queryUsed: row.query_used,
    })
  }

  return {
    id: firstRow.edition_id,
    editionDate: firstRow.edition_date,
    createdAt: firstRow.created_at,
    headline: firstRow.headline,
    overview: firstRow.overview,
    sections: Array.from(sectionsMap.values()),
  }
}

export async function getOrCreateEdition(userId, { forceRefresh = false } = {}) {
  const today = new Date().toISOString().slice(0, 10)

  if (!forceRefresh) {
    const existingEdition = await loadEditionByDate(userId, today)

    if (existingEdition) {
      return existingEdition
    }
  }

  const preferences = await getUserPreferences(userId)
  const sectionPlan = buildSectionPlan(preferences)
  const liveSections = (await Promise.all(sectionPlan.map(fetchSectionArticles)))
    .filter((section) => section.items.length > 0)

  if (liveSections.length === 0) {
    throw new Error('No live news items were found for the current preferences')
  }

  const aiEdition = await summarizeEdition(preferences, liveSections)
  const client = await pool.connect()

  try {
    await client.query('BEGIN')
    await client.query(
      'DELETE FROM news_editions WHERE user_id = $1 AND edition_date = $2',
      [userId, today],
    )

    const editionInsert = await client.query(
      `
        INSERT INTO news_editions (user_id, edition_date, headline, overview)
        VALUES ($1, $2, $3, $4)
        RETURNING id, edition_date, created_at, headline, overview
      `,
      [userId, today, aiEdition.headline, aiEdition.overview],
    )

    const edition = editionInsert.rows[0]
    const sectionLookup = new Map(liveSections.map((section) => [section.id, section]))

    for (const section of aiEdition.sections) {
      const liveSection = sectionLookup.get(section.id)

      if (!liveSection) {
        continue
      }

      const itemsByKey = new Map(liveSection.items.map((item) => [item.articleKey, item]))

      for (const [index, item] of section.items.entries()) {
        const original = itemsByKey.get(item.articleKey)

        if (!original) {
          continue
        }

        await client.query(
          `
            INSERT INTO news_items (
              edition_id,
              topic,
              article_title,
              source_name,
              article_url,
              published_at,
              bullet_summary,
              why_it_matters,
              deep_dive,
              relevance_reason,
              query_used,
              position
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
          `,
          [
            edition.id,
            section.title,
            original.articleTitle,
            original.sourceName,
            original.articleUrl,
            original.publishedAt,
            item.bulletSummary,
            item.whyItMatters,
            item.deepDive,
            item.relevanceReason,
            original.queryUsed,
            index,
          ],
        )
      }
    }

    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }

  return loadEditionByDate(userId, today)
}
