import { useState } from 'react'
import { api, type Stats } from './api'

export default function Login({ onSignedIn, onBack, stats }: {
  onSignedIn: () => void
  onBack: () => void
  stats: Stats | null
}) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (name.trim().length < 2) {
      setError('Enter a name of at least two characters.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const { token } = await api.login(name.trim())
      localStorage.setItem('prooftrace.session', token)
      onSignedIn()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="marketing login-page">
      <div className="login-left">
        <a className="wordmark" href="#/" onClick={(e) => { e.preventDefault(); onBack() }}>
          <span className="mark" aria-hidden="true">P</span> ProofTrace
        </a>
        <div className="login-statement">
          <h1>Every file has an origin.</h1>
          <p>Sign in to seal that origin on-chain. Your name creates a signing wallet on the local verification chain, funded and ready to use.</p>
        </div>
        <div className="foot">{stats?.total ?? '—'} records sealed · {stats?.blockNumber ?? '—'} blocks · chain 31337</div>
      </div>

      <div className="login-right">
        <form className="login-form" onSubmit={submit}>
          <h2>Sign in to ProofTrace</h2>
          <p className="sub">No password, no account to verify. A name is enough to create your local wallet.</p>

          <div className="field">
            <label htmlFor="name">Your name</label>
            <input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ava Chen"
              autoComplete="name"
              autoFocus
            />
            <p className="hint">Used as your creator identity on registered records. The same name always returns the same wallet.</p>
          </div>

          {error && <div className="login-error" role="alert">{error}</div>}

          <button type="submit" className="btn btn-accent" disabled={busy}>
            {busy ? 'Preparing your wallet…' : 'Continue'}
          </button>
          <a className="login-back" href="#/" onClick={(e) => { e.preventDefault(); onBack() }}>← Back to the registry</a>
        </form>
      </div>
    </div>
  )
}
