export type Category = 'AI_GENERATED' | 'AI_ASSISTED' | 'HUMAN_CREATED'

export type User = {
  id: string
  name: string
  address: string
  shortAddress: string
  joinedAt?: string
  balance?: string
}

export type ProvenanceRecord = {
  fileHash: string
  title: string
  category: number
  categoryLabel: string
  status: number
  statusLabel: string
  creator: string
  creatorShort: string
  timestamp: number
  model: string
  modelVersion: string
  promptHash: string
  parentHash: string
  blockNumber?: number
  txHash?: string
}

export type Stats = {
  total: number
  aiGenerated: number
  aiAssisted: number
  humanCreated: number
  active: number
  disputed: number
  revoked: number
  reportCount: number
  models: Array<{ name: string; active: boolean; uses: number }>
  blockNumber: number
  contract: string
}

export type Health = {
  ok: boolean
  chainId: number
  blockNumber: number
  contract: string
  network: string
}

export type Report = {
  id: number
  fileHash: string
  reporter: string
  reporterShort: string
  reason: string
  resolved: boolean
}

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'
const TOKEN_KEY = 'prooftrace.session'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error ?? `Request failed (${response.status})`)
  return payload as T
}

export const api = {
  health: () => request<Health>('/api/health'),
  stats: () => request<Stats>('/api/stats'),
  records: () => request<ProvenanceRecord[]>('/api/records'),
  myRecords: () => request<ProvenanceRecord[]>('/api/records/mine'),
  reports: () => request<Report[]>('/api/reports'),
  record: (hash: string) => request<ProvenanceRecord>(`/api/records/${encodeURIComponent(hash)}`),
  verify: (hash: string) => request<ProvenanceRecord>('/api/verify', { method: 'POST', body: JSON.stringify({ hash }) }),
  register: (data: {
    fileHash: string
    title: string
    category: Category
    model: string
    modelVersion: string
    promptHash: string
  }) => request<{ fileHash: string; txHash: string; blockNumber: number; record: ProvenanceRecord }>('/api/records', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  report: (fileHash: string, reason: string) => request<{ ok: boolean; txHash: string }>('/api/reports', {
    method: 'POST',
    body: JSON.stringify({ fileHash, reason }),
  }),
  login: (name: string) => request<{ token: string; user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ name }),
  }),
  me: () => request<User>('/api/auth/me'),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
}

export async function sha256Bytes(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.length)
  copy.set(bytes)
  const digest = await crypto.subtle.digest('SHA-256', copy)
  return '0x' + Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function sha256Text(text: string): Promise<string> {
  return sha256Bytes(new TextEncoder().encode(text))
}

export function shortHash(value: string): string {
  if (!value) return '—'
  return value.length > 20 ? `${value.slice(0, 10)}…${value.slice(-8)}` : value
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleDateString(undefined, {
    day: '2-digit', month: 'short', year: 'numeric',
  })
}
