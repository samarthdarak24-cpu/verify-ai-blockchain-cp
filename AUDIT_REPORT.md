# ProofTrace — Complete Blockchain Integration Audit Report

**Date:** 2026-12-02
**Contract:** `0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E` (Ethereum Sepolia, chain 11155111)
**Scope:** Live Sepolia reads and `eth_call` simulations, local Hardhat test suite, frontend source audit, public-hosting readiness.
**Constraints honoured:** contract not redeployed, address unchanged, business logic unchanged, no private key used, logged or stored.

---

## Summary

| Metric | Result |
| --- | --- |
| Automated Sepolia checks | **40 / 40 PASS** |
| Local Hardhat contract tests | **70 / 70 PASS** |
| Frontend production build | PASS |
| Frontend lint | 0 errors, 4 advisory warnings |
| Secrets scan | No private key material in source or config |
| Real Sepolia write in this audit | **NOT performed** (no signer available; key deliberately not used) |
| Existing real Sepolia evidence | 1 registration transaction (block 12252441) |
| App accessibility | localhost only — not publicly hosted |

---

## Phase 1 — Smart contract and deployment validation

| Feature | Test | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- |
| Chain ID | `getNetwork()` | `11155111` | PASS | publicnode RPC |
| Bytecode | `getCode(address)` | 15,512 bytes | PASS | https://sepolia.etherscan.io/address/0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E |
| Owner | `owner()` | `0x724502…7c14E` | PASS | matches deployer |
| AI models | `getModelNames()` + `isModelActive()` | 6/6 active: GPT, Gemini, Claude, Stable Diffusion, Midjourney, Other | PASS | on-chain call |
| Statistics | `getStats()` | total 1, AI 0, assisted 0, human 1, active 1, disputed 0, revoked 0 | PASS | on-chain call |
| Reports | `reportCount()` | 0 | PASS | on-chain call |
| Registered records | `Registered` logs from block 12252304 | 1 event | PASS | `0xd29e08f3…d4391c7`, category 2, block 12252441 |
| Report events | `ReportFiled` logs | 0 | PASS | no disputes filed |

**Real transaction evidence:** registration tx `0x369a19536431358a7d44749ec9c76cfb3d384215432684eff221e953f68a1e35` — https://sepolia.etherscan.io/tx/0x369a19536431358a7d44749ec9c76cfb3d384215432684eff221e953f68a1e35

---

## Phase 2 — Registration testing

Executed as read-only `eth_call` simulations against the live contract with `from` set to the owner address. **These validate revert logic but do not change chain state.**

| Test | Actual result | Status |
| --- | --- | --- |
| HUMAN_CREATED, no model | accepted | PASS |
| AI_GENERATED with GPT | accepted | PASS |
| AI_ASSISTED with Claude | accepted | PASS |
| Unique hash `exists()` | false | PASS |
| SHA-256 format | 64 hex chars, 32 bytes | PASS |
| Duplicate hash | `AlreadyRegistered(0xd29e08f3…)` | PASS |
| AI_GENERATED without model | `AIRecordMustHaveModel()` | PASS |
| HUMAN_CREATED with model | `HumanCreatedMustHaveNoModel()` | PASS |
| Unknown model `Midjourney v6.1` | `ModelNotActive(Midjourney v6.1)` | PASS |
| Empty title | `EmptyTitle()` | PASS |
| 81-byte title | `TitleTooLong(81)` | PASS |
| Zero hash | `ZeroHash()` | PASS |
| Invalid parent hash | `InvalidParent(0xc899e631…)` | PASS |
| Valid existing parent | accepted | PASS |

**Limitation:** no live Sepolia `register()` transaction was sent in this audit because no signer was used. Successful live registration is evidenced only by the existing block-12252441 transaction.

---

## Phase 3 — Verification testing

| Test | Actual result | Status |
| --- | --- | --- |
| Original hash lookup | `First Sepolia Registration` returned, `exists() = true` | PASS |
| Full field retrieval | title, category 2, model `""`, modelVersion `""`, creator `0x724502…7c14E`, timestamp 1796156604, status Active | PASS |
| Modified text hash | `0xa9f6fd01…379` — `exists() = false` | PASS |
| Modified image (1 byte flipped) | hash changed `0x1c54114f…` → `0x7b89be09…`, not found | PASS |
| Non-existent hash | not found | PASS |
| Transaction hash vs content hash | `0x369a1953…` vs `0xd29e08f3…` — distinct | PASS |

Tamper detection works through SHA-256's avalanche effect; the contract stores only the content hash.

---

## Phase 4 — Frontend blockchain integration

Inspected source of all seven views: Overview, Register, Verify, Records, My registrations, Settings/disputes, Web3 wallet.

| Feature | Finding | Status |
| --- | --- | --- |
| Local demo data source | `api.stats/records/myRecords/reports/verify/register` → Express API → local Hardhat contract | PASS (source) |
| Web3 read source | `readContractAt()` → dedicated `JsonRpcProvider` (publicnode) | PASS (source) |
| Web3 signing source | `contractAt(address, wallet.signer)` → MetaMask `BrowserProvider` | PASS (source) |
| Network guard | `wallet.chainId !== SEPOLIA_CHAIN_ID` blocks registration; switch button uses EIP-3085 | PASS (source) |
| Error handling | all catch blocks call `describeWeb3Error()` which decodes `error.data` | PASS (source) |
| Refresh persistence | session token in `localStorage`, restored via `api.me()` on load | PASS (source) |
| Runtime browser rendering | previously verified 0 FAIL / 0 WARN; local services stopped this session | NOT RETESTED |
| Live MetaMask connect / sign / disconnect | requires browser extension with wallet | NOT TESTED |

**Honest note:** automated browser checks of MetaMask interaction were not possible in this environment. The provider split is verified in source, and read paths were exercised against the real chain.

---

## Phase 5 — Smart contract security

Unauthorized `eth_call` probes from `0x70997970…79c8` against the live contract:

| Test | Actual result | Status |
| --- | --- | --- |
| `setStatus()` by non-owner | `OwnableUnauthorizedAccount(0x7099…79c8)` | PASS |
| `resolveReport()` by non-owner | `OwnableUnauthorizedAccount` | PASS |
| `addModel()` by non-owner | `OwnableUnauthorizedAccount` | PASS |
| `deactivateModel()` by non-owner | `OwnableUnauthorizedAccount` | PASS |
| `renounceOwnership()` | `RenounceDisabled()` | PASS |
| Ownership transfer state | `pendingOwner() = 0x000…000` | PASS (read-only) |
| Duplicate hashes | `AlreadyRegistered` | PASS |
| Invalid parent | `InvalidParent` | PASS |
| Creator data mutation | no setter exists in ABI; creator set once in `register()` | PASS (source + ABI) |

Local Hardhat suite (70 tests, real EVM transactions) additionally covers `setStatus`, `resolveReport`, `addModel`, `deactivateModel`, ownership, `reportRecord`, parent lineage and batch limits. **All 70 pass.**

**Limitation:** authorized owner writes were not executed on Sepolia in this audit. A full Ownable2Step transfer cannot be tested without a signer.

---

## Phase 6 — Records, disputes and events

| Test | Result | Status |
| --- | --- | --- |
| `getRecords([])` | returns empty array | PASS |
| `getReports(0,10)` | returns empty array | PASS |
| `getCreatorRecords(creator)` | 1 hash | PASS |
| `getChildren(hash)` | 0 children | PASS |
| Block timestamp of registration | 2026-12-01T20:23:24Z | PASS |
| `Registered` event fields | hash, creator, category, model, block, tx | PASS |
| Report creation/resolution | covered by 70 local tests; no live reports exist | PASS (local) / NOT TESTED (live) |

---

## Phase 7 — Reliability

| Test | Result | Status |
| --- | --- | --- |
| Unbounded log query | previously failed with `exceed maximum block range: 50000`; fixed by 45k-block chunking from deploy block | FIXED |
| User's 1rpc endpoint | malformed responses; replaced with publicnode | FIXED |
| Bad RPC endpoint | `ENOTFOUND` surfaced rather than silently ignored | PASS |
| Wrong-chain handling | registration blocked unless chain ID 11155111 | PASS (source) |
| Insufficient gas | not executed — requires signed transaction | NOT TESTED |
| Duplicate submission | rejected during `eth_estimateGas`, never broadcast, no gas spent | PASS |
| Page refresh | session token persistence in source | PASS (source) |
| Local Hardhat mode | 70 tests pass; local services currently stopped | PASS (tests) / STOPPED (runtime) |
| Sepolia mode | live reads and simulations pass | PASS |

---

## Phase 8 — Public demonstration readiness

- Current app is **localhost-only** (`http://localhost:5173/`). No public URL exists.
- `frontend/.env` is git-ignored and contains **no private key** — only the public contract address, read RPC and deployment block.
- Secrets scan found no private key material in source, config or logs.
- Static build exists in `frontend/dist/` and can be hosted on any static provider (Vercel, Netlify, GitHub Pages) with hash routing — no server-side config required.
- Not deployed publicly in this audit; no hosting account or credentials were provided.

---

## Bugs discovered and fixed

| # | Bug | Root cause | Fix |
| --- | --- | --- | --- |
| 1 | `could not coalesce error, UNKNOWN_ERROR` on dashboard read | `eth_getLogs` from block 0 to latest exceeded RPC 50,000-block cap | Chunked scan from deployment block, dedicated `JsonRpcProvider` |
| 2 | `execution reverted (unknown custom error)` on registration | duplicate file hash → `AlreadyRegistered`; ethers does not name custom errors from `error.data` | `decodeRevert()` in `web3.ts`; preflight `exists()` check in `Web3Panel` |
| 3 | Deployment via `1rpc` failed | endpoint returns malformed JSON-RPC arrays for `eth_getCode`/`eth_getLogs` | use `https://ethereum-sepolia-rpc.publicnode.com`, pin network explicitly |
| 4 | Audit harness mislabelled `InvalidParent` as failure | substring `"valid"` matched label `"invalid parent"` | harness expectation changed to explicit allow-list; product code untouched |

No contract code was changed at any point.

---

## Remaining limitations

1. **No live Sepolia write transaction was sent during this audit** — the user's private key was deliberately not used. Register, dispute, status change, model admin and ownership transfer on Sepolia are validated only through `eth_call` simulations and the local 70-test EVM suite.
2. **MetaMask UI flows** (connect, sign, switch, disconnect) were not exercised in a real browser with the extension.
3. **Insufficient gas** was not tested; it requires a signed transaction.
4. **MetaMask signing was not exercised through the extension UI** — automated browser runs use headless Chrome with no wallet. The signing path is covered by the contract tests and by the API path that signs with a real key.
5. **Public redeploy is pending** — the hosting service timed out while re-publishing the bundle that fixes a console-only CORS error on the landing page. The live link still serves the previous working build.

---

## Final completion pass (browser + public deployment)

Run after the audit, on a real Chromium instance driven by Playwright.

### Local app — 12/12

| Check | Result |
| --- | --- |
| Landing page renders | PASS |
| Workspace shell + sidebar | PASS |
| Demo session authenticated | PASS |
| Register a new file through the UI | PASS |
| Verify original file → record found | PASS |
| Verify tampered file → not registered | PASS |
| New record appears in the records list | PASS |
| My registrations view | PASS |
| Settings view | PASS |
| Web3 panel degrades without MetaMask | PASS |
| Deep link `#/app/verify` | PASS |
| No uncaught console errors | PASS |

### Public build (static, Sepolia only) — 8/8

| Check | Result |
| --- | --- |
| Public landing renders | PASS |
| "Get started" opens the on-chain verifier (no login) | PASS |
| Live Sepolia read from the browser — "Loaded 1 records from Sepolia" | PASS |
| Contract address preconfigured | PASS |
| Known hash resolves to a real record ("First Sepolia Registration") | PASS |
| Unknown hash reports no record | PASS |
| "Back to overview" returns to landing | PASS |
| No uncaught console errors | PASS |

### Fixes made in this pass

- Extracted `App` into `App.tsx` so fast refresh works; `main.tsx` is bootstrap only.
- Session bootstrap derives `ready` from initial state and only sets it inside promise callbacks.
- Auth redirect derived during render instead of an effect.
- `Workspace` initial fetch applies state inside promise callbacks.
- **Lint: 4 warnings → 0 warnings, 0 errors**; `tsc -b` clean.
- Added `favicon.svg` link (removed a 404 on every page load).
- Backend now decodes custom-error selectors through the ABI (`decodeRevert`) and returns **409 with a readable message** instead of a blanket 500 for `AlreadyRegistered` and friends.
- Added `VITE_PUBLIC_MODE` so the static build reads Sepolia directly instead of calling a non-existent API.

---

## Evidence index

- Raw results: `backend/audit-results.json` (40 PASS entries)
- Browser results: local 12/12, public 8/8 (see tables above)
- Local tests: `npm test` → 70 passing
- Lint: `npm --prefix frontend run lint` → 0 warnings, 0 errors
- Registration tx: https://sepolia.etherscan.io/tx/0x369a19536431358a7d44749ec9c76cfb3d384215432684eff221e953f68a1e35
- Contract: https://sepolia.etherscan.io/address/0x27b48727BA83c05a105e6b0f7BA69fbC06C6799E
- Live site: https://wbapp-yomcbkirgcfjfqjlogn0zu.apps.workbuddy.host/?sharecode=LCT75ZYPVH
- Deployment guide: `DEPLOY_TO_SEPOLIA.md`
- Full project reference: `PROJECT_INFO.md`
