import { BrowserProvider, Contract, ethers, Interface, JsonRpcProvider, type ContractRunner } from 'ethers'
// Only the ABI is needed in the browser. Importing the named export lets the
// bundler drop the rest of the artifact (contract name, bytecode, AST).
import { abi as registryAbi } from '../../contracts/artifacts/contracts/VerifyAIRegistry.sol/VerifyAIRegistry.json'
import type { ProvenanceRecord } from './api'

type Eip1193 = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>
  on?: (event: string, handler: (...args: unknown[]) => void) => void
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void
}

declare global {
  interface Window { ethereum?: Eip1193 }
}

export const SEPOLIA_CHAIN_ID = 11155111

/**
 * Read-only Sepolia endpoint. Deliberately separate from MetaMask:
 * MetaMask's configured RPC can reject or mangle ethers requests, and reads
 * should never depend on the wallet connection.
 */
export const SEPOLIA_READ_RPC =
  (import.meta.env.VITE_SEPOLIA_RPC_URL as string | undefined) ?? 'https://ethereum-sepolia-rpc.publicnode.com'

/** Block in which this deployment emitted its first event; avoids scanning all of Sepolia. */
export const DEPLOY_BLOCK = Number(import.meta.env.VITE_SEPOLIA_DEPLOY_BLOCK ?? 0)

export const SEPOLIA_PARAMS = {
  chainId: '0xAA36A7',
  chainName: 'Sepolia Testnet',
  nativeCurrency: { name: 'Sepolia ETH', symbol: 'ETH', decimals: 18 },
  rpcUrls: [SEPOLIA_READ_RPC],
  blockExplorerUrls: ['https://sepolia.etherscan.io'],
}

/** Static network avoids ethers' network auto-detection on public RPCs. */
export const readProvider = new JsonRpcProvider(SEPOLIA_READ_RPC, SEPOLIA_CHAIN_ID, { staticNetwork: true })

const errorInterface = new Interface(registryAbi)

/** Decode a Solidity custom error from raw revert data. */
export function decodeRevert(data: unknown): string | null {
  if (typeof data !== 'string' || !data.startsWith('0x') || data.length <= 10) return null
  try {
    const parsed = errorInterface.parseError(data)
    if (!parsed) return null
    const args = parsed.args.map((value) => String(value)).join(', ')
    return `${parsed.name}${args ? `(${args})` : ''}`
  } catch {
    return `UnknownError(${data.slice(0, 10)})`
  }
}

/** Preserve and decode the underlying JSON-RPC error instead of hiding it behind a generic message. */
export function describeWeb3Error(error: unknown): string {
  const e = error as {
    code?: string | number
    shortMessage?: string
    message?: string
    data?: unknown
    error?: { code?: number; message?: string; data?: unknown }
    info?: { payload?: { method?: string }; error?: { data?: unknown } }
    payload?: { method?: string }
  }
  const method = e?.payload?.method ?? e?.info?.payload?.method
  const underlying = e?.error ? `${e.error.code ?? ''} ${e.error.message ?? ''}`.trim() : ''
  const decoded = decodeRevert(
    e?.data ?? e?.info?.error?.data ?? e?.error?.data,
  )
  return [
    decoded ? `Revert: ${decoded}` : '',
    e?.shortMessage ?? e?.message ?? 'Unknown Web3 error',
    underlying,
    method ? `method ${method}` : '',
    e?.code !== undefined ? `code ${e.code}` : '',
  ].filter(Boolean).join(' · ')
}

export type WalletState = {
  address: string
  chainId: number
  provider: BrowserProvider
  signer: ethers.JsonRpcSigner
}

export function hasMetaMask(): boolean {
  return typeof window !== 'undefined' && !!window.ethereum
}

export async function connectMetaMask(): Promise<WalletState> {
  if (!hasMetaMask()) throw new Error('MetaMask is not installed. Install it from metamask.io.')
  const ethereum = window.ethereum!
  const provider = new BrowserProvider(ethereum)
  const accounts = (await ethereum.request({ method: 'eth_requestAccounts' })) as string[]
  if (!accounts?.length) throw new Error('No account was returned by MetaMask.')
  const signer = await provider.getSigner()
  const network = await provider.getNetwork()
  return { address: accounts[0], chainId: Number(network.chainId), provider, signer }
}

/** EIP-3085: add Sepolia if needed, then switch to it. */
export async function switchToSepolia(): Promise<number> {
  if (!hasMetaMask()) throw new Error('MetaMask is not installed.')
  const ethereum = window.ethereum!
  try {
    await ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: SEPOLIA_PARAMS.chainId }] })
  } catch (error) {
    const code = (error as { code?: number }).code
    if (code === 4902 || code === -32603) {
      await ethereum.request({ method: 'wallet_addEthereumChain', params: [SEPOLIA_PARAMS] })
    } else {
      throw error
    }
  }
  return SEPOLIA_CHAIN_ID
}

export function contractAt(address: string, runner: ContractRunner): Contract {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new Error('Enter a valid 0x contract address.')
  return new Contract(address, registryAbi, runner)
}

/** Contract bound to the dedicated read-only provider. Used for all queries. */
export function readContractAt(address: string): Contract {
  return contractAt(address, readProvider)
}

const CATEGORY_LABEL = ['AI Generated', 'AI Assisted', 'Human Created']
const STATUS_LABEL = ['Active', 'Disputed', 'Revoked']
const short = (value: string) => (value ? `${value.slice(0, 6)}…${value.slice(-4)}` : '—')

function normalize(hash: string, r: Record<string, unknown>): ProvenanceRecord {
  const category = Number(r.category ?? 0)
  const status = Number(r.status ?? 0)
  return {
    fileHash: hash,
    title: String(r.title ?? 'Untitled'),
    category,
    categoryLabel: CATEGORY_LABEL[category] ?? 'Unknown',
    status,
    statusLabel: STATUS_LABEL[status] ?? 'Unknown',
    creator: String(r.creator ?? ''),
    creatorShort: short(String(r.creator ?? '')),
    timestamp: Number(r.timestamp ?? 0),
    model: String(r.model ?? ''),
    modelVersion: String(r.modelVersion ?? ''),
    promptHash: String(r.promptHash ?? ethers.ZeroHash),
    parentHash: String(r.parentHash ?? ethers.ZeroHash),
  }
}

export async function readStats(contract: Contract) {
  const [stats, models, reports, blockNumber] = await Promise.all([
    contract.getStats(),
    contract.getModelNames(),
    contract.reportCount(),
    contract.runner?.provider?.getBlockNumber?.() ?? 0,
  ])
  const modelDetails = await Promise.all(
    (models as string[]).map(async (name) => ({
      name,
      active: Boolean(await contract.isModelActive(name)),
      uses: Number(await contract.modelUses(name)),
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
    reportCount: Number(reports),
    models: modelDetails,
    blockNumber: Number(blockNumber),
  }
}

/**
 * Public RPCs cap eth_getLogs at ~50,000 blocks. Scan in bounded chunks
 * starting at the deployment block instead of from block 0 to latest.
 */
const LOG_CHUNK = 45_000

export async function readRecords(contract: Contract): Promise<ProvenanceRecord[]> {
  const latest = await contract.runner!.provider!.getBlockNumber()
  const start = DEPLOY_BLOCK > 0 ? DEPLOY_BLOCK : Math.max(0, latest - LOG_CHUNK + 1)

  const events: Array<{ args?: { fileHash?: string } }> = []
  for (let from = start; from <= latest; from += LOG_CHUNK) {
    const to = Math.min(from + LOG_CHUNK - 1, latest)
    const chunk = await contract.queryFilter(contract.filters.Registered(), from, to)
    events.push(...(chunk as Array<{ args?: { fileHash?: string } }>))
    if (to === latest) break
  }

  const hashes = [...new Set(
    events
      .map((event) => String(event?.args?.fileHash ?? ''))
      .filter((hash) => hash.startsWith('0x')),
  )]
  if (!hashes.length) return []
  const records = await contract.getRecords(hashes.slice(0, 50))
  return (records as Record<string, unknown>[])
    .map((record, index) => normalize(hashes[index], record))
    .reverse()
}

export async function readRecord(contract: Contract, hash: string): Promise<ProvenanceRecord> {
  const exists = await contract.exists(hash)
  if (!exists) throw new Error('No provenance record found for this hash.')
  return normalize(hash, await contract.getRecord(hash))
}

export const CATEGORY_ENUM: Record<string, number> = {
  AI_GENERATED: 0,
  AI_ASSISTED: 1,
  HUMAN_CREATED: 2,
}

export async function registerOnChain(contract: Contract, params: {
  fileHash: string
  title: string
  category: number
  model: string
  modelVersion: string
  promptHash: string
}) {
  const tx = await contract.register(
    params.fileHash,
    params.title,
    params.category,
    params.model,
    params.modelVersion,
    params.promptHash,
    ethers.ZeroHash,
  )
  const receipt = await tx.wait()
  return { txHash: tx.hash, blockNumber: receipt?.blockNumber ?? 0 }
}
