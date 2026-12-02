# RemitBridge — UAE → India Cross-Border Remittance Coordination Layer

**RemitBridge** is a cross-border remittance coordination prototype (UAE → India corridor) designed for **NPCI's Drunix** (multi-org permissioned Hyperledger Fabric fork featuring Lite/Committing peer split, stateless validation service, optional YugabyteDB state DB, KeyDB transient store for private data, Go chaincode, and Fabric Gateway).

> **Honesty Notice**: By default (`LEDGER_MODE=simulated`), the running app uses `/engine`, an in-memory TypeScript ledger engine that enforces the exact same state machine, Ed25519 Compliance Passports, hash-chained blocks, and org-scoped private data collections as `/chaincode`. **It is not connected to a live Drunix network** in this standalone demo, and the UI displays a permanent `SIMULATION MODE` banner in the header.

---

## Key Capabilities

1. **Enforced Settlement State Machine**
   - Remittances advance strictly along:
     `INITIATED → COMPLIANCE_CLEARED → BENEFICIARY_VALIDATED → FX_LOCKED → FUNDS_IN_TRANSIT → SETTLED → CREDITED`
     (plus `REJECTED` and `REFUNDED` branches, and `RaiseDispute`).
   - Every transition enforces the caller's org MSP (`SenderBankMSP`, `IndiaBankMSP`, `FxProviderMSP`, with `RegulatorObserverMSP` strictly read-only) and returns typed errors (`ERR_COMPLIANCE_MISSING`, `ERR_BENEFICIARY_NOT_VALIDATED`, `ERR_FX_LOCK_MISSING`, `ERR_FX_LOCK_EXPIRED`, `ERR_WRONG_ORG`, `ERR_PASSPORT_EXPIRED`, `ERR_PASSPORT_INVALID_SIG`, `ERR_ALREADY_CREDITED`, `ERR_INVALID_TRANSITION`).
2. **Zero-PII Compliance Passport**
   - `SenderBankMSP` issues an Ed25519-signed attestation (`passportId`, `senderSubjectHash`, `issuerOrg`, `result`, `riskTier`, `issuedAt`, `expiresAt`, `payloadHash`, `signature`) with **no personal data** on the public ledger.
   - Subsequent transfers by the same sender reuse a valid passport and skip re-screening. The "checks and seconds saved" shown in the UI (`4 checks`, `14s`) are **assumed demo values, not measurements**. Expired or tampered signatures are rejected.
3. **Deterministic Minor-Unit Math**
   - All money and FX calculations use integer minor units (`amountFils`, `feeFils`, `fxRateScaled`, `payoutPaise`) with zero floating-point arithmetic.
4. **Org-Scoped Private Data & Audit Proof**
   - Sender KYC and beneficiary bank/UPI details live in org-scoped Private Data Collections (`SenderBankPrivateCollection`, `IndiaBankPrivateCollection`, `CorridorPrivateCollection`).
   - Built-in **Ledger Inspector** and **Regulator Audit View** prove zero PII leakage and verify the SHA-256 block hash-chain.

---

## Architecture

See [`docs/architecture.mmd`](docs/architecture.mmd) for the Mermaid diagram:

```mermaid
flowchart LR
  UI["React + Vite + Tailwind UI"] --> API["Express Backend + SSE"]
  API --> AD["FxAdapter / NpciAdapter / ComplianceAdapter (SIMULATED)"]
  API --> LA{"LedgerAdapter (LEDGER_MODE)"}
  LA -->|simulated default| ENG["/engine TypeScript Ledger Engine"]
  LA -->|drunix unconnected stub| GW["DrunixGatewayLedger (@hyperledger/fabric-gateway)"]
  GW -.-> DR["Drunix Peers + /chaincode Go + KeyDB PDC + YugabyteDB"]
```

---

## What Is Real vs Simulated vs Not Yet Connected

| Component | Status | Notes |
|---|---|---|
| State machine rules, org RBAC, minor-unit math, Ed25519 signature checks | **Real logic (TS `/engine` + Go `/chaincode`)** | Both implementations share `shared/test-vectors.json` |
| Go smart contract (`chaincode/`) & `collections_config.json` | **Real Fabric/Drunix Go contract** | Written for `fabric-contract-api-go/v2`. Unit tests use an in-process mock stub, so `go test` needs Go 1.22+ and internet access to download modules, but no Drunix network. **Compilation and test results have not been verified in this repository snapshot** (see Status below) |
| TypeScript ledger engine (`engine/`) | **Simulated ledger runtime** | Hash-chained blocks, org-scoped PDC isolation, PII scanner, tamper detection |
| `FxAdapter`, `NpciAdapter`, `ComplianceAdapter` | **SIMULATED** | Explicitly tagged `simulated: true` in API responses and UI badges |
| `DrunixGatewayLedger` (`LEDGER_MODE=drunix`) | **Wired stub (UNCONNECTED)** | Uses `@hyperledger/fabric-gateway` types/config; returns `ERR_DRUNIX_NOT_CONNECTED` until pointed at a live Drunix peer |

---

## Status (what has and has not been verified)

**Verified (TypeScript side):**
- `npm test`: 25 automated tests pass (19 engine tests including the shared test vectors, 6 backend API tests).
- `npm run scenario`: all 9 end-to-end scenarios pass (wrong-org rejection, illegal settlement rejection, happy path, passport reuse, fail and refund, privacy scan, passport expiry, tamper detection).
- A fresh `npm install` followed by `npm run demo` starts the backend and frontend.

**Not verified:**
- The Go chaincode in `/chaincode` has not been compiled or tested here (module downloads were not possible in the environment where this was checked; only a `gofmt` syntax check was run). Run it yourself: `cd chaincode && go mod tidy && go test -v ./...`. `go mod tidy` is needed once because `go.sum` is not committed.
- The chaincode has **not been deployed to a running Drunix network**. `scripts/deploy-drunix.sh` is an untested helper whose commands follow Hyperledger Fabric sample conventions and must be checked against the real `drunix-network/` scripts.
- All timings in the UI come from an in-memory engine and exclude real bank, NPCI and FX-provider latency. Comparisons with traditional corridor timings are illustrative, not measured.

---

## Repository Structure

```
/chaincode   Go chaincode (fabric-contract-api-go/v2), PDC collections_config.json, table-driven unit tests
/engine      TypeScript ledger engine mirroring chaincode rules, Ed25519 passports, hash-chained blocks, PDCs
/backend     Express + TypeScript API, LedgerAdapter, Simulated adapters, SSE live stream
/frontend    React + Vite + Tailwind v4 UI with role switcher, consoles, Ledger Inspector, Demo Controls
/shared      shared/test-vectors.json consumed by both /engine and /chaincode tests
/scripts     start-demo.mjs, reset.ts, seed.ts, scenario-runner.ts, deploy-drunix.sh
/docs        architecture.mmd, demo-script.md, drunix-deployment.md
```

---

## Quick Start

### Prerequisites
- **Node.js 20+** and **npm**
- *(Optional, for running `/chaincode` tests or deploying)* **Go 1.22+** and an NPCI Drunix test network

### 1. Install dependencies
```bash
npm install
```

`npm install` also builds the engine package (`postinstall`), which the backend needs.

### 2. Run all automated tests & scenario runner
```bash
npm test
npm run scenario
```
*(Chaincode tests, if Go 1.22+ is installed: `cd chaincode && go mod tidy && go test -v ./...`)*

### 3. Launch the one-command demo
```bash
npm run demo
```
- Frontend UI: `http://localhost:5173`
- Backend API: `http://localhost:4000`

### 4. Reset demo data
```bash
npm run reset
```
In the UI, **Reset demo** restores the seeded ledger. After the **Tamper test**, use **Restore integrity** to undo the modification and show the chain verifying again.

Optional configuration is described in `.env.example`.

For the presenter walkthrough, see [`docs/demo-script.md`](docs/demo-script.md).
