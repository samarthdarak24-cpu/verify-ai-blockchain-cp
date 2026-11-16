import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { BrowserProvider, Contract, ethers } from 'ethers'
import contractArtifact from '../../contracts/artifacts/contracts/VerifyAIRegistry.sol/VerifyAIRegistry.json'

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>
    }
  }
}

type View = 'home' | 'dashboard' | 'register' | 'verify' | 'records' | 'my-records' | 'wallet'
type CategoryOption = 'AI_GENERATED' | 'AI_ASSISTED' | 'HUMAN_CREATED'

type RecordSummary = {
  fileHash: string
  title: string
  status: string
  category: string
  model: string
  modelVersion: string
  creator: string
  timestamp: number
}

const CATEGORY_TO_ENUM: Record<CategoryOption, number> = {
  AI_GENERATED: 0,
  AI_ASSISTED: 1,
  HUMAN_CREATED: 2,
}

const CATEGORY_LABEL: Record<number, string> = {
  0: 'AI Generated',
  1: 'AI Assisted',
  2: 'Human Created',
}

const STATUS_LABEL: Record<number, string> = {
  0: 'Active',
  1: 'Disputed',
  2: 'Revoked',
}

const MODEL_NAMES = ['GPT', 'Gemini', 'Claude', 'Stable Diffusion', 'Midjourney', 'Other']
const VERIFYAI_ABI = contractArtifact.abi as Array<Record<string, unknown>>
const DEFAULT_CONTRACT_ADDRESS = (import.meta.env.VITE_CONTRACT_ADDRESS as string | undefined) ?? ''

const navItems: Array<{ id: View; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'register', label: 'Register Content' },
  { id: 'verify', label: 'Verify Content' },
  { id: 'records', label: 'Provenance Records' },
  { id: 'my-records', label: 'My Registrations' },
  { id: 'wallet', label: 'Wallet Connection' },
]

function shortenHash(value: string): string {
  if (!value) return '—'
  return value.length > 18 ? `${value.slice(0, 8)}...${value.slice(-8)}` : value
}

function shortenAddress(value: string | null | undefined): string {
  if (!value) return 'Not connected'
  return `${value.slice(0, 6)}...${value.slice(-4)}`
}

async function hashBytes(value: Uint8Array | ArrayBuffer): Promise<string> {
  const payload = value instanceof Uint8Array ? value : new Uint8Array(value)
  const safeCopy = new Uint8Array(payload.length)
  safeCopy.set(payload)

  const digest = await crypto.subtle.digest('SHA-256', safeCopy)
  return ethers.zeroPadValue(ethers.hexlify(new Uint8Array(digest)), 32)
}

async function hashText(value: string): Promise<string> {
  return hashBytes(new TextEncoder().encode(value))
}

function normalizeRecord(fileHash: string, record: any): RecordSummary {
  return {
    fileHash,
    title: String(record.title ?? 'Untitled record'),
    status: STATUS_LABEL[Number(record.status)] ?? 'Unknown',
    category: CATEGORY_LABEL[Number(record.category)] ?? 'Unknown',
    model: String(record.model ?? '—'),
    modelVersion: String(record.modelVersion ?? '—'),
    creator: String(record.creator ?? 'Unknown'),
    timestamp: Number(record.timestamp ?? 0),
  }
}

function App() {
  const [activeView, setActiveView] = useState<View>('home')
  const [walletAddress, setWalletAddress] = useState<string>('')
  const [provider, setProvider] = useState<BrowserProvider | null>(null)
  const [signer, setSigner] = useState<ethers.JsonRpcSigner | null>(null)
  const [contractAddress, setContractAddress] = useState<string>(DEFAULT_CONTRACT_ADDRESS)
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [stats, setStats] = useState({ total: 0, aiGenerated: 0, aiAssisted: 0, humanCreated: 0, active: 0, disputed: 0, revoked: 0 })
  const [models, setModels] = useState<string[]>([])
  const [reportCount, setReportCount] = useState<number>(0)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileHash, setFileHash] = useState<string>('')
  const [verificationResult, setVerificationResult] = useState<RecordSummary | null>(null)
  const [myRegistrations, setMyRegistrations] = useState<RecordSummary[]>([])
  const [provenanceRecords, setProvenanceRecords] = useState<RecordSummary[]>([])
  const [txHash, setTxHash] = useState<string>('')

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'AI_GENERATED' as CategoryOption,
    model: 'GPT',
    modelVersion: 'v1',
    promptText: '',
  })

  const readOnlyContract = useMemo(() => {
    if (!contractAddress || !provider) return null
    return new Contract(contractAddress, VERIFYAI_ABI, provider)
  }, [contractAddress, provider])

  const writableContract = useMemo(() => {
    if (!contractAddress || !signer) return null
    return new Contract(contractAddress, VERIFYAI_ABI, signer)
  }, [contractAddress, signer])

  const refreshDashboard = async (contractInstance: Contract) => {
    const statsData = await contractInstance.getStats()
    const modelList = await contractInstance.getModelNames()
    const reports = await contractInstance.reportCount()

    setStats({
      total: Number(statsData.total),
      aiGenerated: Number(statsData.aiGenerated),
      aiAssisted: Number(statsData.aiAssisted),
      humanCreated: Number(statsData.humanCreated),
      active: Number(statsData.active),
      disputed: Number(statsData.disputed),
      revoked: Number(statsData.revoked),
    })

    setModels(modelList)
    setReportCount(Number(reports))
  }

  const refreshMyRegistrations = async (contractInstance: Contract) => {
    if (!walletAddress) {
      setMyRegistrations([])
      return
    }

    const hashes = await contractInstance.getCreatorRecords(walletAddress)
    const nextRecords = await Promise.all(
      hashes.map(async (hash: string) => {
        const record = await contractInstance.getRecord(hash)
        return normalizeRecord(hash, record)
      }),
    )

    setMyRegistrations(nextRecords)
    setProvenanceRecords((existing) => {
      const merged = [...nextRecords, ...existing]
      return merged.filter(
        (record, index, list) => list.findIndex((item) => item.fileHash === record.fileHash) === index,
      ).slice(0, 8)
    })
  }

  useEffect(() => {
    if (!readOnlyContract) return

    refreshDashboard(readOnlyContract).catch(() => {
      setStatusMessage({ type: 'error', text: 'Unable to load the contract state. Confirm the contract address and network.' })
    })
  }, [readOnlyContract])

  useEffect(() => {
    if (!readOnlyContract || !walletAddress) return
    refreshMyRegistrations(readOnlyContract).catch(() => {
      setMyRegistrations([])
    })
  }, [readOnlyContract, walletAddress])

  const connectWallet = async () => {
    if (!window.ethereum) {
      setStatusMessage({ type: 'error', text: 'MetaMask or a Web3 wallet is required for this app.' })
      return
    }

    try {
      const nextProvider = new BrowserProvider(window.ethereum)
      const accounts = (await nextProvider.send('eth_requestAccounts', [])) as string[]
      const nextSigner = await nextProvider.getSigner()
      const nextAddress = accounts[0] ?? (await nextSigner.getAddress())

      setProvider(nextProvider)
      setSigner(nextSigner)
      setWalletAddress(nextAddress)
      setStatusMessage({ type: 'success', text: `Wallet connected: ${shortenAddress(nextAddress)}` })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Wallet connection failed.'
      setStatusMessage({ type: 'error', text: message })
    }
  }

  const handleFileSelection = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    if (!file) {
      setSelectedFile(null)
      setFileHash('')
      return
    }

    setSelectedFile(file)
    const nextHash = await hashBytes(new Uint8Array(await file.arrayBuffer()))
    setFileHash(nextHash)
    setStatusMessage({ type: 'info', text: `SHA-256 generated: ${shortenHash(nextHash)}` })
  }

  const handleRegister = async () => {
    if (!selectedFile || !writableContract || !walletAddress) {
      setStatusMessage({ type: 'error', text: 'Connect your wallet and upload a file before registering content.' })
      return
    }

    const title = form.title.trim()
    if (!title) {
      setStatusMessage({ type: 'error', text: 'A content title is required.' })
      return
    }

    if (form.category !== 'HUMAN_CREATED' && !form.model.trim()) {
      setStatusMessage({ type: 'error', text: 'Select a valid AI model for AI-generated or AI-assisted content.' })
      return
    }

    try {
      const promptHash = form.promptText.trim() ? await hashText(form.promptText.trim()) : ethers.ZeroHash
      const tx = await writableContract.register(
        fileHash,
        title,
        CATEGORY_TO_ENUM[form.category],
        form.category === 'HUMAN_CREATED' ? '' : form.model,
        form.modelVersion,
        promptHash,
        ethers.ZeroHash,
      )

      const receipt = await tx.wait()
      setTxHash(tx.hash)
      setStatusMessage({
        type: 'success',
        text: `Content registered successfully. Transaction: ${shortenHash(tx.hash)}`,
      })

      const nextRecord = normalizeRecord(fileHash, await writableContract.getRecord(fileHash))
      setVerificationResult(nextRecord)
      setProvenanceRecords((existing) => [nextRecord, ...existing.filter((item) => item.fileHash !== fileHash)].slice(0, 8))

      if (receipt) {
        setStatusMessage({
          type: 'success',
          text: `Content registered successfully on block ${Number(receipt.blockNumber)}. Transaction: ${shortenHash(tx.hash)}`,
        })
      }

      await refreshDashboard(writableContract)
      await refreshMyRegistrations(writableContract)
      setActiveView('my-records')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Registration failed.'
      setStatusMessage({ type: 'error', text: message })
    }
  }

  const handleVerify = async () => {
    if (!readOnlyContract) {
      setStatusMessage({ type: 'error', text: 'Set a valid contract address and connect to the network first.' })
      return
    }

    const targetHash = fileHash || (selectedFile ? await hashBytes(new Uint8Array(await selectedFile.arrayBuffer())) : '')
    if (!targetHash) {
      setStatusMessage({ type: 'error', text: 'Select a file or paste a hash before verifying.' })
      return
    }

    try {
      const record = await readOnlyContract.getRecord(targetHash)
      const nextRecord = normalizeRecord(targetHash, record)
      setVerificationResult(nextRecord)
      setProvenanceRecords((existing) => [nextRecord, ...existing.filter((item) => item.fileHash !== targetHash)].slice(0, 8))
      setStatusMessage({ type: 'success', text: `Hash verified on-chain: ${shortenHash(targetHash)}` })
    } catch {
      setVerificationResult(null)
      setStatusMessage({ type: 'error', text: 'No provenance record found for this hash.' })
    }
  }

  const statsCards = [
    { label: 'Total Records', value: stats.total },
    { label: 'AI Generated', value: stats.aiGenerated },
    { label: 'AI Assisted', value: stats.aiAssisted },
    { label: 'Human Created', value: stats.humanCreated },
    { label: 'Active', value: stats.active },
    { label: 'Reports', value: reportCount },
  ]

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
        <header className="glass-card mb-8 flex flex-col gap-4 px-5 py-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-400 text-lg font-black text-slate-950">
              V
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-violet-200">VerifyAI</p>
              <h1 className="text-xl font-bold text-white">Content provenance registry</h1>
            </div>
          </div>

          <nav className="flex flex-wrap gap-2 text-sm text-slate-300">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`rounded-lg px-3 py-2 transition ${activeView === item.id ? 'bg-violet-500 text-slate-950' : 'bg-slate-900/70 hover:bg-slate-800'}`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </header>

        {statusMessage && (
          <div
            className={`mb-6 rounded-2xl border px-4 py-3 text-sm ${
              statusMessage.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : statusMessage.type === 'error'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                  : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-100'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {activeView === 'home' && (
          <main className="space-y-8">
            <section className="glass-card overflow-hidden px-6 py-8 md:px-10 md:py-12">
              <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
                <div>
                  <span className="pill mb-4">Blockchain provenance</span>
                  <h2 className="max-w-xl text-4xl font-black tracking-tight text-white md:text-6xl">
                    Verify digital origin with cryptographic certainty.
                  </h2>
                  <p className="mt-5 max-w-xl text-lg text-slate-300">
                    VerifyAI lets creators and reviewers register SHA-256 fingerprints, declare provenance, and verify
                    content integrity on Ethereum without storing original files on-chain.
                  </p>
                  <div className="mt-8 flex flex-wrap gap-3">
                    <button type="button" className="primary-btn" onClick={() => setActiveView('register')}>
                      Register Content
                    </button>
                    <button type="button" className="secondary-btn" onClick={() => setActiveView('verify')}>
                      Verify Content
                    </button>
                    <button type="button" className="secondary-btn" onClick={connectWallet}>
                      {walletAddress ? 'Reconnect Wallet' : 'Connect Wallet'}
                    </button>
                  </div>
                </div>

                <div className="rounded-3xl border border-violet-500/20 bg-gradient-to-br from-violet-500/15 via-slate-900 to-cyan-500/10 p-5">
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-slate-700 bg-slate-950/70 p-4">
                      <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Connected wallet</p>
                      <p className="mt-3 text-2xl font-bold text-white">{shortenAddress(walletAddress)}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-700 bg-slate-950/70 p-4">
                      <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Registry status</p>
                      <p className="mt-3 text-2xl font-bold text-emerald-300">{stats.total} records</p>
                    </div>
                    <div className="rounded-2xl border border-slate-700 bg-slate-950/70 p-4">
                      <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Contract</p>
                      <p className="mt-3 text-sm font-medium text-slate-200">{contractAddress ? shortenHash(contractAddress) : 'No address configured'}</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="grid gap-6 md:grid-cols-3">
              {[
                {
                  title: 'Tamper-evident files',
                  body: 'Hash the exact file bytes with SHA-256 before writing metadata to the blockchain.',
                },
                {
                  title: 'Declared provenance',
                  body: 'Creators declare whether content is AI-generated, AI-assisted, or human-created.',
                },
                {
                  title: 'Transparent verification',
                  body: 'Anyone can verify a document, image or media file against its recorded provenance record.',
                },
              ].map((feature) => (
                <div key={feature.title} className="glass-card p-6">
                  <div className="mb-4 h-12 w-12 rounded-xl bg-violet-500/15" />
                  <h3 className="text-xl font-semibold text-white">{feature.title}</h3>
                  <p className="mt-3 text-slate-300">{feature.body}</p>
                </div>
              ))}
            </section>

            <section className="glass-card p-6 md:p-8">
              <div className="mb-6 flex items-center justify-between gap-3">
                <h3 className="text-2xl font-bold text-white">How it works</h3>
              </div>
              <div className="grid gap-5 md:grid-cols-4">
                {[
                  '1. Upload file',
                  '2. Generate SHA-256 hash',
                  '3. Declare provenance metadata',
                  '4. Register and verify on-chain',
                ].map((step) => (
                  <div key={step} className="rounded-2xl border border-slate-700 bg-slate-900/60 p-5 text-slate-200">
                    {step}
                  </div>
                ))}
              </div>
            </section>
          </main>
        )}

        {activeView === 'dashboard' && (
          <section className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {statsCards.map((card) => (
                <div key={card.label} className="glass-card p-5">
                  <p className="text-sm uppercase tracking-[0.2em] text-slate-400">{card.label}</p>
                  <p className="mt-3 text-3xl font-black text-white">{card.value}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="glass-card p-6">
                <h3 className="mb-4 text-xl font-bold text-white">Model registry</h3>
                <div className="flex flex-wrap gap-2">
                  {models.length ? (
                    models.map((model) => (
                      <span key={model} className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-sm text-cyan-200">
                        {model}
                      </span>
                    ))
                  ) : (
                    <p className="text-slate-400">No model list loaded yet.</p>
                  )}
                </div>
              </div>

              <div className="glass-card p-6">
                <h3 className="mb-4 text-xl font-bold text-white">Contract overview</h3>
                <dl className="space-y-3 text-sm text-slate-300">
                  <div className="flex justify-between gap-3">
                    <dt>Address</dt>
                    <dd>{contractAddress ? shortenHash(contractAddress) : 'Not configured'}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>Wallet</dt>
                    <dd>{shortenAddress(walletAddress)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>Pending tx</dt>
                    <dd>{txHash ? shortenHash(txHash) : 'None'}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>
        )}

        {activeView === 'register' && (
          <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="glass-card p-6">
              <h3 className="mb-4 text-xl font-bold text-white">Upload content</h3>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-600 bg-slate-900/60 p-8 text-center text-slate-300 hover:border-violet-400">
                <span className="text-lg font-semibold text-white">Choose file</span>
                <span className="mt-2 text-sm text-slate-400">PNG, JPG, WEBP, PDF, TXT, MP4</span>
                <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.mp4" className="hidden" onChange={handleFileSelection} />
              </label>

              {selectedFile && (
                <div className="mt-5 rounded-2xl border border-slate-700 bg-slate-950/70 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Selected file</p>
                  <p className="mt-2 font-medium text-white">{selectedFile.name}</p>
                  <p className="mt-1 text-sm text-slate-400">{selectedFile.size} bytes</p>
                  {fileHash && (
                    <p className="mt-3 break-all text-xs text-cyan-200">SHA-256: {fileHash}</p>
                  )}
                </div>
              )}
            </div>

            <div className="glass-card p-6">
              <h3 className="mb-4 text-xl font-bold text-white">Declared provenance</h3>
              <div className="space-y-4">
                <input
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-white outline-none ring-0 transition focus:border-violet-400"
                  placeholder="Content title"
                />

                <textarea
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                  className="min-h-24 w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-white outline-none transition focus:border-violet-400"
                  placeholder="Content description (stored off-chain, not on-chain)"
                />

                <div className="grid gap-4 md:grid-cols-2">
                  <select
                    value={form.category}
                    onChange={(event) => setForm((current) => ({ ...current, category: event.target.value as CategoryOption }))}
                    className="rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-violet-400"
                  >
                    <option value="AI_GENERATED">AI-generated</option>
                    <option value="AI_ASSISTED">AI-assisted</option>
                    <option value="HUMAN_CREATED">Human-created</option>
                  </select>

                  <select
                    value={form.model}
                    onChange={(event) => setForm((current) => ({ ...current, model: event.target.value }))}
                    disabled={form.category === 'HUMAN_CREATED'}
                    className="rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {MODEL_NAMES.map((model) => (
                      <option key={model} value={model}>{model}</option>
                    ))}
                  </select>
                </div>

                <input
                  value={form.modelVersion}
                  onChange={(event) => setForm((current) => ({ ...current, modelVersion: event.target.value }))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-violet-400"
                  placeholder="Model version (for example: 4o or 3.5)"
                />

                <textarea
                  value={form.promptText}
                  onChange={(event) => setForm((current) => ({ ...current, promptText: event.target.value }))}
                  className="min-h-24 w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-violet-400"
                  placeholder="Prompt text or source note (hashed before submission)"
                />
              </div>

              <div className="mt-6 rounded-2xl border border-slate-700 bg-slate-950/70 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Registration summary</p>
                <ul className="mt-3 space-y-2 text-sm text-slate-300">
                  <li>File: {selectedFile ? selectedFile.name : 'No file selected'}</li>
                  <li>Hash: {fileHash ? shortenHash(fileHash) : 'Not generated yet'}</li>
                  <li>Category: {CATEGORY_LABEL[CATEGORY_TO_ENUM[form.category]]}</li>
                  <li>Model: {form.category === 'HUMAN_CREATED' ? 'N/A' : form.model}</li>
                </ul>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                {!walletAddress ? (
                  <button type="button" className="primary-btn" onClick={connectWallet}>
                    Connect MetaMask
                  </button>
                ) : (
                  <button type="button" className="primary-btn" onClick={handleRegister}>
                    Register on blockchain
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {activeView === 'verify' && (
          <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="glass-card p-6">
              <h3 className="mb-4 text-xl font-bold text-white">Verify provenance</h3>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-600 bg-slate-900/60 p-8 text-center text-slate-300 hover:border-cyan-400">
                <span className="text-lg font-semibold text-white">Choose file to verify</span>
                <input type="file" className="hidden" onChange={handleFileSelection} />
              </label>

              <div className="mt-5 rounded-2xl border border-slate-700 bg-slate-950/70 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Hash</p>
                <p className="mt-2 break-all text-sm text-cyan-100">{fileHash || 'No hash generated yet'}</p>
              </div>

              <button type="button" className="primary-btn mt-6" onClick={handleVerify}>
                Verify on-chain
              </button>
            </div>

            <div className="glass-card p-6">
              <h3 className="mb-4 text-xl font-bold text-white">Verification result</h3>
              {verificationResult ? (
                <div className="space-y-4 text-sm text-slate-300">
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-100">
                    Provenance record found on-chain.
                  </div>
                  <dl className="space-y-3 rounded-2xl border border-slate-700 bg-slate-950/70 p-4">
                    <div className="flex justify-between gap-3"><dt>Title</dt><dd>{verificationResult.title}</dd></div>
                    <div className="flex justify-between gap-3"><dt>Creator</dt><dd>{shortenAddress(verificationResult.creator)}</dd></div>
                    <div className="flex justify-between gap-3"><dt>Category</dt><dd>{verificationResult.category}</dd></div>
                    <div className="flex justify-between gap-3"><dt>Status</dt><dd>{verificationResult.status}</dd></div>
                    <div className="flex justify-between gap-3"><dt>Model</dt><dd>{verificationResult.model}</dd></div>
                    <div className="flex justify-between gap-3"><dt>Version</dt><dd>{verificationResult.modelVersion}</dd></div>
                    <div className="flex justify-between gap-3"><dt>Timestamp</dt><dd>{new Date(verificationResult.timestamp * 1000).toLocaleString()}</dd></div>
                    <div className="flex justify-between gap-3"><dt>Hash</dt><dd className="break-all text-right">{shortenHash(verificationResult.fileHash)}</dd></div>
                  </dl>
                </div>
              ) : (
                <p className="rounded-2xl border border-slate-700 bg-slate-950/70 p-4 text-slate-400">
                  No record yet for the selected content hash.
                </p>
              )}
            </div>
          </section>
        )}

        {activeView === 'records' && (
          <section className="glass-card p-6">
            <h3 className="mb-4 text-xl font-bold text-white">Provenance records</h3>
            {provenanceRecords.length ? (
              <div className="space-y-3">
                {provenanceRecords.map((record) => (
                  <div key={record.fileHash} className="rounded-2xl border border-slate-700 bg-slate-950/70 p-4">
                    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="text-lg font-semibold text-white">{record.title}</p>
                        <p className="text-sm text-slate-400">{record.category} · {record.model}</p>
                      </div>
                      <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-cyan-100">
                        {record.status}
                      </span>
                    </div>
                    <p className="mt-3 break-all text-xs text-slate-400">{record.fileHash}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-400">No provenance records loaded yet. Register or verify content to populate this feed.</p>
            )}
          </section>
        )}

        {activeView === 'my-records' && (
          <section className="glass-card p-6">
            <h3 className="mb-4 text-xl font-bold text-white">My registrations</h3>
            {myRegistrations.length ? (
              <div className="space-y-3">
                {myRegistrations.map((record) => (
                  <div key={record.fileHash} className="rounded-2xl border border-slate-700 bg-slate-950/70 p-4">
                    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="text-lg font-semibold text-white">{record.title}</p>
                        <p className="text-sm text-slate-400">{record.category} · {record.model}</p>
                      </div>
                      <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-violet-100">
                        {record.status}
                      </span>
                    </div>
                    <p className="mt-3 break-all text-xs text-slate-400">{record.fileHash}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-400">No registrations found for the connected wallet.</p>
            )}
          </section>
        )}

        {activeView === 'wallet' && (
          <section className="grid gap-6 md:grid-cols-2">
            <div className="glass-card p-6">
              <h3 className="mb-4 text-xl font-bold text-white">Wallet connection</h3>
              <div className="space-y-4 text-sm text-slate-300">
                <p>Connected account: {shortenAddress(walletAddress)}</p>
                <p>Network: Ethereum / Sepolia target is recommended.</p>
                <p>Smart contract: {contractAddress || 'Not configured'}</p>
              </div>
              <button type="button" className="primary-btn mt-6" onClick={connectWallet}>
                {walletAddress ? 'Reconnect wallet' : 'Connect wallet'}
              </button>
            </div>

            <div className="glass-card p-6">
              <h3 className="mb-4 text-xl font-bold text-white">Contract address</h3>
              <input
                value={contractAddress}
                onChange={(event) => setContractAddress(event.target.value.trim())}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-white outline-none focus:border-violet-400"
                placeholder="0x... deployed registry address"
              />
              <p className="mt-4 text-sm text-slate-400">
                You can set this manually or by defining VITE_CONTRACT_ADDRESS in your environment.
              </p>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}

export default App
