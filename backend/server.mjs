import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import {
  JsonRpcProvider,
  Wallet,
  Contract,
  keccak256,
  toUtf8Bytes,
  zeroPadValue,
  parseEther,
  formatEther,
  ethers,
} from 'ethers'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
let deployment = JSON.parse(fs.readFileSync(path.join(here, 'deployment.json'), 'utf8'))
const artifact = JSON.parse(
  fs.readFileSync(path.join(root, 'contracts', 'artifacts', 'contracts', 'VerifyAIRegistry.sol', 'VerifyAIRegistry.json'), 'utf8'),
)

const RPC = process.env.RPC_URL ?? 'http://127.0.0.1:8545'
const DEPLOYER_KEY =
  process.env.DEPLOYER_KEY ?? '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'
const PORT = Number(process.env.PORT ?? 3001)

const provider = new JsonRpcProvider(RPC)
const deployer = new Wallet(DEPLOYER_KEY, provider)
let registry = new Contract(deployment.address, artifact.abi, provider)
let registryAdmin = new Contract(deployment.address, artifact.abi, deployer)

function reloadDeployment() {
  deployment = JSON.parse(fs.readFileSync(path.join(here, 'deployment.json'), 'utf8'))
  registry = new Contract(deployment.address, artifact.abi, provider)
  registryAdmin = new Contract(deployment.address, artifact.abi, deployer)
  return deployment
}

const sessions = new Map()
const users = new Map()

const CATEGORY = { AI_GENERATED: 0, AI_ASSISTED: 1, HUMAN_CREATED: 2 }
const CATEGORY_LABEL = ['AI Generated', 'AI Assisted', 'Human Created']
const STATUS_LABEL = ['Active', 'Disputed', 'Revoked']

function sha256Hex(value) {
  return '0x' + createHash('sha256').update(value).digest('hex')
}

/**
 * Human-readable text for every custom error the registry can revert with.
 * The ABI is the single source of truth: reverts are decoded, never regex-matched
 * against ethers' generic "unknown custom error" text.
 */
const REVERT_HINTS = {
  AlreadyRegistered: 'this file hash already has a provenance record',
  ZeroHash: 'the file hash cannot be all zeroes',
  EmptyTitle: 'a title is required',
  TitleTooLong: 'the title must be 80 UTF-8 bytes or fewer',
  ModelNotActive: 'that model is not active in the registry',
  AIRecordMustHaveModel: 'AI-generated and AI-assisted records must name a model',
  HumanCreatedMustHaveNoModel: 'human-created records must not name an AI model',
  InvalidParent: 'the parent hash does not point to an existing record',
  NotParentCreator: 'only the parent record creator can derive from it',
  ParentRevoked: 'the parent record has been revoked',
  RecordNotFound: 'no record exists for that hash',
  NotCreator: 'only the record creator can do that',
  NotAuthorized: 'the connected wallet is not authorised for that action',
  AlreadyRevoked: 'that record is already revoked',
  AlreadyDisputed: 'that record is already disputed',
  NotDisputed: 'that record is not currently disputed',
  EmptyReason: 'a report reason is required',
  ReasonTooLong: 'the report reason is too long',
  ModelAlreadyKnown: 'that model is already registered',
  ModelUnknown: 'that model is not registered',
  OwnerCannotBeZero: 'the owner address cannot be the zero address',
}

const contractInterface = new ethers.Interface(artifact.abi)

/** Pulls revert payloads out of the several shapes ethers v6 nests them in. */
function decodeRevert(error) {
  const candidates = [
    error?.data,
    error?.info?.error?.data,
    error?.error?.data,
    error?.revert?.data,
    error?.error?.error?.data,
    error?.info?.error?.data?.data,
  ]
  for (const data of candidates) {
    if (typeof data !== 'string' || !data.startsWith('0x') || data.length < 10) continue
    try {
      const parsed = contractInterface.parseError(data)
      if (parsed) return parsed
    } catch { /* not this payload, keep looking */ }
  }
  return null
}

/** Sends the correct status code for a contract revert instead of a blanket 500. */
function sendContractError(res, error, fallback = 'The registry rejected that request.') {
  const parsed = decodeRevert(error)
  if (parsed) {
    const args = parsed.args?.length ? ` (${parsed.args.map((v) => String(v)).join(', ')})` : ''
    const hint = REVERT_HINTS[parsed.name]
    return res.status(409).json({
      error: hint ? `${hint.charAt(0).toUpperCase()}${hint.slice(1)}.` : `${parsed.name}${args}`,
      code: parsed.name,
      args: parsed.args?.map((v) => String(v)) ?? [],
    })
  }
  const message = error?.shortMessage ?? error?.reason ?? error?.message ?? fallback
  const known = /AlreadyRegistered|ModelNotActive|ZeroHash|EmptyTitle|TitleTooLong|InvalidParent|NotParentCreator|ParentRevoked|NotCreator|RecordNotFound/i.test(message)
  return res.status(known ? 409 : 500).json({ error: message })
}

function shortAddress(address) {
  if (!address) return '—'
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

function walletForName(name) {
  const key = keccak256(toUtf8Bytes(`verifyai-demo:v1:${name.trim().toLowerCase()}`))
  return new Wallet(key, provider)
}

async function ensureFunded(wallet) {
  const balance = await provider.getBalance(wallet.address)
  if (balance < parseEther('0.05')) {
    const nonce = await provider.getTransactionCount(deployer.address, 'pending')
    const tx = await deployer.sendTransaction({
      to: wallet.address,
      value: parseEther('0.5'),
      nonce,
    })
    await tx.wait()
  }
}

function userView(user) {
  return {
    id: user.id,
    name: user.name,
    address: user.address,
    shortAddress: shortAddress(user.address),
    joinedAt: user.joinedAt,
  }
}

function normalizeRecord(fileHash, r) {
  return {
    fileHash,
    title: r.title,
    category: Number(r.category),
    categoryLabel: CATEGORY_LABEL[Number(r.category)] ?? 'Unknown',
    status: Number(r.status),
    statusLabel: STATUS_LABEL[Number(r.status)] ?? 'Unknown',
    creator: r.creator,
    creatorShort: shortAddress(r.creator),
    timestamp: Number(r.timestamp),
    model: r.model || '',
    modelVersion: r.modelVersion || '',
    promptHash: r.promptHash,
    parentHash: r.parentHash,
  }
}

async function listRecords() {
  const filter = registry.filters.Registered()
  const events = await registry.queryFilter(filter, 0, 'latest')
  const byHash = new Map()
  for (const event of events) {
    const hash = event.args.fileHash
    if (!byHash.has(hash)) byHash.set(hash, { blockNumber: event.blockNumber, txHash: event.transactionHash })
  }
  const hashes = [...byHash.keys()]
  if (!hashes.length) return []
  const records = await registry.getRecords(hashes.slice(0, 50))
  return records
    .map((r, i) => ({
      ...normalizeRecord(hashes[i], r),
      blockNumber: byHash.get(hashes[i]).blockNumber,
      txHash: byHash.get(hashes[i]).txHash,
    }))
    .sort((a, b) => b.blockNumber - a.blockNumber)
}

async function getStats() {
  const [stats, models, reportCount, blockNumber] = await Promise.all([
    registry.getStats(),
    registry.getModelNames(),
    registry.reportCount(),
    provider.getBlockNumber(),
  ])
  const modelDetails = await Promise.all(
    models.map(async (name) => ({
      name,
      active: await registry.isModelActive(name),
      uses: Number(await registry.modelUses(name)),
    })),
  )
  return {
    total: Number(stats.total),
    aiGenerated: Number(stats.aiGenerated),
    aiAssisted: Number(stats.aiAssisted),
    humanCreated: Number(stats.humanCreated),
    active: Number(stats.active),
    disputed: Number(stats.disputed),
    revoked: Number(stats.revoked),
    reportCount: Number(reportCount),
    models: modelDetails,
    blockNumber,
    contract: deployment.address,
  }
}

async function listReports() {
  const count = Number(await registry.reportCount())
  if (!count) return []
  const reports = await registry.getReports(0, Math.min(count, 50))
  return reports.map((r, i) => ({
    id: i,
    fileHash: r.fileHash,
    reporter: r.reporter,
    reporterShort: shortAddress(r.reporter),
    reason: r.reason,
    resolved: r.resolved,
  }))
}

const SEED = [
  { name: 'Ava Chen', title: 'Quarterly brand campaign key visual', category: 'AI_GENERATED', model: 'Midjourney', modelVersion: 'v6.1', prompt: 'editorial campaign still, warm studio light' },
  { name: 'Milo Reyes', title: 'Product launch hero banner', category: 'AI_ASSISTED', model: 'GPT', modelVersion: '4o', prompt: 'headline variants for spring launch' },
  { name: 'Jonas Weber', title: 'Field notes: Lisbon, March', category: 'HUMAN_CREATED', model: '', modelVersion: '', prompt: '' },
  { name: 'Priya Nair', title: 'Annual report cover study', category: 'AI_GENERATED', model: 'Stable Diffusion', modelVersion: 'XL 1.0', prompt: 'paper texture, abstract data forms' },
  { name: 'Ava Chen', title: 'Onboarding illustration set', category: 'AI_ASSISTED', model: 'Claude', modelVersion: '3.7', prompt: 'friendly empty states for mobile app' },
  { name: 'Milo Reyes', title: 'Studio portrait, final retouch', category: 'HUMAN_CREATED', model: '', modelVersion: '', prompt: '' },
  { name: 'Priya Nair', title: 'Social carousel, spring collection', category: 'AI_GENERATED', model: 'Midjourney', modelVersion: 'v6.1', prompt: 'flat lay, linen and soft shadow' },
  { name: 'Jonas Weber', title: 'Podcast episode artwork', category: 'AI_ASSISTED', model: 'Gemini', modelVersion: '2.0', prompt: 'waveform motif, restrained palette' },
  { name: 'Ava Chen', title: 'Documentation diagram set', category: 'HUMAN_CREATED', model: '', modelVersion: '', prompt: '' },
]

async function seedIfEmpty() {
  const existing = await listRecords()
  const present = new Set(existing.map((record) => record.title))
  const missing = SEED.filter((item) => !present.has(item.title))
  if (!missing.length) return
  console.log(`Seeding ${missing.length} sample provenance record(s)…`)
  const wallets = new Map()
  for (const item of missing) {
    if (!wallets.has(item.name)) wallets.set(item.name, walletForName(item.name))
    const wallet = wallets.get(item.name)
    try {
      await ensureFunded(wallet)
    } catch (error) {
      console.warn(`Funding skipped (${item.name}): ${error.shortMessage ?? error.message}`)
      continue
    }
    const signer = new Contract(deployment.address, artifact.abi, wallet)
    const fileHash = sha256Hex(`${item.title}|${item.name}|verifyai-seed`)
    const promptHash = item.prompt ? sha256Hex(item.prompt) : ethers.ZeroHash
    try {
      const tx = await signer.register(
        fileHash,
        item.title,
        CATEGORY[item.category],
        item.model,
        item.modelVersion,
        promptHash,
        ethers.ZeroHash,
      )
      await tx.wait()
    } catch (error) {
      console.warn(`Seed skipped (${item.title}): ${error.shortMessage ?? error.message}`)
    }
  }
  console.log('Seed complete.')
}

const app = express()
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})
app.use(express.json({ limit: '2mb' }))

function requireAuth(req, res, next) {
  const header = req.headers.authorization ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const session = sessions.get(token)
  if (!session) return res.status(401).json({ error: 'Sign in to continue.' })
  req.user = session.user
  req.token = token
  next()
}

app.get('/api/health', async (_req, res) => {
  try {
    const [chainId, blockNumber] = await Promise.all([provider.getNetwork(), provider.getBlockNumber()])
    res.json({
      ok: true,
      chainId: Number(chainId.chainId),
      blockNumber,
      contract: deployment.address,
      network: 'Local Hardhat node',
    })
  } catch (error) {
    res.status(503).json({ ok: false, error: error.message })
  }
})

app.get('/api/stats', async (_req, res) => {
  try {
    res.json(await getStats())
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

app.get('/api/models', async (_req, res) => {
  try {
    res.json((await getStats()).models)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

app.get('/api/records', async (_req, res) => {
  try {
    res.json(await listRecords())
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

app.get('/api/records/mine', requireAuth, async (req, res) => {
  try {
    const records = await listRecords()
    res.json(records.filter((r) => r.creator.toLowerCase() === req.user.address.toLowerCase()))
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

app.get('/api/records/:hash', async (req, res) => {
  try {
    const hash = req.params.hash
    if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) return res.status(400).json({ error: 'Enter a 32-byte hash.' })
    const exists = await registry.exists(hash)
    if (!exists) return res.status(404).json({ error: 'No provenance record found for this hash.' })
    const record = await registry.getRecord(hash)
    res.json(normalizeRecord(hash, record))
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

app.post('/api/records', requireAuth, async (req, res) => {
  try {
    const { fileHash, title, category, model, modelVersion, promptHash, parentHash } = req.body
    if (!/^0x[0-9a-fA-F]{64}$/.test(fileHash ?? '')) return res.status(400).json({ error: 'A valid SHA-256 file hash is required.' })
    if (!title?.trim()) return res.status(400).json({ error: 'A title is required.' })
    if (!(category in CATEGORY)) return res.status(400).json({ error: 'Select a valid category.' })
    if (category !== 'HUMAN_CREATED' && !model?.trim()) return res.status(400).json({ error: 'AI categories require a model.' })

    const wallet = walletForName(req.user.name)
    const signer = new Contract(deployment.address, artifact.abi, wallet)
    const tx = await signer.register(
      fileHash,
      title.trim().slice(0, 80),
      CATEGORY[category],
      category === 'HUMAN_CREATED' ? '' : model.trim(),
      modelVersion?.trim() ?? '',
      promptHash && /^0x[0-9a-fA-F]{64}$/.test(promptHash) ? promptHash : ethers.ZeroHash,
      parentHash && /^0x[0-9a-fA-F]{64}$/.test(parentHash) ? parentHash : ethers.ZeroHash,
    )
    const receipt = await tx.wait()
    res.status(201).json({
      fileHash,
      txHash: tx.hash,
      blockNumber: receipt.blockNumber,
      record: normalizeRecord(fileHash, await registry.getRecord(fileHash)),
    })
  } catch (error) {
    sendContractError(res, error)
  }
})

app.post('/api/verify', async (req, res) => {
  try {
    const { hash } = req.body
    if (!/^0x[0-9a-fA-F]{64}$/.test(hash ?? '')) return res.status(400).json({ error: 'Enter a 32-byte hash.' })
    const exists = await registry.exists(hash)
    if (!exists) return res.status(404).json({ error: 'No provenance record found for this hash.' })
    res.json(normalizeRecord(hash, await registry.getRecord(hash)))
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

app.get('/api/reports', async (_req, res) => {
  try {
    res.json(await listReports())
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

app.post('/api/reports', requireAuth, async (req, res) => {
  try {
    const { fileHash, reason } = req.body
    if (!/^0x[0-9a-fA-F]{64}$/.test(fileHash ?? '')) return res.status(400).json({ error: 'A valid hash is required.' })
    if (!reason?.trim()) return res.status(400).json({ error: 'A reason is required.' })
    const wallet = walletForName(req.user.name)
    await ensureFunded(wallet)
    const signer = new Contract(deployment.address, artifact.abi, wallet)
    const tx = await signer.reportRecord(fileHash, reason.trim().slice(0, 280))
    await tx.wait()
    res.status(201).json({ ok: true, txHash: tx.hash })
  } catch (error) {
    sendContractError(res, error)
  }
})

app.post('/api/auth/login', async (req, res) => {
  try {
    const name = String(req.body?.name ?? '').trim().slice(0, 40)
    if (name.length < 2) return res.status(400).json({ error: 'Enter a name of at least 2 characters.' })
    const wallet = walletForName(name)
    await ensureFunded(wallet)
    const id = keccak256(toUtf8Bytes(name.toLowerCase())).slice(0, 18)
    let user = users.get(id)
    if (!user) {
      user = { id, name, address: wallet.address, joinedAt: new Date().toISOString() }
      users.set(id, user)
    }
    const token = randomUUID()
    sessions.set(token, { user })
    res.json({ token, user: userView(user) })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

app.get('/api/auth/me', requireAuth, (req, res) => {
  provider.getBalance(req.user.address).then((balance) => {
    res.json({ ...userView(req.user), balance: formatEther(balance) })
  }).catch((error) => res.status(500).json({ error: error.message }))
})

app.post('/api/auth/logout', requireAuth, (req, res) => {
  sessions.delete(req.token)
  res.json({ ok: true })
})

app.post('/api/admin/seed', async (_req, res) => {
  try {
    reloadDeployment()
    await seedIfEmpty()
    res.json({ ok: true, stats: await getStats() })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

app.use((error, _req, res, _next) => {
  console.error(error)
  res.status(500).json({ error: 'Unexpected server error.' })
})

await seedIfEmpty()

app.listen(PORT, () => {
  console.log(`ProofTrace API listening on http://localhost:${PORT}`)
  console.log(`Contract: ${deployment.address}`)
})
