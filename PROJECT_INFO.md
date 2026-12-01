# ProofTrace — Complete Project Information

> On-chain provenance registry for AI-generated and human-created digital content.
> A file is hashed in the browser with SHA-256; only the 32-byte fingerprint and declared provenance are written to an Ethereum smart contract. The original file never leaves the device.

---

## 1. Executive summary

| Item | Detail |
| --- | --- |
| Project name | ProofTrace |
| Repository | `C:/Users/darak/Downloads/blockchain cp/ProofTrace` |
| Upstream | https://github.com/shrishantjadhav/ProofTrace |
| Domain | Blockchain / content provenance / AI authenticity |
| Core idea | Proof-of-existence instead of statistical AI detection |
| Contract | `VerifyAIRegistry` (Solidity 0.8.28, OpenZeppelin `Ownable2Step`) |
| Test coverage | 70 automated tests, all passing |
| Live local address | `0x0165878A594ca255338adfa4d48449f69242Eb8F` (chain 31337) |
| Live Sepolia address | `0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E` (block 12252304, chain 11155111) |
| Sepolia read RPC | `https://ethereum-sepolia-rpc.publicnode.com` (separate from MetaMask's RPC) |
| Local chain | Hardhat node on `127.0.0.1:8545` |
| REST API | `http://localhost:3001` |
| Frontend | `http://localhost:5173` |
| Production preview | `http://localhost:4173` |

---

## 2. Problem and solution

### Problem
- Generative AI produces synthetic media, deepfakes and AI-written text at scale.
- Statistical AI detectors (GPTZero, Turnitin, etc.) produce false positives, are bypassed by paraphrasing, and cannot provide forensic proof.
- Running an AI model on-chain is impossible in practice: the EVM is deterministic and neural-network inference would exceed block gas limits and cost thousands of dollars.
- Storing media files on-chain is prohibitively expensive and violates creator privacy.

### Solution
ProofTrace uses the blockchain as an **immutable provenance registry**:

1. The browser computes SHA-256 over the exact file bytes → a unique 32-byte fingerprint.
2. The creator declares provenance: AI-generated / AI-assisted / human-created, model name, model version, timestamp.
3. A signed transaction calls `register()` on the contract. The original file is never uploaded.
4. Anyone with the file recomputes the hash and calls `getRecord()`; a match proves the bytes are identical and the declaration has not changed.

This is the same architectural pattern as C2PA and Adobe's Content Authenticity Initiative.

---

## 3. Architecture

```
Browser
 ├─ Landing page (live verifier fragment)
 ├─ Login (name → funded demo wallet)  ──┐
 ├─ Dashboard / Register / Verify       │  local demo mode
 ├─ Records / My registrations          │
 └─ Web3 wallet (MetaMask, Sepolia) ────┼── real chain mode
                                        │
                          REST API (:3001) │
                          Express + ethers │
                                        │
                    Hardhat node (:8545) ──┘
                    VerifyAIRegistry.sol
```

**Two modes, one contract:**

| Mode | Chain | Wallet | Who signs |
| --- | --- | --- | --- |
| Local demo (default) | Hardhat EVM, chain 31337 | Deterministic wallets derived from the entered name | Backend test key |
| Web3 wallet | Ethereum Sepolia, chain 11155111 | MetaMask in the browser | The user, on every transaction |

Both execute the same Solidity bytecode with real EVM transactions.

---

## 4. Technology stack

| Layer | Technology |
| --- | --- |
| Blockchain | Ethereum (Solidity 0.8.28), local Hardhat node and Sepolia testnet |
| Smart contract | `VerifyAIRegistry`, OpenZeppelin `Ownable2Step` |
| Contract tooling | Hardhat 3, Hardhat Ignition, Mocha + Chai, TypeScript |
| Frontend | React 19, TypeScript, Vite 8 |
| Styling | Hand-written CSS design system (Tailwind installed but not used in shipped styles) |
| Web3 | Ethers.js v6, MetaMask EIP-1193 for signing, dedicated `JsonRpcProvider` for read-only Sepolia queries, EIP-3085 switching |
| Local API | Node.js, Express 4, token sessions |
| Hashing | Browser Web Crypto API, SHA-256 |
| Design direction | `design-taste-frontend` skill — `product-performs` for landing, `achromatic-ledger` for app screens |

---

## 5. Repository structure

```
ProofTrace/
├── contracts/
│   ├── contracts/VerifyAIRegistry.sol      Solidity source (451 lines)
│   ├── ignition/modules/                   Hardhat Ignition deploy module
│   ├── scripts/                            export-deployment, smoke-test
│   ├── test/VerifyAIRegistry.ts            70 tests
│   ├── hardhat.config.ts                   solc 0.8.28, sepolia network
│   └── package.json                        compile / test / node scripts
├── frontend/
│   ├── src/
│   │   ├── main.tsx                        hash router, auth bootstrap, demo mode
│   │   ├── Landing.tsx                     marketing page + working verifier
│   │   ├── Login.tsx                       name-based sign-in
│   │   ├── Workspace.tsx                   app shell + 6 views
│   │   ├── Web3Panel.tsx                   MetaMask / Sepolia screen
│   │   ├── web3.ts                         EIP-1193/3085, ethers contract helpers
│   │   ├── api.ts                          REST client + SHA-256 helpers
│   │   └── styles.css                      full design system
│   ├── public/images/                      credited archival pictures
│   └── .env.example                        VITE_CONTRACT_ADDRESS
├── backend/
│   ├── server.mjs                          Express REST API + demo seeding
│   ├── deploy.mjs                          local contract deployment
│   ├── deploy-sepolia.mjs                  public testnet deployment
│   └── deployment.json                     active local deployment record
├── scripts/
│   ├── start.mjs                           one-command full-stack startup
│   └── reset.mjs                           restore clean demo state
├── DEPLOY_TO_SEPOLIA.md                    13-step public deployment guide
├── README.md                               quick start + viva notes
└── package.json                            root orchestration scripts
```

---

## 6. Smart contract — `VerifyAIRegistry`

### Data model

| Struct | Fields |
| --- | --- |
| `Record` | creator, category, status, timestamp, promptHash, parentHash, title, model, modelVersion |
| `Report` | fileHash, reporter, reason, resolved |

| Enum | Values |
| --- | --- |
| `Category` | `AI_GENERATED`, `AI_ASSISTED`, `HUMAN_CREATED` |
| `Status` | `Active`, `Disputed`, `Revoked` |

### Write functions

| Function | Access | Purpose |
| --- | --- | --- |
| `register(fileHash, title, category, model, modelVersion, promptHash, parentHash)` | anyone | Seal a new provenance record |
| `reportRecord(fileHash, reason)` | anyone | File a dispute (reason 1–280 bytes) |
| `setStatus(fileHash, status)` | owner | Change record status only |
| `resolveReport(reportId)` | owner | Mark a report resolved |
| `addModel(name)` | owner | Add or reactivate an AI model |
| `deactivateModel(name)` | owner | Block new registrations with a model |
| `renounceOwnership()` | — | Permanently reverts with `RenounceDisabled` |

### Read functions

`getRecord`, `getRecords` (max 50), `exists`, `getCreatorRecords`, `getChildren`, `getStats`, `getModelNames`, `modelUses`, `isModelActive`, `reportCount`, `getReport`, `getReports` (paginated, max 50).

### Events
`Registered`, `StatusChanged`, `ReportFiled`, `ReportResolved`, `ModelAdded`, `ModelDeactivated`.

### Validation rules
- Zero or duplicate file hashes rejected.
- Title must be 1–80 bytes.
- Human-created records must not declare a model; AI records must declare an active model.
- Parent hash must exist, belong to the caller, and not be revoked.
- 21 custom errors cover all invalid states.

### Seeded model registry
`GPT`, `Gemini`, `Claude`, `Stable Diffusion`, `Midjourney`, `Other` — each with active state and on-chain usage count.

### Security
`Ownable2Step` means ownership transfers require acceptance by the new owner. Admin can only change status and resolve reports; creator data cannot be altered by the owner.

---

## 7. Backend API

Base URL: `http://localhost:3001`

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | no | Chain ID, block, contract address |
| GET | `/api/stats` | no | Aggregates, models, report count |
| GET | `/api/models` | no | Model registry with usage |
| GET | `/api/records` | no | All records from `Registered` events |
| GET | `/api/records/mine` | yes | Records for the signed-in wallet |
| GET | `/api/records/:hash` | no | One record by hash |
| POST | `/api/records` | yes | Register content (chain transaction) |
| POST | `/api/verify` | no | Look up a hash |
| GET | `/api/reports` | no | Dispute list |
| POST | `/api/reports` | yes | File a dispute |
| POST | `/api/auth/login` | no | Name → deterministic funded wallet + token |
| GET | `/api/auth/me` | yes | Current user and balance |
| POST | `/api/auth/logout` | yes | Invalidate session |
| POST | `/api/admin/seed` | no | Reload deployment and seed missing records |

**Session model:** a name maps to a deterministic private key derived with `keccak256("verifyai-demo:v1:<name>")`. The deployer funds that wallet with 0.5 test ETH on first use. A UUID token is stored in the browser's `localStorage`.

**Demo data:** 9 curated records (3 AI-generated, 3 AI-assisted, 3 human-created) seeded on first run. Seeding is idempotent by title, so partial failures self-heal.

---

## 8. Frontend

| View | Route | What it does |
| --- | --- | --- |
| Landing | `#/` | Working SHA-256 verifier, three interface fragments, live registry strip, archival images, FAQ, credits |
| Login | `#/login` | Split bronze/dark screen; name creates a wallet |
| Overview | `#/app/overview` | Four balanced cards: registry tree, provenance mix, recent registrations, model usage, chain details |
| Register | `#/app/register` | File upload, hashing, provenance declaration, on-chain summary |
| Verify | `#/app/verify` | File or hash lookup with full record display |
| Records | `#/app/records` | Searchable table of all provenance records |
| My registrations | `#/app/mine` | Same table filtered by connected wallet |
| Settings | `#/app/settings` | Session, chain details, dispute reports, sign out |
| Web3 wallet | `#/app/web3` | MetaMask connect, Sepolia switch, direct contract read/write, Etherscan links |

`?demo=1` auto-signs in as "Ava Chen" for quick demos.

### Design decisions
- **Landing:** direction `product-performs` (seed 1812606383), Schibsted Grotesk, lunar/bronze palette. Idea sentence: *a SHA-256 fingerprint becomes the seal that proves origin*. Live thing: the hero verifier.
- **App screens:** direction `achromatic-ledger` (seed 375707875), Geist, blue-grey ground, `#1d5fbf` used only on data. Signature element: the provenance-mix stacked bar.
- Two credited archival pictures: a 1176 sealed charter (CC0) and a 1912 Petrograd savings-bank passbook (public domain), both Wikimedia Commons, credited in the landing footer.

---

## 9. Commands

```bash
npm install --prefix contracts
npm install --prefix backend
npm install --prefix frontend

npm start              # chain + deploy + API + frontend
npm test               # 70 contract tests
npm run compile        # compile Solidity
npm run build          # production frontend build
npm run reset          # clean 9-record demo state
npm run deploy:sepolia # real testnet deployment (needs env vars)
```

See [`DEPLOY_TO_SEPOLIA.md`](DEPLOY_TO_SEPOLIA.md) for the full public-deployment walkthrough.

---

## 10. Current verified state

| Check | Result |
| --- | --- |
| Hardhat node | responding, chain 31337, block 27 |
| Contract bytecode | 15,512 bytes at active address |
| Owner | `0xf39Fd6e51aad88F6F4ce6ab8827279cfffb92266` |
| Tests | 70 passing |
| Records | 9 (3 / 3 / 3 by category) |
| Reports | 0 |
| API | all 14 endpoints responding |
| Frontend build | passes, 0 lint errors |
| Design gate | 0 FAIL / 0 WARN on landing, dashboard, register and Web3 screens |

---

## 11. Viva questions and answers

**Why not put the AI detection model on-chain?**
The EVM performs deterministic state transitions, not floating-point matrix multiplication. Inference would exceed block gas limits and cost thousands of dollars. Proof-of-existence is the industry-standard alternative: the model runs off-chain, only its output fingerprint is sealed.

**What if one pixel or character changes?**
SHA-256's avalanche effect produces a completely different hash. Verification fails, which proves the content is not byte-identical. Intentional edits are linked to the original with `parentHash`.

**Are files uploaded?**
No. Only the 32-byte hash and declared metadata. Privacy is preserved and gas stays negligible.

**Is this real blockchain?**
Yes. Both modes deploy the same Solidity bytecode to an EVM and write through signed transactions. Local Hardhat is for development; Sepolia is a public Ethereum testnet with MetaMask signing and Etherscan-visible transactions.

**Does it prove the claim is true?**
It proves the signed declaration has not changed since registration. Provenance is a declaration by the creator, not an AI judgment — the same trust model as C2PA.

---

## 12. Known limitations

- The local chain is in-memory: restarting the node loses state. `npm run reset` restores the curated demo.
- Local demo wallets are held by the backend. This is a convenience for classroom demos, not a production custody design.
- Sepolia deployment requires the user's own RPC endpoint and a funded test wallet; no credentials are shipped with the repo.
- The slide line "Tailwind CSS" is stale — the shipped UI uses a custom CSS design system.
- Records are keyed by exact file bytes; a one-byte edit produces a new hash. Lineage is manual through `parentHash`.
- The public static build is **read-only**: it verifies and lists records from Sepolia, but registering requires the MetaMask signer, so it only works in a browser that has the extension.
- The MetaMask signing path has been exercised only through the contract and the API, not through the extension UI — automated browser runs have no wallet installed.

---

## 13. Public deployment

A second, backend-free build ships the same UI as a static site:

```bash
npm run build:public      # frontend/dist, VITE_PUBLIC_MODE=1
```

| Item | Value |
| --- | --- |
| Live URL | https://wbapp-yomcbkirgcfjfqjlogn0zu.apps.workbuddy.host/?sharecode=LCT75ZYPVH |
| Contract | `0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E` (Sepolia, 11155111) |
| RPC used by the browser | `https://ethereum-sepolia-rpc.publicnode.com` |
| Read path | `JsonRpcProvider` → `exists()` / `getRecord()` / `getStats()` — no wallet, no server |
| Write path | MetaMask only (EIP-1193), if installed |

### How `VITE_PUBLIC_MODE` changes behaviour

| Area | Local mode | Public mode |
| --- | --- | --- |
| Landing hero verifier | `POST /api/verify` | `readRecord()` against Sepolia |
| Landing headline stats | `GET /api/stats` | `readStats()` against Sepolia |
| "Get started" | Login screen | On-chain verifier shell (`PublicApp.tsx`) |
| Session bootstrap | token + `GET /api/auth/me` | skipped entirely |

Hosting files included: `frontend/vercel.json`, `frontend/netlify.toml`, `frontend/public/_redirects`. The app uses hash routing, so the rewrite rules are only a safety net for the root document.

