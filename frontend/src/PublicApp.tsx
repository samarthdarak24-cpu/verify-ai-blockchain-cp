import Web3Panel from './Web3Panel'
import { CONTRACT_ADDRESS, shortAddress } from './config'

/**
 * Backend-free shell for the public deployment. Renders the Web3 panel, which
 * reads the registry straight from Sepolia through a public RPC.
 */
export default function PublicApp({ onBack }: { onBack: () => void }) {
  return (
    <div className="workspace">
      <div className="app-shell">
        <aside className="sidebar">
          <div className="sidebar-head">
            <span className="mark" aria-hidden="true">V</span>
            <span className="name">ProofTrace</span>
          </div>
          <div className="scope"><span className="dot" /> Ethereum Sepolia</div>

          <p className="nav-group-label">Public verifier</p>
          <nav className="nav-list" aria-label="Public verifier navigation">
            <button type="button" className="nav-item active" aria-current="page">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <path d="m4 12 5 5L20 6" /><circle cx="12" cy="12" r="9" />
              </svg>
              On-chain lookup
            </button>
            <button type="button" className="nav-item" onClick={onBack}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <path d="M19 12H5m6-7-7 7 7 7" />
              </svg>
              Back to overview
            </button>
          </nav>

          <div className="sidebar-foot">
            <div className="user-row">
              <span className="avatar">S</span>
              <span className="who">
                <strong>Sepolia</strong>
                <span>chain 11155111</span>
              </span>
            </div>
            <p className="hint" style={{ marginTop: 12 }}>
              Registry {shortAddress(CONTRACT_ADDRESS)}
            </p>
            <p className="hint" style={{ marginTop: 6 }}>
              Reads use a public RPC. Signing needs MetaMask.
            </p>
          </div>
        </aside>

        <div className="canvas">
          <div className="alert ok" role="status">
            Public read-only verifier — no account needed. Every lookup is a contract call against the
            deployed registry, so there is no server between you and the chain.
          </div>
          <Web3Panel />
        </div>
      </div>
    </div>
  )
}
