# ProofTrace — Blockchain Verification Checklist

A step-by-step, executable checklist for proving that **every blockchain claim in this project is real**.

Use it in three ways:

| Use | How |
| --- | --- |
| Self-check before submission | Work top to bottom, tick the boxes |
| Live viva / demo | Parts B → C → D → F are the demo script |
| Examiner hands-on proof | Hand them Part B: one command, 33 independent on-chain checks |

Every command below is copy-pasteable and was run against the current deployments. Expected outputs are the real ones, not illustrations.

---

## 0. What is already deployed

### Local Hardhat chain (development + classroom demo)

| Item | Value |
| --- | --- |
| Chain ID | `31337` |
| RPC | `http://127.0.0.1:8545` |
| Contract | `0x5FbDB2315678afecb367f032d93F642f64180aa3` |
| Deployed in block | `1` |
| Deployer / owner | `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` |
| Seeded records | 9 (re-created on every `npm start`) |

### Ethereum Sepolia testnet (public, permanent)

| Item | Value |
| --- | --- |
| Chain ID | `11155111` |
| Contract | `0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E` |
| Deployed in block | `12,252,304` |
| Deployer / owner | `0x724502C63131a60474C500CF8AF78C7049D7c14E` |
| Deployed bytecode | 15,512 bytes |
| Records | 1 — *"First Sepolia Registration"*, block `12,252,441` |
| Registration tx | [`0x369a1953…a1e35`](https://sepolia.etherscan.io/tx/0x369a19536431358a7d44749ec9c76cfb3d384215432684eff221e953f68a1e35) |
| Record hash | `0xd29e08f3a52051803e8625b70f7a323a4a75c56156545e0b2e4b357d1d4391c7` |
| Explorer | [sepolia.etherscan.io/address/0x27b4…799E](https://sepolia.etherscan.io/address/0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E) |
| Public site | https://wbapp-yomcbkirgcfjfqjlogn0zu.apps.workbuddy.host/?sharecode=LCT75ZYPVH |

### The contract surface (23 functions, 8 events, 23 custom errors)

```
register(bytes32,string,uint8,string,string,bytes32,bytes32)
setStatus(bytes32,uint8)          reportRecord(bytes32,string)      resolveReport(uint256)
addModel(string)                  deactivateModel(string)
transferOwnership(address)        acceptOwnership()                 renounceOwnership()
exists(bytes32)                   getRecord(bytes32)                getRecords(bytes32[])
getChildren(bytes32)              getCreatorRecords(address)        getStats()
getModelNames()                   isModelActive(string)             modelUses(string)
getReport(uint256)                getReports(uint256,uint256)       reportCount()
owner()                           pendingOwner()

Events   Registered, StatusChanged, ReportFiled, ReportResolved,
         ModelAdded, ModelDeactivated, OwnershipTransferStarted, OwnershipTransferred
```

---

## Before you start

```bash
node --version        # expect v20 or newer
npm start             # chain + deploy + API + frontend, one command
```

Wait for this banner, then leave the terminal open:

```
ProofTrace is ready
  App      http://localhost:5173/
  Demo     http://localhost:5173/?demo=1#/app
  API      http://localhost:3001/api/health
  Chain    http://127.0.0.1:8545  (chain 31337)
```

- [ ] `curl -s http://localhost:3001/api/health` returns `{"ok":true,...}`

> **Note:** the local chain is in-memory. Restarting `npm start` wipes it and reseeds the 9 demo records. That is expected, not a bug.

---

# Part A — Smart contract (the source of truth)

## A1. Read the contract

Open `contracts/contracts/VerifyAIRegistry.sol` (451 lines). Know these five things before the viva:

| What | Where | Why it matters |
| --- | --- | --- |
| `mapping(bytes32 => Record) private _records` | state section | The registry is keyed by the file's SHA-256 |
| `register(...)` validation block | ~line 120 | All 8 rejection rules live in one place |
| `Record` struct | top of file | Only 9 fields — no file bytes, no personal data |
| `Ownable2Step` inheritance | `constructor` | Two-step ownership transfer, `renounceOwnership` disabled |
| 23 `error` declarations | bottom of file | Every failure is a typed custom error, not a string |

- [ ] You can name the 9 struct fields from memory: `creator, category, status, timestamp, promptHash, parentHash, title, model, modelVersion`
- [ ] You can explain why `fileHash` is **not** in the struct (it is the mapping key)

## A2. Compile

```bash
npm run compile
```

Expected: `Compiled 1 Solidity file successfully` (or `No contracts to compile` if already built).

- [ ] No errors, no warnings

## A3. Run the test suite

```bash
npm test
```

Expected tail:

```
  70 passing (2s)
```

- [ ] **70 passing**, 0 failing
- [ ] Note the groups: registration validation, status transitions, disputes, lineage (`parentHash`), pagination, ownership, events

## A4. Confirm the ABI surface

```bash
node -e "const a=require('./contracts/artifacts/contracts/VerifyAIRegistry.sol/VerifyAIRegistry.json');console.log('fns',a.abi.filter(x=>x.type==='function').length,'events',a.abi.filter(x=>x.type==='event').length,'errors',a.abi.filter(x=>x.type==='error').length)"
```

Expected: `fns 23 events 8 errors 23`

- [ ] Matches the table in section 0

---

# Part B — Is it actually deployed on a chain?

## B1. One command, 33 independent on-chain checks

This is the fastest possible proof. It is **read-only** — no private key, no state change.

```bash
npm run verify:chain            # local chain
npm run verify:chain:sepolia    # live Sepolia
```

Real output against Sepolia (the block number advances roughly every 12 s, so yours will be higher):

```
ProofTrace — on-chain verification
Network   Ethereum Sepolia
RPC       https://ethereum-sepolia-rpc.publicnode.com
Registry  0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E

1. Connectivity and deployment
  PASS  RPC is reachable  — https://ethereum-sepolia-rpc.publicnode.com
  PASS  Chain ID matches the deployment  — rpc=11155111 deployment=11155111
  PASS  Contract bytecode is deployed  — 15,512 bytes at 0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E
  PASS  Latest block is readable  — block 12,252,701
...
33/33 checks passed
```

What it proves, grouped:

| Group | Claim being tested |
| --- | --- |
| 1. Connectivity | The RPC is live, the chain ID matches the deployment file, and **real bytecode** (15,512 bytes) sits at the address |
| 2. Ownership | `owner()` returns the deployer; `Ownable2Step` state is consistent |
| 3. Statistics | `getStats()` is readable **and internally consistent** — categories sum to total, statuses sum to total |
| 4. Models | The allow-list is seeded and every model answers `isModelActive()` / `modelUses()` |
| 5. Disputes | `reportCount()` / `getReports()` / `getReport()` decode correctly |
| 6. Events → records | `Registered` logs are queryable in chunks, `getRecords()` preserves input order, `exists()` agrees with the logs, enum decoding works, and **the AI/human model invariants hold for every record** |
| 7. Negative control | An unregistered hash returns `exists() == false` and `getRecord()` reverts with `RecordNotFound` |
| 8. ABI shape | 23 / 8 / 23, and `register()` takes 7 parameters |
| 9. Access control | A stranger address is rejected on every admin function (`OwnableUnauthorizedAccount`), the **owner is accepted**, and `renounceOwnership()` reverts with `RenounceDisabled` |

- [ ] Local: `33/33 checks passed`
- [ ] Sepolia: `33/33 checks passed`
- [ ] Screenshot both runs

> **Group 7 and group 9 are the ones that matter.** A registry that says "yes" to everything is worthless, and an access-control test that only checks "stranger is rejected" is weak — it would also pass if the function simply always reverted. Group 9 therefore also proves the **owner succeeds**, which is what makes the rejection meaningful.

> All access-control probes use `eth_call` with a `from` address, so they are **simulated and discarded** — nothing is signed and no state changes.

## B2. Manual cross-check — bytecode exists

```bash
curl -s -X POST https://ethereum-sepolia-rpc.publicnode.com \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"eth_getCode","params":["0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E","latest"]}' \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const r=JSON.parse(s).result;console.log('bytes:',(r.length-2)/2)})"
```

Expected: `bytes: 15512`

- [ ] Matches the 15,512 bytes reported by the checker

## B3. Manual cross-check — call the contract by hand

```bash
curl -s -X POST https://ethereum-sepolia-rpc.publicnode.com \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":"0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E","data":"0xc59d4847"},"latest"]}'
```

`0xc59d4847` is the 4-byte selector for `getStats()` (derive it yourself with `Interface.getFunction('getStats').selector`).

Expected: a `0x`-prefixed hex blob whose first 32-byte word is `…0001` — that is `total = 1`, matching the single Sepolia record.

- [ ] Returns data, not `0x` and not an error
- [ ] The first word decodes to `1`

> In the viva this is the strongest move: you are calling the contract with raw JSON-RPC, no library, no frontend. It is the same thing MetaMask and Etherscan do.

---

# Part C — The write path (real transactions)

## C1. Register a new record through the API

```bash
TOKEN=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' -d '{"name":"Viva Demo"}' \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).token))")

HASH="0x$(node -e "const c=require('crypto');console.log(c.createHash('sha256').update('viva-demo-'+Date.now()).digest('hex'))")"

curl -s -X POST http://localhost:3001/api/records \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"fileHash\":\"$HASH\",\"title\":\"Viva demo record\",\"category\":\"AI_GENERATED\",\"model\":\"Claude\",\"modelVersion\":\"v4.5\",\"promptHash\":\"\"}" \
  -w '\nstatus=%{http_code}\n'
```

Expected:

```json
{"fileHash":"0x…","txHash":"0x…","blockNumber":17,"record":{…}}
status=201
```

- [ ] `status=201`
- [ ] A real `txHash` is returned
- [ ] `blockNumber` is higher than the previous block

## C2. Confirm the record is readable back

```bash
curl -s -X POST http://localhost:3001/api/verify \
  -H 'Content-Type: application/json' -d "{\"hash\":\"$HASH\"}"
```

- [ ] Returns the same record, `statusLabel: "Active"`

## C3. Duplicate protection

Run the exact same `POST /api/records` again with the same `$HASH`.

Expected:

```json
{"error":"This file hash already has a provenance record.","code":"AlreadyRegistered","args":["0x…"]}
status=409
```

- [ ] `status=409` (not 500)
- [ ] `code` is `AlreadyRegistered`
- [ ] The message is human-readable, not "unknown custom error"

> This is a real bug that was found and fixed. Before, the API returned a bare `500` because ethers only reports the 4-byte selector. The fix decodes the selector through the contract ABI.

## C4. Validation matrix — every rejection rule

There are **three different gates**, and knowing which one fires is what makes this answer credible. Run each case with the `$TOKEN` and `$HASH` from C1.

### Gate 1 — API input guards (HTTP `400`, the chain is never touched)

| Attempt | Response |
| --- | --- |
| `fileHash` not 32 bytes of hex | `400` — "A valid SHA-256 file hash is required." |
| `title = ""` | `400` — "A title is required." |
| `category: "AI_GENERATED"` with no `model` | `400` — "AI categories require a model." |
| `category` not one of the three | `400` — "Select a valid category." |

### Gate 2 — contract rejections, surfaced as HTTP `409` with a decoded `code`

| Attempt | `code` | Message |
| --- | --- | --- |
| Same `fileHash` twice | `AlreadyRegistered` | This file hash already has a provenance record. |
| `fileHash = 0x000…000` | `ZeroHash` | The file hash cannot be all zeroes. |
| Title over 80 **UTF-8 bytes** | `TitleTooLong` | The title must be 80 UTF-8 bytes or fewer. *(args: the actual byte count)* |
| Model not on the allow-list | `ModelNotActive` | That model is not active in the registry. |
| `parentHash` pointing nowhere | `InvalidParent` | The parent hash does not point to an existing record. |
| `parentHash` of another wallet's record | `NotParentCreator` | Only the parent record creator can derive from it. |
| `parentHash` of a revoked record | `ParentRevoked` | The parent record has been revoked. |

Verified responses (real):

```
zero hash      → 409 {"code":"ZeroHash","error":"The file hash cannot be all zeroes."}
title 90 bytes → 409 {"code":"TitleTooLong","error":"The title must be 80 UTF-8 bytes or fewer.","args":["90"]}
bad model      → 409 {"code":"ModelNotActive","error":"That model is not active in the registry."}
bad parent     → 409 {"code":"InvalidParent","error":"The parent hash does not point to an existing record."}
```

> The title test is worth doing with **Chinese or emoji characters**: 30 characters of `字` is 90 bytes, which fails, while 30 Latin characters is 30 bytes, which passes. That is why the contract checks `bytes(title).length` and not `title.length`.

### Gate 3 — rules the API normalises instead of rejecting

`HUMAN_CREATED` **with** a model returns **`201`**, not an error: the API strips the model before calling the contract (`category === 'HUMAN_CREATED' ? '' : model`). So the contract rule `HumanCreatedMustHaveNoModel` is unreachable through the HTTP API — it only fires if you call the contract directly.

Prove those contract-only rules from the suite:

```bash
npm --prefix contracts run test -- --grep "HumanCreated|parent|Parent"
```

Expected — `5 passing`:

```
√ reverts with HumanCreatedMustHaveNoModel for HUMAN_CREATED with model
√ reverts with InvalidParent when parent hash does not exist
√ reverts with NotParentCreator when a different wallet tries to edit
√ reverts with ParentRevoked when parent is Revoked
√ edit can have a different category than its parent
```

- [ ] Gate 1 returns `400` for all four input problems
- [ ] Gate 2 returns `409` with the right `code` for all seven contract rules
- [ ] You can explain why `HUMAN_CREATED` + model succeeds over HTTP (API normalises it)
- [ ] `5 passing` on the lineage/human-created grep

## C5. Dispute flow (report → status → resolve)

**Read this first — the three actions are separate, and that is deliberate:**

| Action | Who | What it changes |
| --- | --- | --- |
| `reportRecord(hash, reason)` | **anyone** | Appends a `Report` with `resolved = false`, emits `ReportFiled`. **Does not touch the record's status.** |
| `setStatus(hash, status)` | **owner only** | Moves the record `Active → Disputed → Revoked`, emits `StatusChanged` |
| `resolveReport(id)` | **owner only** | Marks the report `resolved = true`, emits `ReportResolved`. Does not change status either. |

So filing a dispute is open to everyone, but it cannot by itself change what the registry says about a record — only the owner can do that. That separation is the trust design.

### Step 1 — file a report (open to anyone)

```bash
curl -s -X POST http://localhost:3001/api/reports \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"fileHash\":\"$HASH\",\"reason\":\"Claimed authorship is disputed\"}" \
  -w '\nstatus=%{http_code}\n'
```

Expected: `{"ok":true,"txHash":"0x…"}` with `status=201`.

- [ ] Report created, `txHash` returned
- [ ] `GET /api/reports` lists it with `resolved: false`
- [ ] The record's `statusLabel` is **still `Active`** — filing alone changes nothing

### Step 2 — owner moves the record to Disputed

There is no HTTP endpoint for this: it is an owner-only contract call, which is the point.

```bash
npm --prefix contracts run test -- --grep "status|Status"
```

Expected — `9 passing`, including:

```
√ owner can change status and event is emitted
√ non-owner cannot call setStatus
√ status counters stay correct after status change
√ admin cannot alter creator data via setStatus
√ after acceptOwnership: new owner can setStatus, old owner cannot
√ emits StatusChanged with correct args
√ setStatus to the same value causes no counter change and no event
```

- [ ] `9 passing`
- [ ] You can state: only the owner can flip a status, `setStatus` cannot rewrite creator data, and a no-op change emits nothing

### Step 3 — owner resolves the report

```bash
npm --prefix contracts run test -- --grep "report|Report"
```

Expected — `14 passing`, including:

```
√ files a valid report and event is emitted
√ reverts with EmptyReason for empty reason
√ reverts with ReasonTooLong for a 281-byte reason
√ accepts a reason of exactly 280 bytes
√ reverts with RecordNotFound for non-existent record
√ owner can resolve a report and event is emitted
√ non-owner cannot resolve a report
√ reverts with ReportNotFound for invalid ID
√ reverts with ReportAlreadyResolved when resolving twice
√ reportCount returns correct count
√ getReports returns the correct page
√ getReports reverts for count > 50 with BatchTooLarge
```

- [ ] `14 passing`
- [ ] `ReportAlreadyResolved` proves a report cannot be resolved twice

## C6. Owner-only enforcement

Section 9 of the checker proves this properly — it tests **both directions**, so a function that simply always reverts cannot pass:

```bash
npm run verify:chain
```

Expected:

```
9. Access control (simulated, nothing is signed)
  PASS  Non-owner cannot addModel  — OwnableUnauthorizedAccount
  PASS  Owner CAN addModel (guard is not a blanket revert)  — succeeded
  PASS  Non-owner cannot setStatus  — OwnableUnauthorizedAccount
  PASS  Non-owner cannot transferOwnership  — OwnableUnauthorizedAccount
  PASS  renounceOwnership is disabled even for the owner  — RenounceDisabled
  PASS  Non-owner cannot deactivateModel  — OwnableUnauthorizedAccount
```

These use `eth_call` with a `from` address: the call is simulated and thrown away, so nothing is signed and no state changes.

- [ ] Stranger is rejected on `addModel`, `setStatus`, `transferOwnership`, `deactivateModel`
- [ ] The owner **succeeds** (proves the guard is selective, not a blanket revert)
- [ ] `renounceOwnership()` reverts with `RenounceDisabled` even for the owner
- [ ] `resolveReport()` is `onlyOwner` in the source — confirm by reading the modifier on the function

---

# Part D — Verification and tamper detection

## D1. Verify an original file

1. Save any text file as `original.txt`
2. Open http://localhost:5173/?demo=1#/app → **Register content** → choose the file → fill the title → **Seal on chain**
3. Go to **Verify content** → choose the same file → **Check registry**

- [ ] The record is found, with the same title and creator
- [ ] The SHA-256 shown in the UI matches `sha256sum original.txt`

## D2. Verify a tampered file

1. Copy `original.txt` → `tampered.txt`, add a single character at the end
2. **Verify content** → choose `tampered.txt`

- [ ] Result: **no provenance record found**
- [ ] No false positive

## D3. Prove the hash is computed locally

```bash
node -e "const c=require('crypto');const fs=require('fs');console.log('0x'+c.createHash('sha256').update(fs.readFileSync('original.txt')).digest('hex'))"
```

- [ ] Matches the hash the browser displayed
- [ ] Confirms: the file never left the machine, the same bytes produce the same fingerprint

---

# Part E — Events and the audit trail

## E1. Read the `Registered` events with raw JSON-RPC

No library, no ethers — just the node itself. `0xc6640cdb…60c00` is the topic hash of
`Registered(bytes32,address,uint8,string)`.

```bash
curl -s -X POST http://127.0.0.1:8545 \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"eth_getLogs","params":[{
        "fromBlock":"0x1",
        "toBlock":"latest",
        "address":"0x5FbDB2315678afecb367f032d93F642f64180aa3",
        "topics":["0xc6640cdbd23535212b7c51124c1eacbbf0e9063f7897a75c7c79e6d7f2e60c00"]
      }]}' \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const r=JSON.parse(s).result;console.log('Registered logs:',r.length);console.log('last block :',parseInt(r[r.length-1].blockNumber,16));console.log('last hash  :',r[r.length-1].topics[1])})"
```

Expected (count grows as you register more):

```
Registered logs: 15
last block : 21
last hash  : 0x505fb750ca86c75f90c5946a7d7f51f35da3bbef35e3539ebf67773e011f508e
```

- [ ] Returns one log per registration
- [ ] `topics[1]` is the 32-byte file hash — **this is the proof that the hash, not the file, is on chain**
- [ ] The newest entry is your record from C1

> In the viva: "I can read my own registry with `curl` and no software." That is as raw as blockchain gets.

## E2. Etherscan event log

Open https://sepolia.etherscan.io/address/0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E#events

- [ ] A `Registered` event is visible
- [ ] Clicking the tx hash shows the input data — you can see the 32-byte hash as a hex argument
- [ ] Status reads **Success**

---

# Part F — Frontend integration

## F1. Local app (automated: 12/12)

| # | Click / action | Expected |
| --- | --- | --- |
| 1 | Open `http://localhost:5173/` | Landing renders, hero verifier present |
| 2 | Open `?demo=1#/app` | Dashboard loads as *Ava Chen* |
| 3 | Register content → upload → Seal on chain | Success message with a tx hash |
| 4 | Verify content → same file | Record found |
| 5 | Verify content → edited file | Not found |
| 6 | Provenance records | New record at the top |
| 7 | My registrations | Shows only your wallet's records |
| 8 | Settings | Loads without error |
| 9 | Web3 wallet | Says MetaMask not detected (headless browser) |
| 10 | Refresh on `#/app/verify` | Same view, no 404 |
| 11 | Browser console | No red errors |
| 12 | Resize to phone width | Sidebar collapses to a menu |

- [ ] All twelve behave as described

## F2. Web3 panel without a wallet

Open **Web3 wallet** in a browser without MetaMask.

- [ ] Status shows **Not detected**
- [ ] A clear "install MetaMask" instruction appears
- [ ] **On-chain verify still works** — it only needs the public RPC

> This is deliberate: reads never require a wallet, only writes do.

## F3. MetaMask on Sepolia (manual — the part only you can do)

1. Install MetaMask, switch to **Sepolia**, fund the account from a faucet
2. Open the app → **Web3 wallet**
3. Contract address should already be `0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E`
4. Click **Connect wallet** → approve in MetaMask
5. Click **Read contract on-chain** → expect `Loaded 1 records from Sepolia`
6. Upload a **new** file → title → **Seal on chain** → confirm in MetaMask

- [ ] Wallet connects, address and chain ID displayed
- [ ] `Loaded 1 records from Sepolia via https://ethereum-sepolia-rpc.publicnode.com`
- [ ] MetaMask opens a signature request showing gas in **SepoliaETH**
- [ ] After confirmation: a tx hash appears and the record count becomes 2
- [ ] Wrong network → the panel offers **Switch to Sepolia** (EIP-3326/3085)
- [ ] Disconnect in MetaMask → the panel returns to the disconnected state

Capture for the report: the MetaMask confirmation screenshot, the resulting tx hash, and the Etherscan page for that tx.

## F4. Public site

Open https://wbapp-yomcbkirgcfjfqjlogn0zu.apps.workbuddy.host/?sharecode=LCT75ZYPVH

- [ ] Landing page renders
- [ ] **Get started** opens the on-chain verifier (no login — the public build has no backend)
- [ ] "Loaded N records from Sepolia" appears without connecting a wallet
- [ ] Pasting `0xd29e08f3a52051803e8625b70f7a323a4a75c56156545e0b2e4b357d1d4391c7` returns *"First Sepolia Registration"*
- [ ] Pasting `0x1111…1111` returns "no record"

---

# Part G — Security and hygiene

## G1. No secrets in the repo

```bash
git grep -nEI "(private[_ ]?key|PRIVATE_KEY|mnemonic)\s*[:=]\s*['\"]?0x[0-9a-fA-F]{64}" -- . ; echo "exit=$?"
git ls-files | grep -E '(^|/)\.env$' ; echo "tracked-env-exit=$?"
```

- [ ] No 64-hex private key anywhere in tracked files
- [ ] No `.env` is tracked by git (only `.env.example` / `.env.public`)

## G2. Privacy claim is true

- [ ] `Record` struct has no bytes/blob field — only the 32-byte hash and metadata
- [ ] The network tab shows no upload of file contents (only the hash in the request body)

## G3. Access control is real

- [ ] C6 / checker §9 passed: non-owner admin calls revert **and the owner succeeds**
- [ ] `renounceOwnership()` reverts (`RenounceDisabled`) — ownership cannot be accidentally destroyed

---

# Sign-off table

Copy this into your report. Tick every row.

| # | Layer | Check | How | PASS |
| --- | --- | --- | --- | --- |
| 1 | Contract | Compiles clean | `npm run compile` | ☐ |
| 2 | Contract | 70 tests pass | `npm test` | ☐ |
| 3 | Contract | ABI 23 / 8 / 23 | A4 | ☐ |
| 4 | Deploy | Bytecode on local chain | `npm run verify:chain` | ☐ |
| 5 | Deploy | Bytecode on Sepolia | `npm run verify:chain:sepolia` | ☐ |
| 6 | Deploy | Owner matches deployer | checker §2 | ☐ |
| 7 | State | Stats add up | checker §3 | ☐ |
| 8 | State | 6 models active | checker §4 | ☐ |
| 9 | Events | `Registered` queryable | checker §6 / E1 | ☐ |
| 10 | Negative | Unknown hash → `RecordNotFound` | checker §7 | ☐ |
| 11 | Write | New record → 201 + txHash | C1 | ☐ |
| 12 | Write | Duplicate → 409 `AlreadyRegistered` | C3 | ☐ |
| 13 | Write | All 3 validation gates behave correctly | C4 | ☐ |
| 14 | Write | Dispute filed and visible | C5 | ☐ |
| 15 | Access | Non-owner admin reverts **and owner succeeds** | checker §9 | ☐ |
| 16 | Read | Original file verifies | D1 | ☐ |
| 17 | Read | Tampered file rejected | D2 | ☐ |
| 18 | Read | Browser hash == `sha256sum` | D3 | ☐ |
| 19 | UI | 12 local browser checks | F1 | ☐ |
| 20 | UI | No wallet → clear message, reads still work | F2 | ☐ |
| 21 | Wallet | MetaMask connect + sign on Sepolia | F3 | ☐ |
| 22 | Public | Live site verifies a real record | F4 | ☐ |
| 23 | Explorer | Tx visible and successful on Etherscan | E2 | ☐ |
| 24 | Security | No secrets tracked | G1 | ☐ |
| 25 | Security | No file upload | G2 | ☐ |
| 26 | Aggregate | Checker reports 33/33 on Sepolia | B1 | ☐ |

**Score: ___ / 26**

---

# Evidence to capture

Save these five artefacts — they cover every claim:

1. `npm test` output showing **70 passing**
2. `npm run verify:chain:sepolia` output showing **33/33**
3. Screenshot: MetaMask confirmation dialog on Sepolia (F3)
4. Screenshot: the new tx on Etherscan showing **Success** and the `Registered` event
5. Screenshot: public site resolving `0xd29e08f3…4391c7` to *"First Sepolia Registration"*

---

# Viva answers, mapped to evidence

| If she asks… | Answer | Show |
| --- | --- | --- |
| "Is this real blockchain or a simulation?" | Real. Bytecode on a public testnet, transactions signed by a private key, events on Etherscan. | B1 Sepolia run + E2 |
| "Where is the blockchain in your code?" | `contracts/contracts/VerifyAIRegistry.sol` — 451 lines of Solidity, deployed as-is. | A1 + Etherscan contract tab |
| "What exactly goes on-chain?" | 32-byte SHA-256, category, status, timestamp, model, model version, prompt hash, parent hash, title. Never the file. | A1 struct + G2 |
| "Why not store the file?" | Gas cost and privacy. A 2 MB image would cost millions of gas; a 32-byte hash costs ~150k. | A1 + gas numbers in C1 |
| "How do you stop fake registrations?" | You cannot stop someone claiming authorship, but the claim is immutable and timestamped. Disputes exist for exactly this. | C5 |
| "What happens if I change one pixel?" | SHA-256 avalanche effect → completely different hash → verification fails. | D2 + D3 |
| "Can anyone mess with the owner functions?" | No. `Ownable2Step`; every admin function is `onlyOwner`; non-owner calls revert. | C6 |
| "Why a testnet?" | Sepolia is public, free, permanent enough for a demo, and identical EVM semantics to mainnet. | 0 |
| "What is missing for production?" | Audit, mainnet gas budget, real user auth (not demo wallets), IPFS for optional content, and indexer instead of log scanning. | §Limitations |

---

# Troubleshooting — errors this project already hit

| Symptom | Cause | Fix |
| --- | --- | --- |
| `could not coalesce error, UNKNOWN_ERROR` | `eth_getLogs` over 12.5M blocks; RPC caps the range | Scan in 45,000-block chunks from the deploy block (`LOG_CHUNK` in `web3.ts`) |
| `exceed maximum block range: 50000` | Same | Same — set `VITE_SEPOLIA_DEPLOY_BLOCK` |
| `execution reverted (unknown custom error)` | ethers only shows the 4-byte selector | Decode via `Interface.parseError` — already implemented in `web3.ts` and `server.mjs` |
| `Nonce too low. Expected nonce 3 but got 2` | Two deploys racing on the same account | Explicit `pending` nonce before sending |
| API returns `500` on duplicate | Selector not decoded | Fixed — now `409 AlreadyRegistered` |
| `Blocked request. This host is not allowed` | Vite host check on a proxied domain | Deploy the static `dist/`, not the dev server |
| MetaMask: wrong network | Wallet on mainnet/other chain | Panel offers **Switch to Sepolia**, or add chain manually (`11155111`) |
| `CALL_EXCEPTION` on register | Title > 80 **bytes** (not characters) | Preflight counts UTF-8 bytes, not `String.length` |

---

# One-page summary for the demo

```bash
npm start                          # 1. chain + API + app
npm test                           # 2. 70 passing
npm run verify:chain:sepolia       # 3. 33/33 on the live chain
```

Then in the browser: **register → verify original → verify tampered → Etherscan**.
Then in MetaMask: **connect → seal one file → show the tx on Etherscan**.

That sequence touches every blockchain layer the project claims: contract, deployment, state, events, signing, and public verifiability.
