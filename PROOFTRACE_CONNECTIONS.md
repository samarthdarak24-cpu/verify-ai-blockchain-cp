# ProofTrace: required connections and exact order

Use the following sequence to register and verify content successfully.

## 1) Connect MetaMask to the app

1. Install MetaMask in your browser.
2. Create or unlock your wallet.
3. In the ProofTrace app, click the Connect Wallet button.
4. Approve the wallet connection request in MetaMask.

This connects the front-end to your browser wallet so it can read your account and submit blockchain transactions.

## 2) Connect MetaMask to the correct blockchain network

The smart contract is designed for Ethereum Sepolia.

In MetaMask:
- Network: Sepolia Testnet
- RPC URL: your Sepolia RPC endpoint
- Chain ID: 11155111

If you are testing locally instead of on Sepolia, use a local Hardhat network and deploy the contract there first.

## 3) Fund the wallet with Sepolia ETH

You need gas for transactions.

- Get Sepolia ETH from a faucet.
- Make sure the connected wallet has enough ETH for gas costs.

Without ETH, you cannot submit the register transaction.

## 4) Deploy or confirm the smart contract

You need a deployed `VerifyAIRegistry` contract address before the app can register data.

In the contracts project:

```bash
cd contracts
npx hardhat keystore set SEPOLIA_RPC_URL
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
npx hardhat keystore set ETHERSCAN_API_KEY
npx hardhat ignition deploy ignition/modules/VerifyAIRegistry.ts --network sepolia
```

Then export the deployment info:

```bash
npx hardhat run scripts/export-deployment.ts --network sepolia
```

Copy the deployed contract address from the generated deployment file.

## 5) Connect the frontend to the contract address

Set the contract address in the browser app or in your env file.

Option A: In the app UI
- Open Wallet Connection
- Paste the deployed contract address in the Contract address field

Option B: In the frontend env file

```bash
cd frontend
copy .env.example .env
```

Then set:

```env
VITE_CONTRACT_ADDRESS=0xYOUR_DEPLOYED_CONTRACT_ADDRESS
```

## 6) Open the app and load the network state

Run the frontend:

```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0
```

Then open:

```text
http://localhost:5173/
```

The app reads the contract state, model list, and stats from the connected chain.

## 7) Register content in the correct order

1. Go to Register Content.
2. Upload a supported file:
   - PNG
   - JPG/JPEG
   - WEBP
   - PDF
   - TXT
   - MP4
3. The app calculates the SHA-256 hash from the exact file bytes.
4. Enter:
   - content title
   - description (optional, off-chain)
   - category: AI-generated / AI-assisted / Human-created
   - model name (for AI categories)
   - model version
   - optional prompt hash input
5. Review the registration summary.
6. Click Register on blockchain.
7. Confirm the MetaMask transaction.
8. Wait for the transaction to be mined.

After the transaction confirms, the app stores the hash and metadata on-chain.

## 8) Verify content in the correct order

1. Go to Verify Content.
2. Upload the same file again, or paste the exact file hash.
3. Click Verify on-chain.
4. The app reads the contract using that hash.
5. If the content exists, it shows the provenance record:
   - title
   - creator
   - category
   - status
   - model
   - timestamp
   - hash

If no record exists, the app shows a not found message.

## 9) What is actually connected

To register and verify content, the app depends on these connections:

- Browser wallet connection: MetaMask ↔ ProofTrace app
- Wallet to blockchain connection: MetaMask ↔ Sepolia (or local Hardhat)
- Frontend to contract connection: ProofTrace app ↔ deployed `VerifyAIRegistry`
- File hash generation: browser Web Crypto API ↔ uploaded file
- On-chain verification: app ↔ contract read functions

## 10) Quick checklist

Before you register content, confirm all of the following:

- [ ] MetaMask installed and connected
- [ ] Wallet connected in the app
- [ ] Network set to Sepolia (or local Hardhat)
- [ ] Wallet funded with ETH
- [ ] Contract deployed
- [ ] Contract address set in app or `.env`
- [ ] Frontend running locally

After all items are complete, you can register and verify content successfully.
