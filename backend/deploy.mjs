import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { JsonRpcProvider, Wallet, ContractFactory } from 'ethers'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const artifactPath = path.join(root, 'contracts', 'artifacts', 'contracts', 'VerifyAIRegistry.sol', 'VerifyAIRegistry.json')
const deploymentPath = path.join(here, 'deployment.json')

const RPC = process.env.RPC_URL ?? 'http://127.0.0.1:8545'
const DEPLOYER_KEY = process.env.DEPLOYER_KEY ?? '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'

async function main() {
  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'))
  const provider = new JsonRpcProvider(RPC)
  const deployer = new Wallet(DEPLOYER_KEY, provider)

  const force = process.argv.includes('--force')
  const existing = JSON.parse(fs.readFileSync(deploymentPath, 'utf8'))
  if (existing.address && !force) {
    const code = await provider.getCode(existing.address)
    if (code !== '0x') {
      console.log(`Already deployed: ${existing.address}`)
      return
    }
  }

  const factory = new ContractFactory(artifact.abi, artifact.bytecode, deployer)
  const contract = await factory.deploy(deployer.address)
  const receipt = await contract.deploymentTransaction().wait()

  const result = {
    address: await contract.getAddress(),
    deployer: deployer.address,
    blockNumber: receipt.blockNumber,
    chainId: Number((await provider.getNetwork()).chainId),
    deployedAt: new Date().toISOString(),
  }
  fs.writeFileSync(deploymentPath, JSON.stringify(result, null, 2) + '\n')
  console.log(`Deployed VerifyAIRegistry at ${result.address} (block ${result.blockNumber})`)
}

main().catch((error) => {
  console.error('Deployment failed:', error.message)
  process.exitCode = 1
})
