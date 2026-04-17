const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
    ...options,
  })

  const payload = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(payload.error ?? 'Something went wrong')
  }

  return payload
}

function authHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
  }
}

export function signup(credentials) {
  return request('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })
}

export function login(credentials) {
  return request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })
}

export function fetchMe(token) {
  return request('/api/auth/me', {
    headers: authHeaders(token),
  })
}

export function getPreferences(token) {
  return request('/api/preferences', {
    headers: authHeaders(token),
  })
}

export function updatePreferences(token, preferences) {
  return request('/api/preferences', {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(preferences),
  })
}

export function getEdition(token, { refresh = false } = {}) {
  const search = refresh ? '?refresh=true' : ''

  return request(`/api/edition${search}`, {
    headers: authHeaders(token),
  })
}
