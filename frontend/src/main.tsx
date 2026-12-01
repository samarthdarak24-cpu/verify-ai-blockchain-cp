import { StrictMode, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { api, getToken, setToken, type Health, type Stats, type User } from './api'
import Landing from './Landing'
import Login from './Login'
import Workspace from './Workspace'

type Route = { name: 'landing' | 'login' | 'workspace'; anchor?: string; view?: string }

const VIEWS = ['overview', 'register', 'verify', 'records', 'mine', 'settings']

function parseHash(): Route {
  const raw = window.location.hash.replace(/^#\/?/, '')
  if (raw.startsWith('login')) return { name: 'login' }
  if (raw.startsWith('app')) {
    const view = raw.split('/')[1]
    return { name: 'workspace', view: VIEWS.includes(view) ? view : undefined }
  }
  if (raw.includes('how-it-works')) return { name: 'landing', anchor: 'how-it-works' }
  if (raw.includes('registry')) return { name: 'landing', anchor: 'registry' }
  return { name: 'landing' }
}

function App() {
  const [route, setRoute] = useState<Route>(parseHash)
  const [user, setUser] = useState<User | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)
  const [health, setHealth] = useState<Health | null>(null)
  const [ready, setReady] = useState(false)

  const navigate = useCallback((path: string) => {
    window.location.hash = path.startsWith('/') ? `#${path}` : `#/${path}`
    setRoute(parseHash())
  }, [])

  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash())
      const next = parseHash()
      if (next.anchor) {
        window.setTimeout(() => document.getElementById(next.anchor!)?.scrollIntoView({ behavior: 'smooth' }), 60)
      } else {
        window.scrollTo({ top: 0 })
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const loadMeta = useCallback(() => {
    api.stats().then(setStats).catch(() => undefined)
    api.health().then(setHealth).catch(() => undefined)
  }, [])

  useEffect(() => { loadMeta() }, [loadMeta])

  useEffect(() => {
    const demo = new URLSearchParams(window.location.search).has('demo')
    if (!getToken()) {
      if (demo) {
        api.login('Ava Chen')
          .then(({ token }) => { setToken(token); return api.me() })
          .then(setUser)
          .catch(() => setUser(null))
          .finally(() => setReady(true))
      } else {
        setReady(true)
      }
      return
    }
    api.me()
      .then(setUser)
      .catch(() => { setToken(null); setUser(null) })
      .finally(() => setReady(true))
  }, [])

  useEffect(() => {
    if (route.name === 'workspace' && !user && ready) navigate('/login')
  }, [route.name, user, ready, navigate])

  const signOut = async () => {
    try { await api.logout() } catch { /* ignore */ }
    setToken(null)
    setUser(null)
    navigate('/')
  }

  if (!ready) return <div className="marketing" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>Loading the registry…</div>

  if (route.name === 'login') {
    return <Login onBack={() => navigate('/')} stats={stats} onSignedIn={() => {
      api.me().then((next) => { setUser(next); navigate('/app') }).catch(() => navigate('/app'))
    }} />
  }

  if (route.name === 'workspace' && user) {
    return <Workspace key={route.view ?? 'overview'} initialView={route.view} user={user} stats={stats} health={health} onSignOut={signOut} onReload={loadMeta} />
  }

  return <Landing onNavigate={navigate} />
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
