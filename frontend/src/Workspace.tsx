import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react'
import {
  api, formatDate, sha256Bytes, sha256Text, shortHash,
  type Category, type Health, type ProvenanceRecord, type Report, type Stats, type User,
} from './api'
import Web3Panel from './Web3Panel'

type View = 'overview' | 'register' | 'verify' | 'records' | 'mine' | 'settings' | 'web3'

const NAV: Array<{ id: View; label: string; icon: string }> = [
  { id: 'overview', label: 'Overview', icon: 'grid' },
  { id: 'register', label: 'Register content', icon: 'plus' },
  { id: 'verify', label: 'Verify content', icon: 'check' },
  { id: 'records', label: 'Provenance records', icon: 'list' },
  { id: 'mine', label: 'My registrations', icon: 'user' },
  { id: 'settings', label: 'Settings', icon: 'gear' },
  { id: 'web3', label: 'Web3 wallet', icon: 'wallet' },
]

function Icon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    check: <><path d="m4 12 5 5L20 6" /><circle cx="12" cy="12" r="9" /></>,
    list: <><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" /></>,
    gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9l2.1 2.1m10 10 2.1 2.1m0-14.2-2.1 2.1m-10 10-2.1 2.1" /></>,
    wallet: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M16 15h2" /></>,
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      {paths[name] ?? paths.grid}
    </svg>
  )
}

function StatusPill({ status }: { status: number }) {
  const cls = status === 0 ? 'ok' : status === 1 ? 'warn' : 'bad'
  const label = ['Active', 'Disputed', 'Revoked'][status] ?? 'Unknown'
  return <span className={`pill ${cls}`}>{label}</span>
}

function CategoryPill({ category }: { category: number }) {
  return <span className="pill">{['AI Generated', 'AI Assisted', 'Human Created'][category] ?? 'Unknown'}</span>
}

function Overview({ stats, records, onRegister }: {
  stats: Stats | null
  records: ProvenanceRecord[]
  onRegister: () => void
}) {
  const maxUses = Math.max(1, ...(stats?.models.map((m) => m.uses) ?? [1]))

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Registry overview</h1>
          <p className="finding">
            {stats
              ? `${stats.total} provenance records sealed. ${stats.aiGenerated} AI generated, ${stats.aiAssisted} AI assisted, ${stats.humanCreated} human created.`
              : 'Reading the registry…'}
          </p>
        </div>
        <button type="button" className="app-btn" onClick={onRegister}>Register content</button>
      </div>

      <div className="grid overview-grid">
        <section className="card" aria-labelledby="ledger-title">
          <div className="card-head"><h2 id="ledger-title">Registry</h2><span className="caption">All time</span></div>
          <div className="ledger-total"><span>Records sealed</span><strong className="num">{stats?.total ?? '—'}</strong></div>
          <div className="tree">
            <div className="tree-group">
              <h3>By provenance</h3>
              {[
                ['AI generated', stats?.aiGenerated ?? 0],
                ['AI assisted', stats?.aiAssisted ?? 0],
                ['Human created', stats?.humanCreated ?? 0],
              ].map(([label, value], i) => (
                <div key={label}>
                  <div className={`tree-row ${i === 0 ? 'lead' : ''}`}><span>{label}</span><span className="num">{value}</span></div>
                  <div className="tree-bar"><i style={{ width: `${stats?.total ? (Number(value) / stats.total) * 100 : 0}%`, background: i === 0 ? 'var(--chart)' : undefined }} /></div>
                </div>
              ))}
            </div>
            <div className="tree-group">
              <h3>By status</h3>
              {[
                ['Active', stats?.active ?? 0],
                ['Disputed', stats?.disputed ?? 0],
                ['Revoked', stats?.revoked ?? 0],
              ].map(([label, value]) => (
                <div className="tree-row" key={label}><span>{label}</span><span className="num">{value}</span></div>
              ))}
            </div>
            <div className="tree-group">
              <h3>Provenance mix</h3>
              <div className="stack" aria-hidden="true">
                <i className="s0" style={{ width: `${stats?.total ? (stats.aiGenerated / stats.total) * 100 : 0}%` }} />
                <i className="s1" style={{ width: `${stats?.total ? (stats.aiAssisted / stats.total) * 100 : 0}%` }} />
                <i className="s2" style={{ width: `${stats?.total ? (stats.humanCreated / stats.total) * 100 : 0}%` }} />
              </div>
              <div className="stack-legend">
                <span><i /> AI generated</span>
                <span className="l1"><i /> AI assisted</span>
                <span className="l2"><i /> Human created</span>
              </div>
            </div>
          </div>
        </section>

        <>
          <section className="card" aria-labelledby="recent-title">
            <div className="card-head"><h2 id="recent-title">Recent registrations</h2><span className="caption">All {records.length} records</span></div>
            {records.length ? (
              <div className="rows">
                {records.map((record) => (
                  <div className="row" key={record.fileHash}>
                    <div>
                      <div className="r-title">{record.title}</div>
                      <div className="r-sub">{record.categoryLabel} · {record.model || 'No model'} · {record.creatorShort}</div>
                    </div>
                    <CategoryPill category={record.category} />
                    <StatusPill status={record.status} />
                    <div className="r-num r-date">{formatDate(record.timestamp)}</div>
                  </div>
                ))}
              </div>
            ) : <div className="empty"><strong>No records yet</strong>Register content to see it here.</div>}
          </section>

          <section className="card" aria-labelledby="models-title">
            <div className="card-head"><h2 id="models-title">Model usage</h2><span className="caption">Registrations by model</span></div>
            <div className="bar-list">
              {(stats?.models ?? []).filter((m) => m.uses > 0).map((model) => (
                <div className="bar-item" key={model.name}>
                  <span>{model.name}</span>
                  <span className="track"><i style={{ width: `${(model.uses / maxUses) * 100}%` }} /></span>
                  <span className="value num">{model.uses}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="card" aria-labelledby="chain-title">
            <div className="card-head"><h2 id="chain-title">Chain details</h2><span className="caption">Live</span></div>
            <dl className="kv">
              <div><dt>Contract</dt><dd>{stats ? shortHash(stats.contract) : '—'}</dd></div>
              <div><dt>Block</dt><dd>{stats?.blockNumber ?? '—'}</dd></div>
              <div><dt>Reports filed</dt><dd>{stats?.reportCount ?? '—'}</dd></div>
              <div><dt>Models active</dt><dd>{stats?.models.filter((m) => m.active).length ?? '—'}</dd></div>
            </dl>
          </section>
        </>
      </div>
    </>
  )
}

function Register({ onDone }: { onDone: (message: string, kind: 'ok' | 'err') => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [fileHash, setFileHash] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<Category>('AI_GENERATED')
  const [model, setModel] = useState('Midjourney')
  const [modelVersion, setModelVersion] = useState('v6.1')
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0] ?? null
    setFile(next)
    setFileHash(next ? await sha256Bytes(new Uint8Array(await next.arrayBuffer())) : '')
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!fileHash) { onDone('Choose a file before sealing a record.', 'err'); return }
    setBusy(true)
    try {
      const promptHash = prompt.trim() ? await sha256Text(prompt.trim()) : ''
      const result = await api.register({
        fileHash, title: title.trim(), category,
        model: category === 'HUMAN_CREATED' ? '' : model,
        modelVersion: category === 'HUMAN_CREATED' ? '' : modelVersion,
        promptHash,
      })
      onDone(`Sealed in block ${result.blockNumber}. Transaction ${shortHash(result.txHash)}.`, 'ok')
      setFile(null); setFileHash(''); setTitle(''); setDescription(''); setPrompt('')
    } catch (error) {
      onDone(error instanceof Error ? error.message : 'Registration failed.', 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="title-row">
        <div><h1>Register content</h1><p className="finding">Fingerprint a file locally, declare its provenance, and write the record to the chain.</p></div>
      </div>
      <form className="form-grid" onSubmit={submit}>
        <section className="card" aria-labelledby="upload-title">
          <h2 id="upload-title">Content fingerprint</h2>
          <label className="dropzone" style={{ marginTop: 18 }}>
            <input type="file" onChange={pick} accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.mp4" aria-label="Choose a file to register" />
            <strong>{file ? file.name : 'Choose a file'}</strong>
            <span>{file ? `${(file.size / 1024).toFixed(1)} KB · hashed locally` : 'PNG, JPG, WEBP, PDF, TXT, MP4'}</span>
          </label>
          <div className="summary">
            <h3>Registration summary</h3>
            <dl>
              <div><dt>File</dt><dd>{file?.name ?? 'None selected'}</dd></div>
              <div><dt>SHA-256</dt><dd>{fileHash ? shortHash(fileHash) : 'Not generated'}</dd></div>
              <div><dt>Category</dt><dd>{category.replace('_', ' ')}</dd></div>
              <div><dt>Model</dt><dd>{category === 'HUMAN_CREATED' ? 'N/A' : model}</dd></div>
            </dl>
          </div>
          <div className="onchain-fields">
            <h3>Written on-chain</h3>
            <ul>
              <li><strong>SHA-256 digest</strong> of the exact file bytes</li>
              <li><strong>Provenance category</strong> you declare</li>
              <li><strong>Model and version</strong> for AI records</li>
              <li><strong>Prompt hash</strong>, never the prompt text</li>
            </ul>
          </div>
        </section>

        <section className="card" aria-labelledby="declare-title">
          <h2 id="declare-title">Provenance declaration</h2>
          <div style={{ marginTop: 18 }}>
            <div className="app-field"><label htmlFor="reg-title">Title</label><input id="reg-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="A short title for this content" maxLength={80} required /></div>
            <div className="app-field"><label htmlFor="reg-desc">Description</label><textarea id="reg-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional context, kept off-chain" /></div>
            <div className="grid two">
              <div className="app-field"><label htmlFor="reg-cat">Category</label>
                <select id="reg-cat" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                  <option value="AI_GENERATED">AI generated</option>
                  <option value="AI_ASSISTED">AI assisted</option>
                  <option value="HUMAN_CREATED">Human created</option>
                </select>
              </div>
              <div className="app-field"><label htmlFor="reg-model">Model</label>
                <select id="reg-model" value={model} onChange={(e) => setModel(e.target.value)} disabled={category === 'HUMAN_CREATED'}>
                  {['GPT', 'Gemini', 'Claude', 'Stable Diffusion', 'Midjourney', 'Other'].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
            </div>
            <div className="app-field"><label htmlFor="reg-version">Model version</label><input id="reg-version" value={modelVersion} onChange={(e) => setModelVersion(e.target.value)} placeholder="e.g. v6.1" disabled={category === 'HUMAN_CREATED'} /></div>
            <div className="app-field"><label htmlFor="reg-prompt">Prompt or source note</label><textarea id="reg-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Hashed before submission" /><p className="hint">Only the hash of this text is stored.</p></div>
            <button type="submit" className="app-btn" disabled={busy}>{busy ? 'Sealing on chain…' : 'Seal on chain'}</button>
          </div>
        </section>
      </form>
    </>
  )
}

function Verify({ onDone }: { onDone: (message: string, kind: 'ok' | 'err') => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [hash, setHash] = useState('')
  const [record, setRecord] = useState<ProvenanceRecord | null>(null)
  const [busy, setBusy] = useState(false)

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0] ?? null
    setFile(next); setRecord(null)
    setHash(next ? await sha256Bytes(new Uint8Array(await next.arrayBuffer())) : '')
  }

  const check = async () => {
    if (!hash) { onDone('Choose a file or enter a hash.', 'err'); return }
    setBusy(true)
    try {
      const result = await api.verify(hash)
      setRecord(result)
      onDone('Provenance record found on-chain.', 'ok')
    } catch (error) {
      setRecord(null)
      onDone(error instanceof Error ? error.message : 'No record found.', 'err')
    } finally { setBusy(false) }
  }

  return (
    <>
      <div className="title-row"><div><h1>Verify content</h1><p className="finding">Reproduce a fingerprint from a file or paste a known hash, then read the record back from the chain.</p></div></div>
      <div className="form-grid">
        <section className="card" aria-labelledby="verify-input-title">
          <h2 id="verify-input-title">Fingerprint</h2>
          <label className="dropzone" style={{ marginTop: 18 }}>
            <input type="file" onChange={pick} aria-label="Choose a file to verify" />
            <strong>{file ? file.name : 'Choose a file'}</strong>
            <span>Hashed in your browser, nothing uploaded</span>
          </label>
          <div className="app-field" style={{ marginTop: 18 }}><label htmlFor="verify-hash">Or paste a hash</label>
            <input id="verify-hash" value={hash} onChange={(e) => { setHash(e.target.value.trim()); setFile(null) }} placeholder="0x… 64 hex characters" />
          </div>
          <button type="button" className="app-btn" onClick={check} disabled={busy}>{busy ? 'Reading chain…' : 'Check registry'}</button>
        </section>

        <section className="card" aria-labelledby="verify-result-title">
          <div className="card-head"><h2 id="verify-result-title">Verification result</h2><span className="caption">On-chain record</span></div>
          {record ? (
            <div className="detail-hero" style={{ display: 'block' }}>
              <div className="detail-hero">
                <div><h2>{record.title}</h2><p>{record.categoryLabel} · {record.model || 'No model'} {record.modelVersion}</p></div>
                <StatusPill status={record.status} />
              </div>
              <dl className="kv" style={{ marginTop: 20 }}>
                <div><dt>Creator</dt><dd>{record.creator}</dd></div>
                <div><dt>Registered</dt><dd>{formatDate(record.timestamp)}</dd></div>
                <div><dt>Block</dt><dd>{record.blockNumber ?? '—'}</dd></div>
                <div><dt>File hash</dt><dd>{record.fileHash}</dd></div>
                <div><dt>Prompt hash</dt><dd>{record.promptHash === '0x' + '0'.repeat(64) ? '—' : shortHash(record.promptHash)}</dd></div>
                <div><dt>Transaction</dt><dd>{record.txHash ? shortHash(record.txHash) : '—'}</dd></div>
              </dl>
            </div>
          ) : (
            <div className="empty"><strong>No record displayed</strong>Choose a file or enter a hash, then check the registry.</div>
          )}
        </section>
      </div>
    </>
  )
}

function RecordsTable({ records }: { records: ProvenanceRecord[] }) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return records
    return records.filter((r) =>
      [r.title, r.categoryLabel, r.model, r.creator, r.fileHash, r.statusLabel]
        .some((field) => field.toLowerCase().includes(q)),
    )
  }, [records, query])

  return (
    <>
      <div className="searchbar">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by title, creator, model or hash" aria-label="Search records" />
        <span className="caption num">{filtered.length} of {records.length}</span>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Content</th><th>Provenance</th><th>Creator</th><th>Status</th><th className="right">Registered</th><th>Hash</th></tr></thead>
          <tbody>
            {filtered.map((record) => (
              <tr key={record.fileHash}>
                <td><strong style={{ fontWeight: 500 }}>{record.title}</strong><div className="r-sub">{record.model || 'No model'} {record.modelVersion}</div></td>
                <td>{record.categoryLabel}</td>
                <td>{record.creatorShort}</td>
                <td><StatusPill status={record.status} /></td>
                <td className="right">{formatDate(record.timestamp)}</td>
                <td className="hash">{shortHash(record.fileHash)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && <div className="empty"><strong>No matching records</strong>Try a different search term.</div>}
      </div>
    </>
  )
}

function Settings({ user, health, reports, onSignOut }: {
  user: User | null
  health: Health | null
  reports: Report[]
  onSignOut: () => void
}) {
  return (
    <>
      <div className="title-row"><div><h1>Settings</h1><p className="finding">Your session, the connected chain, and the reports filed against records.</p></div></div>
      <div className="grid two">
        <section className="card" aria-labelledby="session-title">
          <h2 id="session-title">Session</h2>
          <dl className="kv" style={{ marginTop: 18 }}>
            <div><dt>Name</dt><dd>{user?.name ?? '—'}</dd></div>
            <div><dt>Wallet</dt><dd>{user?.address ?? '—'}</dd></div>
            <div><dt>Balance</dt><dd>{user?.balance ? `${Number(user.balance).toFixed(4)} ETH` : '—'}</dd></div>
            <div><dt>Signed in</dt><dd>{user?.joinedAt ? formatDate(Math.floor(new Date(user.joinedAt).getTime() / 1000)) : '—'}</dd></div>
          </dl>
          <button type="button" className="app-btn secondary" onClick={onSignOut} style={{ marginTop: 20 }}>Sign out</button>
        </section>

        <section className="card" aria-labelledby="network-title">
          <h2 id="network-title">Connected chain</h2>
          <dl className="kv" style={{ marginTop: 18 }}>
            <div><dt>Network</dt><dd>{health?.network ?? '—'}</dd></div>
            <div><dt>Chain ID</dt><dd>{health?.chainId ?? '—'}</dd></div>
            <div><dt>Contract</dt><dd>{health?.contract ?? '—'}</dd></div>
            <div><dt>Latest block</dt><dd>{health?.blockNumber ?? '—'}</dd></div>
          </dl>
        </section>

        <section className="card" aria-labelledby="reports-title" style={{ gridColumn: '1 / -1' }}>
          <div className="card-head"><h2 id="reports-title">Filed reports</h2><span className="caption num">{reports.length}</span></div>
          {reports.length ? (
            <div className="rows">
              {reports.slice(0, 6).map((report) => (
                <div className="row" key={report.id} style={{ gridTemplateColumns: 'minmax(0,1fr) 120px 90px' }}>
                  <div><div className="r-title">{report.reason}</div><div className="r-sub">{shortHash(report.fileHash)}</div></div>
                  <span>{report.reporterShort}</span>
                  <span className="pill">{report.resolved ? 'Resolved' : 'Open'}</span>
                </div>
              ))}
            </div>
          ) : <div className="empty"><strong>No reports filed</strong>Disputes against records will appear here.</div>}
        </section>
      </div>
    </>
  )
}

export default function Workspace({ initialView, user, stats, health, onSignOut, onReload }: {
  initialView?: string
  user: User | null
  stats: Stats | null
  health: Health | null
  onSignOut: () => void
  onReload: () => void
}) {
  const [view, setView] = useState<View>((initialView as View) ?? 'overview')
  const [records, setRecords] = useState<ProvenanceRecord[]>([])
  const [mine, setMine] = useState<ProvenanceRecord[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [alert, setAlert] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  const fetchAll = useCallback(
    () => Promise.all([api.records(), api.myRecords(), api.reports()]),
    [],
  )

  const load = useCallback(async () => {
    try {
      const [all, own, filed] = await fetchAll()
      setRecords(all); setMine(own); setReports(filed)
    } catch (error) {
      setAlert({ text: error instanceof Error ? error.message : 'Could not load registry data.', kind: 'err' })
    }
  }, [fetchAll])

  // Initial fetch. State is applied inside the promise callbacks, never
  // synchronously during the effect body.
  useEffect(() => {
    let active = true
    fetchAll()
      .then(([all, own, filed]) => {
        if (!active) return
        setRecords(all); setMine(own); setReports(filed)
      })
      .catch((error: unknown) => {
        if (!active) return
        setAlert({ text: error instanceof Error ? error.message : 'Could not load registry data.', kind: 'err' })
      })
    return () => { active = false }
  }, [fetchAll])

  const notify = (text: string, kind: 'ok' | 'err') => {
    setAlert({ text, kind })
    void load(); onReload()
  }

  const navigate = (next: View) => { setView(next); setMenuOpen(false); setAlert(null) }

  const nav = (extra = '') => (
    <>
      <div className="sidebar-head"><span className="mark" aria-hidden="true">P</span><span className="name">ProofTrace</span></div>
      <div className="scope"><span className="dot" /> Local verification chain</div>
      <p className="nav-group-label">Workspace</p>
      <nav className="nav-list" aria-label="Workspace navigation">
        {NAV.map((item) => (
          <button key={item.id} type="button" className={`nav-item ${view === item.id ? 'active' : ''}`} onClick={() => navigate(item.id)}>
            <Icon name={item.icon} />{item.label}
          </button>
        ))}
      </nav>
      <div className="sidebar-foot">
        <div className="user-row"><span className="avatar">{user?.name?.slice(0, 1).toUpperCase() ?? '?'}</span><span className="who"><strong>{user?.name ?? 'Guest'}</strong><span>{user?.shortAddress ?? '—'}</span></span></div>
        <button type="button" className="signout" onClick={onSignOut}>Sign out</button>
      </div>
      {extra}
    </>
  )

  return (
    <div className="workspace">
      <div className="app-shell">
        <aside className="sidebar">{nav()}</aside>
        <div className="canvas">
          <div className="mobile-bar">
            <div className="who"><span className="avatar">{user?.name?.slice(0, 1).toUpperCase() ?? '?'}</span>{user?.name ?? 'ProofTrace'}</div>
            <button type="button" className="mobile-menu-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="Toggle navigation"><Icon name="list" /></button>
          </div>
          {menuOpen && <div className="sheet"><nav className="nav-list" aria-label="Workspace navigation">{NAV.map((item) => (
            <button key={item.id} type="button" className={`nav-item ${view === item.id ? 'active' : ''}`} onClick={() => navigate(item.id)}><Icon name={item.icon} />{item.label}</button>
          ))}</nav><button type="button" className="signout" onClick={onSignOut}>Sign out</button></div>}

          {alert && <div className={`alert ${alert.kind}`} role="status">{alert.text}<button type="button" onClick={() => setAlert(null)} aria-label="Dismiss" style={{ float: 'right', border: 0, background: 'transparent', color: 'inherit' }}>×</button></div>}

          {view === 'overview' && <Overview stats={stats} records={records} onRegister={() => navigate('register')} />}
          {view === 'register' && <Register onDone={notify} />}
          {view === 'verify' && <Verify onDone={notify} />}
          {view === 'records' && <><div className="title-row"><div><h1>Provenance records</h1><p className="finding">Every content fingerprint and provenance declaration sealed on this chain.</p></div></div><section className="card"><RecordsTable records={records} /></section></>}
          {view === 'mine' && <><div className="title-row"><div><h1>My registrations</h1><p className="finding">Records created by your wallet, {user?.shortAddress ?? '—'}.</p></div></div><section className="card"><RecordsTable records={mine} /></section></>}
          {view === 'settings' && <Settings user={user} health={health} reports={reports} onSignOut={onSignOut} />}
          {view === 'web3' && <Web3Panel />}
        </div>
      </div>
    </div>
  )
}
