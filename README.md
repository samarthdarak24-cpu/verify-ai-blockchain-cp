# VerifyAI

VerifyAI is a blockchain-based provenance registry for AI-generated and human-created digital content. The repository contains the Ethereum smart contract project in `contracts/` and the React + Vite frontend in `frontend/`.

## Project structure

- `contracts/` — Solidity contract, deployment module, tests, and Hardhat tooling
- `frontend/` — React + TypeScript + Tailwind app for wallet interaction and content registration

## Smart contract validation

```bash
cd contracts
npx hardhat test
```

## Frontend development

```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0
```

Set a contract address in `frontend/.env` (or a copy of `.env.example`) before connecting to MetaMask:

```bash
VITE_CONTRACT_ADDRESS=0x0000000000000000000000000000000000000000
```

The application hashes uploaded files with the browser Web Crypto API, declares provenance metadata, and submits the record to the deployed `VerifyAIRegistry` contract.
