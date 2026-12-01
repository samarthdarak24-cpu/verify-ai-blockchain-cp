import { useCallback, useEffect, useState } from 'react'
import { api, getToken, setToken, type Health, type Stats, type User } from './api'
import Landing from './Landing'
import Login from './Login'
import Workspace from './Workspace'
import PublicApp from './PublicApp'
import { PUBLIC_MODE } from './config'

type Route = { name: 'landing' | 'login' | 'workspace'; anchor?: string; view?: string }

const VIEWS = ['overview', 'register', 'verify', 'records', 'mine', 'settings', 'web3']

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

/** A session that needs no async work (no token, no ?demo) can render immediately. */
function initialReady(): boolean {
  if (PUBLIC_MODE) return true
  if (getToken()) return false
  return !new URLSearchParams(window.location.search).has('demo')
}

export default function App() {
  const [route, setRoute] = useState<Route>(parseHash)
  const [user, setUser] = useState<User | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)
  const [health, setHealth] = useState<Health | null>(null)
  const [ready, setReady] = useState(initialReady)

  const navigate = useCallback((path: string) => {
    window.location.hash = path.startsWith('/') ? `#${path}` : `#/${path}`
    setRoute(parseHash())
  }, [])

  useEffect(() => {
    const onHash = () => {
      const next = parseHash()
      setRoute(next)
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
    if (PUBLIC_MODE) return // no API in the public build
    api.stats().then(setStats).catch(() => undefined)
    api.health().then(setHealth).catch(() => undefined)
  }, [])

  useEffect(() => { loadMeta() }, [loadMeta])

  // Session bootstrap. Every setState here happens after an await (or in a
  // promise callback), never synchronously during the effect body.
  useEffect(() => {
    if (ready) return
    if (!getToken()) {
      api.login('Ava Chen')
        .then(({ token }) => { setToken(token); return api.me() })
        .then(setUser)
        .catch(() => setUser(null))
        .finally(() => setReady(true))
      return
    }
    api.me()
      .then(setUser)
      .catch(() => { setToken(null); setUser(null) })
      .finally(() => setReady(true))
  }, [ready])

  const signOut = async () => {
    try { await api.logout() } catch { /* ignore */ }
    setToken(null)
    setUser(null)
    navigate('/')
  }

  if (!ready) return <div className="marketing" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>Loading the registry…</div>

  // The public build has no API: sign-in is replaced by the on-chain verifier.
  if (PUBLIC_MODE && (route.name === 'login' || route.name === 'workspace')) {
    return <PublicApp onBack={() => navigate('/')} />
  }

  // Derived during render instead of redirecting from an effect.
  const needsAuth = route.name === 'workspace' && !user

  if (route.name === 'login' || needsAuth) {
    return <Login onBack={() => navigate('/')} stats={stats} onSignedIn={() => {
      api.me().then((next) => { setUser(next); navigate('/app') }).catch(() => navigate('/app'))
    }} />
  }

  if (route.name === 'workspace' && user) {
    return <Workspace key={route.view ?? 'overview'} initialView={route.view} user={user} stats={stats} health={health} onSignOut={signOut} onReload={loadMeta} />
  }

  return <Landing onNavigate={navigate} />
}
