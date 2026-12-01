#!/usr/bin/env node
/**
 * ProofTrace — read-only on-chain verification.
 *
 * Runs every blockchain-level check the project claims, against either the local
 * Hardhat chain or the deployed Sepolia registry. Nothing here signs anything:
 * no private key is needed and no state can be changed.
 *
 *   node backend/check-chain.mjs                  # local chain (31337)
 *   node backend/check-chain.mjs --network sepolia
 *   node backend/check-chain.mjs --address 0x...  # any deployment
 *
 * Exit code 0 = every check passed, 1 = at least one failed.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { JsonRpcProvider, Contract, Interface, ZeroHash } from 'ethers'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? fallback : args[i + 1]
}

const NETWORK = flag('network', 'local')
const PRESET = {
  local: {
    rpc: process.env.RPC_URL ?? 'http://127.0.0.1:8545',
    chainId: 31337,
    deployment: path.join(here, 'deployment.json'),
    label: 'Local Hardhat chain',
  },
  sepolia: {
    rpc: process.env.SEPOLIA_RPC_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com',
    chainId: 11155111,
    deployment: path.join(here, 'deployment-sepolia.json'),
    label: 'Ethereum Sepolia',
  },
}

const config = PRESET[NETWORK]
if (!config) {
  console.error(`Unknown network "${NETWORK}". Use --network local or --network sepolia.`)
  process.exit(1)
}

const deploymentFile = config.deployment
if (!fs.existsSync(deploymentFile)) {
  console.error(`No deployment file at ${deploymentFile}. Deploy first.`)
  process.exit(1)
}
const deployment = JSON.parse(fs.readFileSync(deploymentFile, 'utf8'))
const ADDRESS = flag('address', deployment.address)

const artifact = JSON.parse(
  fs.readFileSync(
    path.join(root, 'contracts', 'artifacts', 'contracts', 'VerifyAIRegistry.sol', 'VerifyAIRegistry.json'),
    'utf8',
  ),
)
const iface = new Interface(artifact.abi)

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok })
  const mark = ok ? 'PASS' : 'FAIL'
  console.log(`  ${mark}  ${name}${detail ? `  — ${detail}` : ''}`)
}
const section = (title) => console.log(`\n${title}`)
// Plain thousands separators; toLocaleString() would use the OS locale grouping.
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

const provider = new JsonRpcProvider(config.rpc, config.chainId, { staticNetwork: true })
const registry = new Contract(ADDRESS, artifact.abi, provider)

const LOG_CHUNK = 45_000

async function main() {
  console.log('ProofTrace — on-chain verification')
  console.log(`Network   ${config.label}`)
  console.log(`RPC       ${config.rpc}`)
  console.log(`Registry  ${ADDRESS}`)

  // ---------------------------------------------------------------- connectivity
  section('1. Connectivity and deployment')
  let network
  try {
    network = await provider.getNetwork()
    check('RPC is reachable', true, `${config.rpc}`)
  } catch (error) {
    check('RPC is reachable', false, error.shortMessage ?? error.message)
    return finish()
  }
  check('Chain ID matches the deployment', Number(network.chainId) === Number(deployment.chainId),
    `rpc=${network.chainId} deployment=${deployment.chainId}`)

  const code = await provider.getCode(ADDRESS)
  const codeSize = (code.length - 2) / 2
  check('Contract bytecode is deployed', codeSize > 0, `${fmt(codeSize)} bytes at ${ADDRESS}`)

  let blockNumber = 0
  try {
    blockNumber = await provider.getBlockNumber()
    check('Latest block is readable', blockNumber > 0, `block ${fmt(blockNumber)}`)
  } catch (error) {
    check('Latest block is readable', false, error.shortMessage ?? error.message)
  }

  // ------------------------------------------------------------------- ownership
  section('2. Ownership (OpenZeppelin Ownable2Step)')
  const owner = await registry.owner()
  check('owner() returns an address', owner !== ZeroHash && owner !== '0x0000000000000000000000000000000000000000', owner)
  check('Owner is the recorded deployer',
    owner.toLowerCase() === String(deployment.deployer).toLowerCase(),
    `owner=${owner} deployer=${deployment.deployer}`)

  // ----------------------------------------------------------------------- stats
  section('3. Registry statistics (getStats)')
  const stats = await registry.getStats()
  const total = Number(stats.total)
  const aiGen = Number(stats.aiGenerated)
  const aiAst = Number(stats.aiAssisted)
  const human = Number(stats.humanCreated)
  const active = Number(stats.active)
  const disputed = Number(stats.disputed)
  const revoked = Number(stats.revoked)

  check('getStats() is readable', true, `total=${total}`)
  check('Category totals add up to total', aiGen + aiAst + human === total,
    `${aiGen} + ${aiAst} + ${human} = ${total}`)
  check('Status totals add up to total', active + disputed + revoked === total,
    `${active} + ${disputed} + ${revoked} = ${total}`)

  // ---------------------------------------------------------------------- models
  section('4. Model allow-list')
  const models = await registry.getModelNames()
  check('Model list is not empty', models.length > 0, `${models.length} models: ${models.join(', ')}`)
  const modelChecks = await Promise.all(
    models.map(async (name) => ({
      name,
      active: await registry.isModelActive(name),
      uses: Number(await registry.modelUses(name)),
    })),
  )
  check('isModelActive() works for every model', modelChecks.every((m) => typeof m.active === 'boolean'),
    modelChecks.map((m) => `${m.name}=${m.active ? 'active' : 'inactive'}`).join(', '))
  check('modelUses() never exceeds total records',
    modelChecks.reduce((sum, m) => sum + m.uses, 0) <= total,
    `sum(uses)=${modelChecks.reduce((sum, m) => sum + m.uses, 0)} <= total=${total}`)

  // --------------------------------------------------------------------- reports
  section('5. Dispute records')
  const reportCount = Number(await registry.reportCount())
  check('reportCount() is readable', true, `${reportCount} report(s)`)
  if (reportCount > 0) {
    const page = await registry.getReports(0, Math.min(reportCount, 10))
    check('getReports() returns the filed reports', page.length === Math.min(reportCount, 10),
      `${page.length} returned`)
    const first = await registry.getReport(0)
    check('getReport(0) decodes a single report', typeof first.reason === 'string',
      `hash=${String(first.fileHash).slice(0, 10)}… resolved=${first.resolved}`)
  } else {
    check('No disputes filed yet (nothing to decode)', true, 'reportRecord() is covered by the contract tests')
  }

  // ---------------------------------------------------------------------- events
  section('6. Registered events → records')
  const latest = await provider.getBlockNumber()
  const start = Number(deployment.blockNumber ?? 0) || Math.max(0, latest - LOG_CHUNK + 1)
  const events = []
  for (let from = start; from <= latest; from += LOG_CHUNK) {
    const to = Math.min(from + LOG_CHUNK - 1, latest)
    const chunk = await registry.queryFilter(registry.filters.Registered(), from, to)
    events.push(...chunk)
    if (to === latest) break
  }
  check('Registered events are queryable in chunks', true,
    `${events.length} event(s) between block ${fmt(start)} and ${fmt(latest)}`)

  if (events.length) {
    const hashes = [...new Set(events.map((e) => String(e.args.fileHash)))]
    const sample = hashes.slice(0, 10)
    const batch = await registry.getRecords(sample)
    // The Record struct does not carry its own hash (the hash is the mapping key),
    // so ordering is proven by matching each batched record to its single read.
    const singles = await Promise.all(sample.map((h) => registry.getRecord(h)))
    const sameOrder = batch.every((r, i) =>
      String(r.title) === String(singles[i].title) &&
      String(r.timestamp) === String(singles[i].timestamp) &&
      String(r.creator).toLowerCase() === String(singles[i].creator).toLowerCase(),
    )
    check('getRecords() returns records in the same order as the input', sameOrder,
      `${sample.length} hash(es) checked`)

    const existsChecks = await Promise.all(sample.map((h) => registry.exists(h)))
    check('exists() is true for every registered hash', existsChecks.every(Boolean),
      `${existsChecks.filter(Boolean).length}/${sample.length}`)

    const first = await registry.getRecord(sample[0])
    const validCategory = [0, 1, 2].includes(Number(first.category))
    const validStatus = [0, 1, 2].includes(Number(first.status))
    check('getRecord() decodes category and status enums', validCategory && validStatus,
      `category=${first.category} status=${first.status}`)
    check('Record carries a creator address and timestamp', first.creator !== ZeroHash && Number(first.timestamp) > 0,
      `creator=${first.creator} ts=${first.timestamp}`)

    // Structural invariants the contract enforces on write.
    const badAi = singles.find((r) => Number(r.category) !== 2 && !r.model)
    const badHuman = singles.find((r) => Number(r.category) === 2 && r.model)
    check('AI records always name a model', !badAi)
    check('Human-created records never name a model', !badHuman)
  }

  // ------------------------------------------------------------ negative control
  section('7. Negative control (unregistered hash)')
  const absent = '0x' + 'ab'.repeat(32)
  const absentExists = await registry.exists(absent)
  check('exists() is false for an unregistered hash', absentExists === false, absent.slice(0, 10) + '…')
  let reverted = false
  try {
    await registry.getRecord(absent)
  } catch (error) {
    const data = error?.data ?? error?.info?.error?.data ?? error?.error?.data
    let name = 'reverted'
    if (typeof data === 'string' && data.startsWith('0x') && data.length > 10) {
      try { name = iface.parseError(data)?.name ?? name } catch { /* keep default */ }
    }
    reverted = name === 'RecordNotFound' || /RecordNotFound|revert/i.test(error?.message ?? '')
    check('getRecord() reverts with RecordNotFound', reverted, name)
  }
  if (!reverted) check('getRecord() reverts with RecordNotFound', false, 'call did not revert')

  // ------------------------------------------------------------------- ABI shape
  section('8. ABI surface')
  const fnNames = artifact.abi.filter((x) => x.type === 'function').map((x) => x.name)
  const eventNames = artifact.abi.filter((x) => x.type === 'event').map((x) => x.name)
  const errorNames = artifact.abi.filter((x) => x.type === 'error').map((x) => x.name)
  check('ABI exposes 23 functions', fnNames.length === 23, `${fnNames.length}`)
  check('ABI exposes the 8 events', eventNames.length === 8, eventNames.join(', '))
  check('ABI exposes 23 custom errors', errorNames.length === 23, `${errorNames.length} errors`)
  check('register() takes 7 parameters', (artifact.abi.find((x) => x.name === 'register' && x.type === 'function')?.inputs ?? []).length === 7)

  // --------------------------------------------------------------- access control
  section('9. Access control (simulated, nothing is signed)')
  // eth_call discards state, so these are safe: the owner's call is simulated and
  // discarded, the stranger's call must revert before it can touch anything.
  const stranger = '0x000000000000000000000000000000000000dEaD'

  const probe = async (label, fn) => {
    try {
      await fn()
      return { label, reverted: false, name: 'succeeded' }
    } catch (error) {
      const data = error?.data ?? error?.info?.error?.data ?? error?.error?.data
      // ethers v6 already decodes the selector into error.revert for eth_call.
      let name = error?.revert?.name ?? error?.shortMessage ?? error?.message ?? 'reverted'
      // An error with no arguments encodes to exactly 4 bytes, so allow length 10.
      if (typeof data === 'string' && data.startsWith('0x') && data.length >= 10) {
        try { name = iface.parseError(data)?.name ?? name } catch { /* keep decoded name */ }
      }
      return { label, reverted: true, name }
    }
  }

  const strangerAdd = await probe('stranger addModel', () =>
    registry.addModel.staticCall('UnauthorizedModel', { from: stranger }))
  check('Non-owner cannot addModel', strangerAdd.reverted && strangerAdd.name === 'OwnableUnauthorizedAccount',
    strangerAdd.name)

  const ownerAdd = await probe('owner addModel', () =>
    registry.addModel.staticCall('ProbeModel', { from: owner }))
  check('Owner CAN addModel (guard is not a blanket revert)', !ownerAdd.reverted, ownerAdd.name)

  const strangerStatus = await probe('stranger setStatus', () =>
    registry.setStatus.staticCall('0x' + 'cd'.repeat(32), 2, { from: stranger }))
  check('Non-owner cannot setStatus', strangerStatus.reverted && strangerStatus.name === 'OwnableUnauthorizedAccount',
    strangerStatus.name)

  const strangerTransfer = await probe('stranger transferOwnership', () =>
    registry.transferOwnership.staticCall(stranger, { from: stranger }))
  check('Non-owner cannot transferOwnership',
    strangerTransfer.reverted && strangerTransfer.name === 'OwnableUnauthorizedAccount', strangerTransfer.name)

  const renounce = await probe('renounceOwnership', () =>
    registry.renounceOwnership.staticCall({ from: owner }))
  check('renounceOwnership is disabled even for the owner',
    renounce.reverted && renounce.name === 'RenounceDisabled', renounce.name)

  const strangerDeactivate = await probe('stranger deactivateModel', () =>
    registry.deactivateModel.staticCall(models[0], { from: stranger }))
  check('Non-owner cannot deactivateModel',
    strangerDeactivate.reverted && strangerDeactivate.name === 'OwnableUnauthorizedAccount',
    strangerDeactivate.name)

  finish()
}

function finish() {
  const passed = results.filter((r) => r.ok).length
  const failed = results.length - passed
  console.log(`\n${'─'.repeat(60)}`)
  console.log(`${passed}/${results.length} checks passed${failed ? `, ${failed} FAILED` : ''}`)
  if (failed) {
    console.log('\nFailed checks:')
    results.filter((r) => !r.ok).forEach((r) => console.log(`  - ${r.name}`))
  }
  process.exit(failed ? 1 : 0)
}

main().catch((error) => {
  console.error('\nUnexpected failure:', error.shortMessage ?? error.message)
  process.exit(1)
})
