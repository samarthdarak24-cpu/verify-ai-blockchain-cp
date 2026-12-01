import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const api = process.env.API_URL ?? 'http://localhost:3001'

function runOnce(label, command, args, cwd) {
  return new Promise((resolve, reject) => {
    console.log(`\n> ${label}`)
    const child = spawn(command, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exited with ${code}`))))
    child.on('error', reject)
  })
}

async function main() {
  console.log('Resetting ProofTrace to a clean demo state')
  console.log('A fresh registry contract is deployed; the API reloads its address automatically.')

  await runOnce('deploy fresh VerifyAIRegistry', 'npm', ['run', 'deploy', '--', '--force'], path.join(root, 'backend'))

  const response = await fetch(`${api}/api/admin/seed`, { method: 'POST' })
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error ?? 'Seeding failed')
  console.log(`\n> seeded ${payload.stats.total} records, ${payload.stats.reportCount} reports`)
  console.log(`> contract ${payload.stats.contract}, block ${payload.stats.blockNumber}`)
  console.log('\nClean demo state restored.')
}

main().catch((error) => {
  console.error(`\nReset failed: ${error.message}`)
  process.exitCode = 1
})
