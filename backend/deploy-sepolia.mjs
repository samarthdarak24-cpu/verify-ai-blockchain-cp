import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { JsonRpcProvider, Wallet, ContractFactory } from 'ethers'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const artifactPath = path.join(root, 'contracts', 'artifacts', 'contracts', 'VerifyAIRegistry.sol', 'VerifyAIRegistry.json')
const outputPath = path.join(here, 'deployment-sepolia.json')

const rpc = process.env.SEPOLIA_RPC_URL
const key = process.env.SEPOLIA_PRIVATE_KEY

if (!rpc || !key) {
  console.error('Sepolia deployment needs two environment variables:\n')
  console.error('  SEPOLIA_RPC_URL       https://sepolia.infura.io/v3/<project-id>')
  console.error('  SEPOLIA_PRIVATE_KEY   0x<private key of a funded Sepolia wallet>\n')
  console.error('Set them in the shell you run this command from:')
  console.error('  export SEPOLIA_RPC_URL="https://sepolia.infura.io/v3/<project-id>"')
  console.error('  export SEPOLIA_PRIVATE_KEY="0x<your-test-wallet-key>"\n')
  console.error('Get free test ETH from a Sepolia faucet before deploying.')
  process.exit(1)
}

async function main() {
  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'))
  // Pin the network so ethers does not depend on the endpoint's network-detection
  // response, which some public RPCs answer inconsistently.
  const provider = new JsonRpcProvider(rpc, 11155111, { staticNetwork: true })
  const wallet = new Wallet(key, provider)
  const balance = await provider.getBalance(wallet.address)
  console.log(`Deployer: ${wallet.address}`)
  console.log(`Balance:  ${(Number(balance) / 1e18).toFixed(4)} ETH`)

  const factory = new ContractFactory(artifact.abi, artifact.bytecode, wallet)
  const contract = await factory.deploy(wallet.address)
  const receipt = await contract.deploymentTransaction().wait()
  const address = await contract.getAddress()

  const result = {
    address,
    deployer: wallet.address,
    blockNumber: receipt.blockNumber,
    chainId: 11155111,
    network: 'sepolia',
    deployedAt: new Date().toISOString(),
    explorer: `https://sepolia.etherscan.io/address/${address}`,
  }
  fs.writeFileSync(outputPath, JSON.stringify(result, null, 2) + '\n')

  console.log(`\nVerifyAIRegistry deployed to Sepolia at ${address}`)
  console.log(`Block: ${receipt.blockNumber}`)
  console.log(`Explorer: ${result.explorer}`)
  console.log(`\nPaste ${address} into the Web3 wallet screen in the app.`)
}

main().catch((error) => {
  console.error(`\nDeployment failed: ${error.shortMessage ?? error.message}`)
  process.exitCode = 1
})
