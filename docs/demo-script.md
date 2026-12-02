# RemitBridge — 3-Minute Judge Demo Script

## Setup Before Presenting
Run:
```bash
npm run demo
```
Open `http://localhost:5173`. Note the amber banner at the top explicitly states `SIMULATION MODE - ledger engine mimics Drunix semantics; not a live Drunix network`.

---

## Before you start
State clearly: this is a simulation that mirrors our Drunix chaincode. The ledger engine is in-memory, the Go chaincode is written for Drunix but has not been deployed to a live network, and the timings exclude real bank latency. Use the **About** button in the header to show the real / simulated / not-connected table.

## Beat 1 (0:00 – 0:45): Happy Path & Deterministic FX
1. Stay on **Sender Bank** in the header.
2. In **Send Money**, pick **Fatima Al Zahra -> Rohan Kulkarni**, enter `1500` AED, and point out the live integer quote (`FxAdapter [SIMULATED]`) showing the exact fee breakdown and deterministic INR payout **before** confirming.
3. Click **Run full happy path** (or step through **Sender Bank → India Bank → FX Provider → India Bank**).
4. Point to the **Live Timeline**: all 7 enforced transitions (`INITIATED -> COMPLIANCE_CLEARED -> BENEFICIARY_VALIDATED -> FX_LOCKED -> FUNDS_IN_TRANSIT -> SETTLED -> CREDITED`) show acting MSP org, tx ID, block number, and timestamp.

## Beat 2 (0:45 – 1:25): Enforced State Machine (Illegal Settlement Rejected)
1. Click **Attempt illegal settlement** in Demo Controls.
2. Point out the toast AND the inline red chaincode alert inside the timeline: `ERR_COMPLIANCE_MISSING` — settlement without compliance clearance, beneficiary validation, and a valid FX lock fails deterministically inside the ledger engine/chaincode.

## Beat 3 (1:25 – 2:05): Compliance Passport Reuse (Zero Re-Screening)
1. Click **Reuse passport (2nd tx)**.
2. Open the **Compliance Passport** card: Tariq Al Mansoor's valid Ed25519-signed passport (`PP-TARIQ-001`) is verified cryptographically without repeating KYC/AML checks — showing **"Reused — screening skipped, 4 checks and 14 seconds saved"**. Say out loud that these savings are assumed demo values, not measurements.
3. Click **Expire the passport** to advance the simulated ledger clock past expiry and show the card turn `EXPIRED`.

## Beat 4 (2:05 – 2:40): Privacy Proof & Regulator View
1. Click **Ledger Inspector** on any remittance.
2. Toggle between **SenderBank**, **IndiaBank**, **FxProvider**, and **RegulatorObserver**:
   - `SenderBank` sees sender KYC (`SenderBankPrivateCollection`) and `CorridorPrivateCollection`.
   - `IndiaBank` sees beneficiary bank/UPI details (`IndiaBankPrivateCollection`).
   - `FxProvider` and `RegulatorObserver` see **REDACTED** for all PII collections.
3. Switch header role to **Regulator** to show the immutable event log and the **No PII on Public Ledger** live scan (`0 LEAKS FOUND`).

## Beat 5 (2:40 – 3:00): Fail/Refund & Tamper Detection
1. Click **Fail and refund** to demonstrate an NPCI beneficiary failure transitioning cleanly `REJECTED -> REFUNDED`.
2. Click **Tamper test** to mutate Block #2; show the Metrics Strip and Regulator view flag `TAMPERED` at Block #2.
3. Click **Restore integrity** in the red banner to put the block back and show the chain verifying again. (**Reset demo** also restores everything.)
