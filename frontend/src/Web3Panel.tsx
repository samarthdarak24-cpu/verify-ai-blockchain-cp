import { useEffect, useState, type ChangeEvent } from 'react'
import { sha256Bytes, shortHash, formatDate, type ProvenanceRecord } from './api'
import {
  CATEGORY_ENUM, SEPOLIA_CHAIN_ID, connectMetaMask, contractAt, describeWeb3Error,
  hasMetaMask, readContractAt, readRecord, readRecords, readStats, registerOnChain,
  SEPOLIA_READ_RPC, switchToSepolia, type WalletState,
} from './web3'
import { ethers } from 'ethers'

type Stats = Awaited<ReturnType<typeof readStats>>

const MODELS = ['GPT', 'Gemini', 'Claude', 'Stable Diffusion', 'Midjourney', 'Other']

export default function Web3Panel() {
  const [wallet, setWallet] = useState<WalletState | null>(null)
  const [address, setAddress] = useState((import.meta.env.VITE_CONTRACT_ADDRESS as string | undefined) ?? '')
  const [stats, setStats] = useState<Stats | null>(null)
  const [records, setRecords] = useState<ProvenanceRecord[]>([])
  const [result, setResult] = useState<ProvenanceRecord | null>(null)
  const [notice, setNotice] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null)
  const [busy, setBusy] = useState(false)
  const [txHash, setTxHash] = useState('')

  const [file, setFile] = useState<File | null>(null)
  const [fileHash, setFileHash] = useState('')
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('AI_GENERATED')
  const [model, setModel] = useState('Midjourney')
  const [version, setVersion] = useState('v6.1')

  const [verifyHash, setVerifyHash] = useState('')

  useEffect(() => {
    if (!hasMetaMask() || !window.ethereum?.on) return
    const onChange = () => {
      connectMetaMask().then(setWallet).catch(() => setWallet(null))
    }
    window.ethereum.on('accountsChanged', onChange)
    window.ethereum.on('chainChanged', onChange)
    return () => {
      window.ethereum?.removeListener?.('accountsChanged', onChange)
      window.ethereum?.removeListener?.('chainChanged', onChange)
    }
  }, [])

  const tell = (text: string, kind: 'ok' | 'err' = 'ok') => setNotice({ text, kind })

  // Auto-load the registry once on mount when an address is preconfigured, so a
  // public visitor sees live Sepolia state without clicking anything.
  useEffect(() => {
    const configured = (import.meta.env.VITE_CONTRACT_ADDRESS as string | undefined) ?? ''
    if (!configured) return
    let active = true
    readStats(readContractAt(configured))
      .then((next) => {
        if (!active) return
        setStats(next)
        tell(`Loaded ${next.total} records from Sepolia via ${SEPOLIA_READ_RPC}.`)
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [])

  const connect = async () => {
    setBusy(true)
    try {
      const next = await connectMetaMask()
      setWallet(next)
      tell(`Connected ${next.address.slice(0, 6)}…${next.address.slice(-4)} on chain ${next.chainId}.`)
    } catch (error) {
      tell(describeWeb3Error(error), 'err')
    } finally {
      setBusy(false)
    }
  }

  const switchChain = async () => {
    setBusy(true)
    try {
      const chainId = await switchToSepolia()
      const next = await connectMetaMask()
      setWallet(next)
      tell(`Switched to Sepolia (chain ${chainId}).`)
    } catch (error) {
      tell(describeWeb3Error(error), 'err')
    } finally {
      setBusy(false)
    }
  }

  const load = async () => {
    if (!address) {
      tell('Enter the deployed contract address first.', 'err')
      return
    }
    setBusy(true)
    try {
      // Reads use a dedicated Sepolia provider. MetaMask is only needed for signing.
      const contract = readContractAt(address)
      const [nextStats, nextRecords] = await Promise.all([readStats(contract), readRecords(contract)])
      setStats(nextStats)
      setRecords(nextRecords)
      tell(`Loaded ${nextStats.total} records from Sepolia via ${SEPOLIA_READ_RPC}.`)
    } catch (error) {
      tell(describeWeb3Error(error), 'err')
    } finally {
      setBusy(false)
    }
  }

  const pickFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0] ?? null
    setFile(next)
    setFileHash(next ? await sha256Bytes(new Uint8Array(await next.arrayBuffer())) : '')
  }

  const register = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!wallet || wallet.chainId !== SEPOLIA_CHAIN_ID || !address) {
      tell('Connect MetaMask on Sepolia and load a contract first.', 'err')
      return
    }
    if (!fileHash || !title.trim()) {
      tell('Choose a file and enter a title.', 'err')
      return
    }

    // Contract checks bytes(title).length, not JavaScript string length.
    const titleBytes = new TextEncoder().encode(title.trim()).length
    if (titleBytes === 0 || titleBytes > 80) {
      tell(`Title must be 1–80 UTF-8 bytes. Current title is ${titleBytes} bytes.`, 'err')
      return
    }
    const effectiveModel = category === 'HUMAN_CREATED' ? '' : model
    if (category === 'HUMAN_CREATED' && effectiveModel) {
      tell('Human-created records must not declare an AI model.', 'err')
      return
    }
    if (category !== 'HUMAN_CREATED' && !MODELS.includes(effectiveModel)) {
      tell(`Model must be one of the active on-chain models: ${MODELS.join(', ')}.`, 'err')
      return
    }

    setBusy(true)
    try {
      // Preflight check: the contract reverts AlreadyRegistered for a duplicate hash.
      const readContract = readContractAt(address)
      if (await readContract.exists(fileHash)) {
        const existing = await readRecord(readContract, fileHash)
        tell(`AlreadyRegistered: this exact file hash is sealed as "${existing.title}" (${existing.categoryLabel}, block ${existing.blockNumber ?? 'see Etherscan'}). Upload a different file or use Verify on-chain.`, 'err')
        return
      }

      const contract = contractAt(address, wallet.signer)
      const receipt = await registerOnChain(contract, {
        fileHash,
        title: title.trim().slice(0, 80),
        category: CATEGORY_ENUM[category],
        model: category === 'HUMAN_CREATED' ? '' : model,
        modelVersion: category === 'HUMAN_CREATED' ? '' : version,
        promptHash: ethers.ZeroHash,
      })
      setTxHash(receipt.txHash)
      tell(`Registered on Sepolia in block ${receipt.blockNumber}. MetaMask signed the transaction.`)
      await load()
    } catch (error) {
      tell(describeWeb3Error(error), 'err')
    } finally {
      setBusy(false)
    }
  }

  const verify = async () => {
    if (!address) {
      tell('Enter the deployed contract address first.', 'err')
      return
    }
    setBusy(true)
    try {
      const contract = readContractAt(address)
      setResult(await readRecord(contract, verifyHash))
      tell('Provenance record read directly from the blockchain.')
    } catch (error) {
      setResult(null)
      tell(describeWeb3Error(error), 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Web3 wallet</h1>
          <p className="finding">Real Ethereum mode. Read-only queries use a dedicated Sepolia provider; MetaMask is used only to sign transactions.</p>
        </div>
        {wallet ? (
          <button type="button" className="app-btn secondary" onClick={() => setWallet(null)}>
            {wallet.address.slice(0, 6)}…{wallet.address.slice(-4)}
          </button>
        ) : (
          <button type="button" className="app-btn" onClick={connect} disabled={busy}>Connect MetaMask</button>
        )}
      </div>

      {notice && <div className={`alert ${notice.kind}`} role="status">{notice.text}</div>}

      <div className="grid two">
        <section className="card" aria-labelledby="w3-network">
          <div className="card-head"><h2 id="w3-network">Network</h2><span className="caption">EIP-1193 / EIP-3085</span></div>
          <dl className="kv">
            <div><dt>Wallet</dt><dd>{wallet ? `${wallet.address.slice(0, 8)}…${wallet.address.slice(-6)}` : 'Not connected'}</dd></div>
            <div><dt>Chain ID</dt><dd>{wallet ? wallet.chainId : '—'}</dd></div>
            <div><dt>Required</dt><dd>{SEPOLIA_CHAIN_ID}</dd></div>
            <div><dt>Status</dt><dd>{wallet?.chainId === SEPOLIA_CHAIN_ID ? 'Sepolia ready' : 'Switch required'}</dd></div>
            <div><dt>Provider</dt><dd>{hasMetaMask() ? 'MetaMask detected' : 'Not detected'}</dd></div>
          </dl>
          <button type="button" className="app-btn secondary" onClick={switchChain} disabled={busy || !wallet} style={{ marginTop: 18 }}>Switch to Sepolia</button>
          {!hasMetaMask() && <p className="hint" style={{ marginTop: 12 }}>Install MetaMask from metamask.io to use this mode.</p>}
        </section>

        <section className="card" aria-labelledby="w3-contract">
          <div className="card-head"><h2 id="w3-contract">Contract</h2><span className="caption">Sepolia deployment</span></div>
          <div className="app-field"><label htmlFor="w3-addr">Registry contract address</label>
            <input id="w3-addr" value={address} onChange={(e) => setAddress(e.target.value.trim())} placeholder="0x… deployed on Sepolia" />
            <p className="hint">Paste the address from the deployment step or set VITE_CONTRACT_ADDRESS.</p>
          </div>
          <button type="button" className="app-btn" onClick={load} disabled={busy}>Read contract on-chain</button>
          <div className="onchain-fields">
            <h3>Need a Sepolia deployment?</h3>
            <ul>
              <li>Set <strong>SEPOLIA_RPC_URL</strong> and <strong>SEPOLIA_PRIVATE_KEY</strong> in the Hardhat keystore</li>
              <li>Run <strong>npm run deploy:sepolia</strong> from the project root</li>
              <li>Paste the printed address above</li>
            </ul>
          </div>
          {stats && (
            <dl className="kv" style={{ marginTop: 20 }}>
              <div><dt>Records sealed</dt><dd>{stats.total}</dd></div>
              <div><dt>AI generated</dt><dd>{stats.aiGenerated}</dd></div>
              <div><dt>Block</dt><dd>{stats.blockNumber}</dd></div>
              <div><dt>Reports</dt><dd>{stats.reportCount}</dd></div>
            </dl>
          )}
        </section>

        <section className="card" aria-labelledby="w3-register">
          <h2 id="w3-register">Register through MetaMask</h2>
          <form onSubmit={register} style={{ marginTop: 18 }}>
            <label className="dropzone">
              <input type="file" onChange={pickFile} accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.mp4" aria-label="Choose a file to register on Sepolia" />
              <strong>{file ? file.name : 'Choose a file'}</strong>
              <span>{fileHash ? shortHash(fileHash) : 'SHA-256 computed in your browser'}</span>
            </label>
            <div className="app-field" style={{ marginTop: 16 }}><label htmlFor="w3-title">Title</label><input id="w3-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Content title" maxLength={80} required /></div>
            <div className="grid two">
              <div className="app-field"><label htmlFor="w3-cat">Category</label>
                <select id="w3-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="AI_GENERATED">AI generated</option>
                  <option value="AI_ASSISTED">AI assisted</option>
                  <option value="HUMAN_CREATED">Human created</option>
                </select>
              </div>
              <div className="app-field"><label htmlFor="w3-model">Model</label>
                <select id="w3-model" value={model} onChange={(e) => setModel(e.target.value)} disabled={category === 'HUMAN_CREATED'}>
                  {MODELS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
            </div>
            <div className="app-field"><label htmlFor="w3-version">Model version</label><input id="w3-version" value={version} onChange={(e) => setVersion(e.target.value)} disabled={category === 'HUMAN_CREATED'} /></div>
            <button type="submit" className="app-btn" disabled={busy}>Sign & register on Sepolia</button>
          </form>
          {txHash && (
            <p className="hint" style={{ marginTop: 14 }}>Transaction: <a href={`https://sepolia.etherscan.io/tx/${txHash}`} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>{shortHash(txHash)} ↗</a></p>
          )}
        </section>

        <section className="card" aria-labelledby="w3-verify">
          <div className="card-head"><h2 id="w3-verify">Verify on-chain</h2><span className="caption">Direct contract read</span></div>
          <div className="app-field"><label htmlFor="w3-hash">SHA-256 hash</label><input id="w3-hash" value={verifyHash} onChange={(e) => setVerifyHash(e.target.value.trim())} placeholder="0x… 64 hex characters" /></div>
          <button type="button" className="app-btn secondary" onClick={verify} disabled={busy}>Check registry</button>
          <div className="onchain-fields">
            <h3>What a match proves</h3>
            <ul>
              <li>The bytes you hold are identical to the registered file</li>
              <li>The declared provenance has not been altered</li>
              <li>The registration is timestamped and signed by the creator&apos;s wallet</li>
              <li>Every field on the record is returned straight from the contract</li>
            </ul>
            <p className="hint" style={{ marginTop: 14 }}>Verification is a deterministic contract read. It needs no MetaMask signature and no backend.</p>
            <p className="hint" style={{ marginTop: 8 }}>Paste a hash from a registration to see its record here.</p>
          </div>
          {result && (
            <dl className="kv" style={{ marginTop: 20 }}>
              <div><dt>Title</dt><dd>{result.title}</dd></div>
              <div><dt>Category</dt><dd>{result.categoryLabel}</dd></div>
              <div><dt>Creator</dt><dd>{result.creatorShort}</dd></div>
              <div><dt>Registered</dt><dd>{formatDate(result.timestamp)}</dd></div>
            </dl>
          )}
        </section>
      </div>

      {records.length > 0 && (
        <section className="card" style={{ marginTop: 24 }} aria-labelledby="w3-records">
          <div className="card-head"><h2 id="w3-records">Records read from chain</h2><span className="caption num">{records.length}</span></div>
          <div className="rows">
            {records.slice(0, 6).map((record) => (
              <div className="row" key={record.fileHash} style={{ gridTemplateColumns: 'minmax(0,1fr) 110px 90px' }}>
                <div><div className="r-title">{record.title}</div><div className="r-sub">{shortHash(record.fileHash)} · {record.creatorShort}</div></div>
                <span className="pill">{record.categoryLabel}</span>
                <span className="pill ok">{record.statusLabel}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
