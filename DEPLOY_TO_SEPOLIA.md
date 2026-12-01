# Deploy ProofTrace to a Real Blockchain (Ethereum Sepolia)

This guide takes you from the local demo to a **real public blockchain**. After finishing, your professor can open the app, connect **MetaMask**, register a file, and see the transaction on **Sepolia Etherscan**.

Sepolia is Ethereum's testnet. It is a real blockchain with real blocks, real gas and real transactions — the ETH is free test ETH, so nothing costs money.

---

## What you will have at the end

| Item | Value |
| --- | --- |
| Network | Ethereum Sepolia, chain ID `11155111` |
| Contract | `VerifyAIRegistry` deployed at a `0x…` address |
| Wallet | MetaMask, funded with free Sepolia ETH |
| Frontend | Web3 wallet mode reading and writing directly to the chain |
| Proof | Transaction links on `sepolia.etherscan.io` |

---

## Deployment already completed for this project

This project has been deployed to Sepolia. Use these values for the live demo:

| Item | Value |
| --- | --- |
| Contract | `0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E` |
| Deployment block | `12252304` |
| Deployer / owner | `0x724502C63131a60474C500CF8AF78C7049D7c14E` |
| Etherscan | https://sepolia.etherscan.io/address/0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E |
| RPC used | `https://ethereum-sepolia-rpc.publicnode.com` |
| Frontend | `frontend/.env` already contains `VITE_CONTRACT_ADDRESS` with the address above |

**Important RPC note:** the originally configured `https://public.1rpc.io/sepolia` answers simple `curl` requests but returns `Remote Error` to ethers.js requests such as `eth_getBlockByNumber`, so a deployment through it fails with `missing response for request`. Use `https://ethereum-sepolia-rpc.publicnode.com` instead — it is a free public Sepolia endpoint and works with ethers.js. `https://rpc.sepolia.org` returned 404 and `https://sepolia.drpc.org` requires a paid plan at the time of deployment.

---

## Troubleshooting: "could not coalesce error, UNKNOWN_ERROR" on contract read

This error is **not** a deployment problem. It was caused by `readRecords()` in the frontend calling:

```
eth_getLogs { fromBlock: "0x0", toBlock: "latest" }
```

Public Sepolia RPCs cap log queries at **50,000 blocks**. Scanning from genesis to block ~12.25M returns:

```json
{ "code": -32701, "message": "exceed maximum block range: 50000" }
```

Ethers.js cannot parse that nonstandard error, so it surfaces as:

```
code: UNKNOWN_ERROR
shortMessage: could not coalesce error
error: { code: -32701, message: "exceed maximum block range: 50000" }
payload.method: eth_getLogs
```

**Fix applied in this repository:**
- Reads now use a dedicated read-only `JsonRpcProvider` (MetaMask's RPC is no longer used for queries).
- Log scans start at the deployment block and run in 45,000-block chunks (`VITE_SEPOLIA_DEPLOY_BLOCK=12252304`).
- The UI now displays the underlying RPC error instead of a generic message.
- MetaMask / `BrowserProvider` is still used for signing transactions.

---

## Troubleshooting: "execution reverted (unknown custom error)" on registration

Ethers.js cannot name a Solidity custom error on its own. It still returns the raw revert data in `error.data`; decoding it gives the real cause. Example from the live contract:

```
data: 0x77caf672d29e08f3a52051803e8625b70f7a323a4a75c56156545e0b2e4b357d1d4391c7
decoded: AlreadyRegistered(0xd29e08f3...d4391c7)
```

Selector `0x77caf672` = `AlreadyRegistered(bytes32 fileHash)`: **that exact file was already sealed**. The dashboard showed 1 record because the file had been registered successfully before. The contract correctly rejects the second attempt.

Other selectors you may see, decoded with the ABI:

| Selector | Error | Cause |
| --- | --- | --- |
| `0x77caf672` | `AlreadyRegistered(hash)` | Hash already on-chain |
| `0xf1ae58d5` | `ZeroHash()` | Empty file hash |
| `0xa5bb9bde` | `EmptyTitle()` | Blank title |
| `0x2ae0bc54` | `TitleTooLong(len)` | Title over 80 **bytes** |
| `0x46c97540` | `AIRecordMustHaveModel()` | AI category with no model |
| `0x97fe5a5f` | `HumanCreatedMustHaveNoModel()` | Human category with a model |
| `0xc16c24bc` | `ModelNotActive(name)` | Model not in the 6 active models |
| `0x...` | `InvalidParent` / `ParentRevoked` / `NotParentCreator` | Bad `parentHash` |

**Fix applied in the frontend:** `describeWeb3Error()` now decodes `error.data` with the ABI, and `register()` runs a preflight `exists(fileHash)` check plus title-byte and category/model validation before gas estimation. No contract change was needed.

Registration is rejected during `eth_estimateGas` — the transaction is **never broadcast** and no gas is spent.

---

## Step 1 — Install MetaMask

1. Go to **https://metamask.io** and install the browser extension.
2. Create a **new wallet** or import one.
3. Write down the 12-word recovery phrase and keep it offline. Never share it.

> Use a **separate test wallet**. Do not use your main wallet for this project.

---

## Step 2 — Show Sepolia in MetaMask

Sepolia is built in, but it may be hidden:

1. Open MetaMask → click the network selector at the top ("Ethereum Mainnet").
2. Click **Show test networks**.
3. Select **Sepolia**.

If it is missing, add it manually:

| Field | Value |
| --- | --- |
| Network name | Sepolia Testnet |
| RPC URL | `https://rpc.sepolia.org` |
| Chain ID | `11155111` |
| Currency symbol | ETH |
| Block explorer | `https://sepolia.etherscan.io` |

The app's **Web3 wallet** screen can also add and switch to this network automatically using EIP-3085.

---

## Step 3 — Get free Sepolia ETH

You need gas to deploy and to register content.

1. Copy your MetaMask test wallet address (`0x…`).
2. Visit one of these faucets:
   - https://sepoliafaucet.com/
   - https://faucets.chain.link/sepolia
   - https://www.alchemy.com/faucets/ethereum-sepolia
3. Paste the address and request test ETH.
4. Wait a few seconds and confirm the balance in MetaMask.

If a faucet asks for GitHub sign-in, use it — it is normal.

---

## Step 4 — Get a Sepolia RPC URL

The deployment script needs a node endpoint to talk to Sepolia.

**Option A — public RPC (fastest, no signup):**
```
https://ethereum-sepolia-rpc.publicnode.com
```
This is the endpoint verified to work with ethers.js for deployment. Avoid `https://public.1rpc.io/sepolia` for deployment — it fails with ethers.js even though basic `curl` calls succeed.

**Option B — Infura (more reliable):**
1. Sign up at https://infura.io
2. Create a project.
3. Copy the Sepolia endpoint: `https://sepolia.infura.io/v3/<YOUR_PROJECT_ID>`

**Option C — Alchemy:**
1. Sign up at https://alchemy.com
2. Create an app on Sepolia.
3. Copy the HTTPS URL.

---

## Step 5 — Export the test wallet private key

In MetaMask:

1. Click the three dots menu → **Account details**.
2. Click **Show private key**.
3. Enter your MetaMask password.
4. Copy the key. It starts with `0x`.

> **Security:** this is a test wallet with free ETH. Never put a real wallet's key in a terminal or a file. Never commit it to GitHub.

---

## Step 6 — Set the two environment variables

Open a terminal in the project folder:

```bash
cd "C:/Users/darak/Downloads/blockchain cp/ProofTrace"
```

Set the variables **in that same terminal session**:

```bash
export SEPOLIA_RPC_URL="https://sepolia.infura.io/v3/YOUR_PROJECT_ID"
export SEPOLIA_PRIVATE_KEY="0xYOUR_TEST_WALLET_PRIVATE_KEY"
```

If you use the public RPC instead:

```bash
export SEPOLIA_RPC_URL="https://ethereum-sepolia-rpc.publicnode.com"
export SEPOLIA_PRIVATE_KEY="0xYOUR_TEST_WALLET_PRIVATE_KEY"
```

Check they are set:

```bash
echo $SEPOLIA_RPC_URL
```

If you open a new terminal, set them again.

---

## Step 7 — Compile the contract

```bash
npm run compile
```

You must see the compiled artifact at:

```
contracts/artifacts/contracts/VerifyAIRegistry.sol/VerifyAIRegistry.json
```

Run the tests too, so you can tell the professor the contract is verified:

```bash
npm test
```
Expected: **70 passing**.

---

## Step 8 — Deploy to Sepolia

```bash
npm run deploy:sepolia
```

Expected output:

```
Deployer: 0xYourTestWalletAddress
Balance:  0.05 ETH

VerifyAIRegistry deployed to Sepolia at 0x1234...abcd
Block: 7654321
Explorer: https://sepolia.etherscan.io/address/0x1234...abcd
```

If it fails:

| Error | Fix |
| --- | --- |
| `Sepolia deployment needs two environment variables` | Repeat Step 6 in the same terminal |
| `insufficient funds for gas` | Repeat Step 3, wait for the faucet |
| `nonce has already been used` | Wait 10 seconds and retry |
| `network / getaddrinfo` | Check the RPC URL; try `https://rpc.sepolia.org` |

The address is saved in `backend/deployment-sepolia.json`.

---

## Step 9 — Confirm the contract on Etherscan

1. Open the **Explorer** link printed by the deploy command.
2. You should see the contract with **15,512 bytes** of bytecode.
3. Click **Contract → Read Contract** and try `getModelNames()`. You should see GPT, Gemini, Claude, Stable Diffusion, Midjourney, Other.

---

## Step 10 — Connect the frontend to the real contract

Start the app if it is not running:

```bash
npm start
```

Then:

1. Open **http://localhost:5173/?demo=1#/app/web3**
2. Click **Connect MetaMask** and approve.
3. Click **Switch to Sepolia** if the chain ID is not `11155111`.
4. Paste the deployed address into **VerifyAIRegistry address**.
5. Click **Read contract on-chain**.

You will see the real record count (0 for a fresh deployment) and block number loaded directly from Sepolia.

**Alternative — set the address through the environment:**

```bash
cd frontend
cp .env.example .env
```

Edit `frontend/.env`:

```
VITE_CONTRACT_ADDRESS=0xYOUR_DEPLOYED_ADDRESS
```

Restart the dev server after changing `.env`.

---

## Step 11 — Register content with MetaMask (live demo)

1. In **Web3 wallet → Register through MetaMask**, choose a small image or text file.
2. The browser computes its SHA-256 hash locally.
3. Enter a title, choose a category and model (AI-generated needs a model).
4. Click **Sign & register on Sepolia**.
5. **MetaMask opens** — review the gas fee and click **Confirm**.
6. Wait for the transaction to be mined.
7. The app prints a transaction link. Click it to show the professor the transaction on Etherscan.

---

## Step 12 — Verify the content

1. Upload the **same file** again in **Verify on-chain** (or paste its hash).
2. Click **Check registry**.
3. The record appears with the creator address, category, status and timestamp.
4. Now modify the file by one character or one pixel and verify again — the hash changes and the record is **not found**. That is the tamper-detection demonstration.

---

## Step 13 — What to say to your professor

**"Is this a real blockchain?"**
"Yes. The contract is deployed on Ethereum Sepolia, a public testnet. The transaction is signed by MetaMask and visible on Sepolia Etherscan. We also run the same contract on a local Hardhat EVM for fast development."

**"Why not run AI detection on-chain?"**
"The EVM is deterministic and cannot do floating-point neural-network inference within block gas limits. We use proof-of-existence: SHA-256 is computed off-chain, and only the 32-byte fingerprint is sealed on-chain. This follows the C2PA / Adobe Content Authenticity model."

**"Are files uploaded?"**
"No. Only the hash and declared metadata. Privacy is preserved and gas stays low."

**"What if one pixel changes?"**
"SHA-256's avalanche effect gives a completely different hash, so verification fails. Intentional edits can be linked to the original using `parentHash`."

---

## Optional — deploy with Hardhat Ignition instead

The repository also has the original Hardhat deployment path:

```bash
cd contracts
npx hardhat keystore set SEPOLIA_RPC_URL
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
npx hardhat keystore set ETHERSCAN_API_KEY
npx hardhat ignition deploy ignition/modules/VerifyAIRegistry.ts --network sepolia
npx hardhat run scripts/export-deployment.ts --network sepolia
```

The address appears in `contracts/deployment/sepolia.json`. Both methods deploy the same contract.

---

## Security checklist

- [ ] Using a test wallet, not a main wallet
- [ ] Private key never committed to Git
- [ ] `.env` files are git-ignored
- [ ] Only free test ETH used
- [ ] MetaMask disconnected after the demo (optional)

---

## Quick command reference

```bash
npm start              # start everything locally
npm test               # 70 contract tests
npm run compile        # compile Solidity
npm run deploy:sepolia # deploy to real testnet (needs env vars)
npm run reset          # restore clean local demo state
```

App: http://localhost:5173/
Web3 wallet mode: http://localhost:5173/?demo=1#/app/web3
Sepolia explorer: https://sepolia.etherscan.io
