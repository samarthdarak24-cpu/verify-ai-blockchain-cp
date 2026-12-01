import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const isWindows = process.platform === 'win32'
const setupOnly = process.argv.includes('--setup-only')

const children = []
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function runOnce(label, command, args, cwd) {
  return new Promise((resolve, reject) => {
    console.log(`\n> ${label}`)
    const child = spawn(command, args, { cwd, stdio: 'inherit', shell: isWindows })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exited with ${code}`))))
    child.on('error', reject)
  })
}

function runForever(label, command, args, cwd) {
  console.log(`\n> ${label}`)
  const child = spawn(command, args, { cwd, stdio: 'inherit', shell: isWindows })
  children.push(child)
  child.on('exit', (code) => {
    if (code && code !== 0) console.error(`${label} stopped with code ${code}`)
  })
  return child
}

async function ensureDeps(folder) {
  if (existsSync(path.join(root, folder, 'node_modules'))) return
  await runOnce(`install ${folder} dependencies`, 'npm', ['install'], path.join(root, folder))
}

async function isUp(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) })
    return response.ok || response.status > 0
  } catch {
    return false
  }
}

async function waitFor(url, label, attempts = 60) {
  for (let i = 0; i < attempts; i += 1) {
    if (await isUp(url)) return true
    await sleep(1000)
  }
  throw new Error(`${label} did not become ready at ${url}`)
}

async function main() {
  console.log('ProofTrace — bringing up the full stack')
  await ensureDeps('contracts')
  await ensureDeps('frontend')
  await ensureDeps('backend')
  if (setupOnly) {
    console.log('\nDependencies are installed. Run `npm start` to launch everything.')
    return
  }

  await runOnce('compile contracts', 'npm', ['run', 'compile'], path.join(root, 'contracts'))

  const chainUrl = 'http://127.0.0.1:8545'
  if (!(await isUp(chainUrl))) {
    runForever('local blockchain (port 8545)', 'npx', ['hardhat', 'node', '--port', '8545'], path.join(root, 'contracts'))
    await waitFor(chainUrl, 'Blockchain')
  } else {
    console.log('\n> blockchain already running')
  }

  await runOnce('deploy VerifyAIRegistry', 'npm', ['run', 'deploy'], path.join(root, 'backend'))

  const apiUrl = 'http://localhost:3001/api/health'
  if (!(await isUp(apiUrl))) {
    runForever('REST API (port 3001)', 'npm', ['start'], path.join(root, 'backend'))
    await waitFor(apiUrl, 'REST API')
  } else {
    console.log('\n> REST API already running')
  }

  const webUrl = 'http://localhost:5173/'
  if (!(await isUp(webUrl))) {
    runForever('frontend (port 5173)', 'npm', ['run', 'dev', '--', '--host', '0.0.0.0'], path.join(root, 'frontend'))
    await waitFor(webUrl, 'Frontend')
  } else {
    console.log('\n> frontend already running')
  }

  console.log('\n────────────────────────────────────────────')
  console.log('ProofTrace is ready')
  console.log('  App      http://localhost:5173/')
  console.log('  Demo     http://localhost:5173/?demo=1#/app')
  console.log('  API      http://localhost:3001/api/health')
  console.log('  Chain    http://127.0.0.1:8545  (chain 31337)')
  console.log('  Stop     Ctrl+C')
  console.log('────────────────────────────────────────────')
}

function shutdown() {
  console.log('\nStopping ProofTrace services…')
  for (const child of children) child.kill('SIGTERM')
  setTimeout(() => process.exit(0), 500)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

main().catch((error) => {
  console.error(`\nStartup failed: ${error.message}`)
  shutdown()
  process.exitCode = 1
})
