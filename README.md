# VerifyAI

> **Full project documentation:** see [`PROJECT_INFO.md`](PROJECT_INFO.md) — architecture, contract reference, API endpoints, frontend screens, verified state and viva answers.

On-chain provenance registry for AI-generated and human-created digital content. The browser hashes a file with SHA-256, and the fingerprint plus declared provenance is written to a Solidity contract on Ethereum. The original file never leaves the device.

## What runs here

There are **two ways to use the app**, and it is important to know which one a demo is showing:

| Mode | Chain | Wallet | How transactions are signed |
| --- | --- | --- | --- |
| **Local demo** (default) | Hardhat node on `127.0.0.1:8545`, chain 31337 | Server-held demo wallets created from your name | Backend signs with a local key |
| **Web3 wallet** | Ethereum Sepolia, chain 11155111 | **MetaMask in your browser** | You approve every transaction in MetaMask |

Both modes execute the **same Solidity contract** with real EVM transactions. The Web3 wallet screen in the app is the one that matches the "MetaMask + Ethereum" architecture slide.

## Quick start

```bash
npm install --prefix contracts
npm install --prefix backend
npm install --prefix frontend

npm start          # chain + deploy + API + frontend, all in one command
npm test           # 70 Solidity/TypeScript contract tests
npm run reset      # restore a clean 9-record demo state
```

Open http://localhost:5173/ and use `?demo=1#/app` to enter the dashboard directly.

## Deploying to Sepolia for a live demo

> **Full step-by-step guide with screenshots-level detail, faucet links, troubleshooting and viva answers:** see [`DEPLOY_TO_SEPOLIA.md`](DEPLOY_TO_SEPOLIA.md).

1. Get a Sepolia RPC endpoint (Infura, Alchemy, or `https://rpc.sepolia.org`) and fund a wallet with free test ETH from a Sepolia faucet.
2. Export the credentials:

```bash
export SEPOLIA_RPC_URL="https://sepolia.infura.io/v3/<project-id>"
export SEPOLIA_PRIVATE_KEY="0x<your-test-wallet-key>"
```

3. Deploy and copy the address:

```bash
npm run deploy:sepolia
```

4. In the app, open **Web3 wallet**, connect MetaMask, switch to Sepolia, paste the address, and click **Read contract on-chain**. Registration now opens MetaMask for signature and appears on [Sepolia Etherscan](https://sepolia.etherscan.io).

Do **not** use a wallet holding real funds, and never commit a private key.

## Technology stack

| Layer | Technology |
| --- | --- |
| Blockchain | Ethereum (Solidity 0.8.28), local Hardhat node and Sepolia testnet |
| Smart contract | `VerifyAIRegistry`, OpenZeppelin `Ownable2Step` |
| Tooling | Hardhat 3, Hardhat Ignition, Mocha + Chai (70 tests) |
| Frontend | React 19, TypeScript, Vite, custom CSS design system |
| Web3 | Ethers.js v6, MetaMask (EIP-1193), Sepolia switching (EIP-3085) |
| API (local demo only) | Node.js + Express, token sessions |
| Hashing | Browser Web Crypto API, SHA-256, 32-byte fingerprint |

> The slide that lists **Tailwind CSS** describes the earlier version of the UI. The current interface uses a hand-written CSS design system; Tailwind remains installed but is not used in the shipped styles. Update that slide line before presenting.

## Contract behaviour

- `register()` validates category/model rules, stores only a 32-byte hash and metadata, and emits `Registered`.
- `getRecord()`, `getRecords()`, `getStats()` expose provenance for verification.
- `parentHash` links edits and remixes back to an original.
- `reportRecord()` lets any address file a dispute; only the owner can resolve it.
- Files are never uploaded. Changing one byte produces a completely different hash.

## Viva talking points

**Why not run the AI detector on-chain?** EVM contracts are deterministic state machines, not floating-point matrix processors. Neural-network inference would exceed block gas limits and cost thousands of dollars per call. This project uses the industry-standard proof-of-existence pattern: the model runs off-chain, only its output fingerprint is sealed on-chain.

**Is this "real" blockchain?** Yes. Both modes deploy the same Solidity bytecode to an EVM and write state through signed transactions. The local chain is for fast demos; the Web3 wallet mode points at Sepolia, a public Ethereum testnet, with MetaMask signing.

**What happens if one pixel changes?** SHA-256's avalanche effect makes the hash completely different, so verification fails — which is the point: it proves exact authenticity. Intentional edits are linked with `parentHash`.

**Are files uploaded?** No. Only the 32-byte hash and declared metadata are stored, which keeps gas low and preserves privacy.

**Does this guarantee the claim is true?** It guarantees the claim has not changed since the creator signed it. Provenance is a declaration, not an AI judgment — the same model as C2PA and Adobe's Content Authenticity Initiative.

## Repository layout

```
contracts/   Solidity source, Ignition module, 70 tests, Hardhat config
frontend/    React app, Web3 wallet screen, CSS design system
backend/     Express API, local deployment, demo seeding, Sepolia deploy script
scripts/     One-command start and reset
assets/      Credited archival images used on the landing page
```
