import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { api, sha256Bytes, shortHash, type ProvenanceRecord, type Stats } from './api'
import { readContractAt, readRecord, readStats } from './web3'
import { CONTRACT_ADDRESS, PUBLIC_MODE } from './config'

type CheckState = { kind: 'idle' | 'checking' | 'found' | 'missing'; record?: ProvenanceRecord; error?: string }

function useReveal() {
  useEffect(() => {
    const nodes = document.querySelectorAll<HTMLElement>('.reveal, .shutter')
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.12 },
    )
    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [])
}

function HeroVerifier({ onSignIn }: { onSignIn: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [hash, setHash] = useState('')
  const [state, setState] = useState<CheckState>({ kind: 'idle' })

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0] ?? null
    setFile(next)
    setState({ kind: 'idle' })
    setHash(next ? await sha256Bytes(new Uint8Array(await next.arrayBuffer())) : '')
  }

  const check = async () => {
    if (!hash) return
    setState({ kind: 'checking' })
    try {
      // In the public build there is no API, so the hero verifier reads the
      // deployed registry directly from Sepolia.
      if (PUBLIC_MODE) {
        if (!CONTRACT_ADDRESS) throw new Error('The registry address is not configured for this build.')
        const record = await readRecord(readContractAt(CONTRACT_ADDRESS), hash)
        setState({ kind: 'found', record })
        return
      }
      const record = await api.verify(hash)
      setState({ kind: 'found', record })
    } catch (error) {
      setState({ kind: 'missing', error: error instanceof Error ? error.message : 'Not found.' })
    }
  }

  return (
    <div className="verifier" data-ui role="group" aria-label="Live provenance verifier">
      <div className="verifier-head">
        <strong>Verify a file</strong>
        <span>Hashed in your browser</span>
      </div>

      <label className="verifier-drop">
        <input type="file" onChange={pick} aria-label="Choose a file to verify" />
        <span>
          <span className="file-name">{file ? file.name : 'Drop a file here or choose one'}</span>
          <span className="file-hint">{file ? `${(file.size / 1024).toFixed(1)} KB · SHA-256 ready` : 'PNG, JPG, PDF, TXT, MP4. Nothing is uploaded.'}</span>
        </span>
        <span className="pick">Choose file</span>
      </label>

      <div className="hash-row">
        <span>SHA-256</span>
        <code>{hash ? shortHash(hash) : 'Waiting for a file…'}</code>
      </div>

      <div className="verifier-action">
        <button type="button" className="btn btn-accent" onClick={check} disabled={!hash || state.kind === 'checking'}>
          {state.kind === 'checking' ? 'Checking the registry…' : 'Check the registry'}
        </button>
        <button type="button" className="btn btn-outline" onClick={onSignIn}>Sign in to register</button>
      </div>

      <div className={`verifier-result ${state.kind === 'found' ? 'found' : state.kind === 'missing' ? 'missing' : 'idle'}`} aria-live="polite">
        {state.kind === 'idle' && <span>Choose a file to see its fingerprint, then check whether it is sealed on-chain.</span>}
        {state.kind === 'checking' && <span>Reading the registry…</span>}
        {state.kind === 'found' && state.record && (
          <>
            <strong>Sealed on-chain · {state.record.title}</strong>
            {state.record.categoryLabel} · {state.record.statusLabel} · {state.record.creatorShort}
          </>
        )}
        {state.kind === 'missing' && (
          <>
            <strong>No record for this fingerprint.</strong>
            {state.error ?? 'This file has not been registered yet.'}
          </>
        )}
      </div>
    </div>
  )
}

function RecordFragment({ stats }: { stats: Stats | null }) {
  return (
    <div className="record-fragment" data-ui role="group" aria-label="Registered provenance record">
      <div className="rf-top">
        <div>
          <div className="rf-title">Quarterly brand campaign key visual</div>
          <div className="rf-meta">Provenance record · sealed on-chain</div>
        </div>
        <span className="rf-badge ai">AI Generated</span>
      </div>
      <div className="rf-grid">
        <div><span>Creator</span><strong>0x2001…bfd0</strong></div>
        <div><span>Model</span><strong>Midjourney v6.1</strong></div>
        <div><span>Status</span><strong>Active</strong></div>
      </div>
      <div className="rf-hash">0x8c1d4a02f7b3…e91b · block {stats?.blockNumber ?? 14}</div>
    </div>
  )
}

export default function Landing({ onNavigate }: { onNavigate: (route: string) => void }) {
  useReveal()
  const [stats, setStats] = useState<Stats | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let active = true
    if (PUBLIC_MODE) {
      // No API in the public build: the headline numbers come straight from Sepolia.
      if (!CONTRACT_ADDRESS) return
      readStats(readContractAt(CONTRACT_ADDRESS))
        .then((next) => {
          if (!active) return
          setStats({ ...next, contract: CONTRACT_ADDRESS })
        })
        .catch(() => undefined)
      return () => { active = false }
    }
    api.stats()
      .then((next) => { if (active) setStats(next) })
      .catch(() => undefined)
    return () => { active = false }
  }, [])

  useEffect(() => {
    const node = stageRef.current
    if (!node) return
    const timer = window.setTimeout(() => node.classList.add('in'), 120)
    return () => window.clearTimeout(timer)
  }, [])

  const go = (event: React.MouseEvent<HTMLAnchorElement>, route: string) => {
    event.preventDefault()
    onNavigate(route)
  }

  return (
    <div className="marketing">
      <header className="shell nav">
        <a className="wordmark" href="#/" onClick={(e) => go(e, '/')}>
          <span className="mark" aria-hidden="true">P</span> ProofTrace
        </a>
        <nav className="nav-links" aria-label="Main navigation">
          <a href="#/how-it-works" onClick={(e) => go(e, '/#how-it-works')}>How it works</a>
          <a href="#/registry" onClick={(e) => go(e, '/#registry')}>Registry</a>
          <a href="#/login" onClick={(e) => go(e, '/login')}>Sign in</a>
          <button type="button" className="btn btn-accent btn-sm" onClick={() => onNavigate('/login')}>Get started</button>
        </nav>
      </header>

      <main>
        <section className="shell hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="tagline">Trust the origin. Trace every change.</p>
            <h1 id="hero-title">Prove where it came from.</h1>
            <p className="lead">ProofTrace fingerprints your files and seals their origin on-chain. The file itself never leaves your device.</p>
            <div className="actions">
              <button type="button" className="btn btn-accent" onClick={() => onNavigate('/login')}>Start verifying</button>
              <a className="btn btn-outline" href="#/how-it-works" onClick={(e) => go(e, '/#how-it-works')}>See how it works</a>
            </div>
          </div>

          <div className="stage shutter" ref={stageRef}>
            <span className="hero-stage-caption">The registry, working live</span>
            <div className="stage-inner"><HeroVerifier onSignIn={() => onNavigate('/login')} /></div>
          </div>
        </section>

        <section className="shell block" id="how-it-works" aria-labelledby="how-title">
          <h2 id="how-title" className="reveal">A fingerprint, a claim, a permanent seal.</h2>
          <p className="section-intro reveal">Three exchanges between you and the registry. Nothing about the file is stored except its hash and the provenance you declare.</p>

          <div className="call-response">
            <article className="exchange reveal">
              <h3>First, choose the file you want to prove.</h3>
              <div className="call-panel"><code>campaign-final-v3.png</code> · 2.4 MB · read locally in your browser</div>
              <div className="response">
                <div className="verifier" data-ui style={{ boxShadow: 'none' }} role="group" aria-label="Browser fingerprint result">
                  <div className="verifier-head"><strong>Browser fingerprint</strong><span>SHA-256</span></div>
                  <div className="hash-row"><span>File</span><code>campaign-final-v3.png</code></div>
                  <div className="hash-row"><span>Size</span><code>2,457,344 bytes</code></div>
                  <div className="hash-row"><span>Digest</span><code>0x8c1d4a02f7b3…e91b</code></div>
                  <div className="verifier-result idle" style={{ marginTop: 16, marginBottom: 0 }}>Computed locally. Nothing has been uploaded.</div>
                </div>
              </div>
            </article>

            <article className="exchange reveal">
              <h3>Then declare what the file is.</h3>
              <div className="call-panel">AI generated · Midjourney · version v6.1 · prompt hashed separately</div>
              <div className="response">
                <div className="verifier" data-ui style={{ boxShadow: 'none' }} role="group" aria-label="Provenance claim preview">
                  <div className="verifier-head"><strong>Provenance claim</strong><span>Ready to seal</span></div>
                  <div className="hash-row"><span>Category</span><code>AI_GENERATED · 0</code></div>
                  <div className="hash-row"><span>Model</span><code>Midjourney v6.1</code></div>
                  <div className="hash-row"><span>Prompt</span><code>0x4f2b91cc…a730</code></div>
                  <div className="verifier-result idle" style={{ marginTop: 16, marginBottom: 0 }}>Four fields will be written to the chain with the digest.</div>
                </div>
              </div>
            </article>

            <article className="exchange wide reveal">
              <h3>Finally, the registry returns a record anyone can check.</h3>
              <div className="call-panel">The record lives on-chain. Anyone with the file can reproduce the same hash and read the claim back.</div>
              <div className="response"><RecordFragment stats={stats} /></div>
            </article>
          </div>
        </section>

        <section className="shell block" id="registry" aria-labelledby="registry-title">
          <div className="registry-grid">
            <figure className="registry-figure reveal">
              <img src="/images/sealed-parchment.jpg" width="1920" height="2621" alt="Twelfth-century parchment charter hanging from a lead seal" loading="lazy" decoding="async" />
              <figcaption>A sealed charter from 1176. The claim and its proof travelled together.</figcaption>
            </figure>
            <div>
              <h2 id="registry-title" className="reveal">The registry is already running.</h2>
              <p className="section-intro reveal">These are real records on the local verification chain, not a demonstration mockup.</p>
              <div className="live-strip reveal" data-ui>
                <div className="reveal"><span>Records sealed</span><strong className="num">{stats?.total ?? '—'}</strong></div>
                <div className="hot reveal"><span>AI generated</span><strong className="num">{stats?.aiGenerated ?? '—'}</strong></div>
                <div className="reveal"><span>AI assisted</span><strong className="num">{stats?.aiAssisted ?? '—'}</strong></div>
                <div className="reveal"><span>Human created</span><strong className="num">{stats?.humanCreated ?? '—'}</strong></div>
              </div>
            </div>
          </div>
        </section>

        <section className="ledger-band reveal" aria-label="Historical account ledger">
          <img src="/images/ledger-pages.jpg" width="1920" height="1446" alt="Open historical account ledger with ruled columns of entries and printed regulations" loading="lazy" decoding="async" />
        </section>

        <section className="shell block" aria-labelledby="faq-title">
          <h2 id="faq-title" className="reveal">Questions this answers.</h2>
          <div className="faq-grid">
            <div className="faq-list">
              <div className="faq-item reveal"><h3>Does ProofTrace upload my file?</h3><p>No. The SHA-256 digest is computed in your browser. Only the hash and the metadata you declare are written to the chain.</p></div>
              <div className="faq-item reveal"><h3>What proves the file has not changed?</h3><p>A single changed byte produces a different digest. If the hash you recompute matches the sealed record, the file is identical to the one that was registered.</p></div>
              <div className="faq-item reveal"><h3>Can someone claim a human work as AI-generated?</h3><p>Provenance is a declaration by the creator, not a judgement by the chain. What the chain guarantees is that the declaration has not been silently altered since it was sealed.</p></div>
              <div className="faq-item reveal"><h3>Where does the record live?</h3><p>On a local verification chain in this running instance. Sign in to register your own records and see them appear in the dashboard.</p></div>
            </div>
            <aside className="faq-aside reveal">
              <div className="verifier" data-ui role="group" aria-label="Dispute report interface">
                <div className="verifier-head"><strong>Dispute trail</strong><span>Anyone can file</span></div>
                <div className="report-line"><span>Report</span><strong>#0 · Open</strong></div>
                <div className="report-line"><span>Target hash</span><strong>0x8c1d…e91b</strong></div>
                <div className="report-line"><span>Reason</span><strong>Category declared incorrectly</strong></div>
                <div className="report-line"><span>Filed by</span><strong>0x7099…79c8</strong></div>
                <div className="verifier-result idle" style={{ marginTop: 18, marginBottom: 0 }}>Reports are written to the chain. Only the registry owner can resolve them.</div>
              </div>
            </aside>
          </div>
        </section>

        <section className="shell closing" aria-labelledby="close-title">
          <div className="closing-band reveal">
            <h2 id="close-title">Your work has an origin. Seal it.</h2>
            <p>Sign in, register a file, and give it a record that can be checked by anyone who has the same bytes.</p>
            <button type="button" className="btn" onClick={() => onNavigate('/login')}>Sign in to ProofTrace</button>
          </div>
        </section>
      </main>

      <footer className="shell">
        <div className="foot-name">ProofTrace</div>
        <p className="foot-tagline">Trust the origin. Trace every change.</p>
        <div className="foot-meta"><span>Content provenance registry</span><span>Local verification chain · {stats?.blockNumber ?? '—'} blocks</span></div>
        <p className="credits">
          Pictures: <a href="https://commons.wikimedia.org/wiki/File:Parchment_Document_and_Seal_of_Philip_of_Alsace,_Count_of_Flanders_(1168%E2%80%9391)_and_of_Vermondois_(1155%E2%80%9391)_MET_54698.jpg" target="_blank" rel="noreferrer">Parchment Document and Seal of Philip of Alsace</a>, CC0, via Wikimedia Commons; <a href="https://commons.wikimedia.org/wiki/File:%D0%9A%D0%BD%D0%B8%D0%B6%D0%BA%D0%B0_%D1%81%D0%B1%D0%B5%D1%80%D0%B5%D0%B3%D0%B0%D1%82%D0%B5%D0%BB%D1%8C%D0%BD%D0%B0%D1%8F_%E2%84%96_290228_%D0%9F%D0%B5%D1%82%D1%80%D0%BE%D0%B3%D1%80%D0%B0%D0%B4%D1%81%D0%BA%D0%BE%D0%B9_%D0%B3%D0%BE%D1%81%D1%83%D0%B4%D0%B0%D1%80%D1%81%D1%82%D0%B2%D0%B5%D0%BD%D0%BD%D0%BE%D0%B9_%D1%81%D0%B1%D0%B5%D1%80%D0%B5%D0%B3%D0%B0%D1%82%D0%B5%D0%BB%D1%8C%D0%BD%D0%BE%D0%B9_%D0%BA%D0%B0%D1%81%D1%81%D1%8B._%D0%A1._8%E2%80%939--moneymuseum-by.jpg" target="_blank" rel="noreferrer">Petrograd Savings Bank passbook, 1912–1916</a>, public domain, via Wikimedia Commons.
        </p>
      </footer>
    </div>
  )
}
