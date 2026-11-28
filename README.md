# Malkiat — Atomic P2P Real Estate Closing Protocol for Pakistan

**Chain Target:** Avalanche Fuji C-Chain Testnet (`Chain ID: 43113`) → Sovereign Permissioned Avalanche L1 (`ACP-77` + Teleporter ICM)

Malkiat is an institutional GovTech/FinTech real estate closing protocol built for Pakistan. It eliminates **2%–4% property broker commissions**, **double-selling (*Biyaana*) fraud**, **manual deed-writer (*Wasiqa Navees* / *Patwari*) delays**, and **off-ledger tax leakage** by settling verified property title deeds, bank-escrowed PKR (`mPKR`), Housing Society NOC fees, and FBR Sections `236C` & `236K` withholding taxes **atomically in under 2 seconds** on Avalanche.

---

## 1. Core Architecture & Live Avalanche Fuji (`43113`) Contracts

### Live Deployed Contracts on Avalanche Fuji C-Chain Testnet (`Chain ID: 43113`)
| Contract | Live Fuji Address | Snowtrace Testnet Explorer |
| :--- | :--- | :--- |
| **`IdentityRegistry.sol`** | `0x640Ffa134896914D455fDb04C27DC39eFF29423B` | [View on Snowtrace](https://testnet.snowtrace.io/address/0x640Ffa134896914D455fDb04C27DC39eFF29423B) |
| **`MockPKR.sol` (`mPKR`)** | `0x7c447BD0A6D4a9a10B7f7B7126f04b029b75B536` | [View on Snowtrace](https://testnet.snowtrace.io/address/0x7c447BD0A6D4a9a10B7f7B7126f04b029b75B536) |
| **`PropertyTitleNFT.sol`** | `0xAf17c4798b923d0a728f769b9c37885502aD9Ac8` | [View on Snowtrace](https://testnet.snowtrace.io/address/0xAf17c4798b923d0a728f769b9c37885502aD9Ac8) |
| **`AtomicPropertyEscrow.sol`** | `0x69BA97d1E7866a9E5BE170b82b53ed71E69cC41B` | [View on Snowtrace](https://testnet.snowtrace.io/address/0x69BA97d1E7866a9E5BE170b82b53ed71E69cC41B) |

### Architecture Summary (`/contracts`)

| Contract | Purpose | Key Institutional Controls |
| :--- | :--- | :--- |
| `IdentityRegistry.sol` | **NADRA-Simulated KYC & FBR ATL Registry** | Maps wallets to privacy-preserving `keccak256(CNIC)` hashes (zero plaintext PII on-chain), enforces 1-CNIC-per-wallet anti-Sybil uniqueness, tracks FBR Active Taxpayer (`Filer` vs `Non-Filer`) status, and supports biometric wallet rebinding. |
| `PropertyTitleNFT.sol` | **Restricted Property Title Deed (`ERC-721`)** | Represents real Pakistani plots (DHA, Bahria Town, CDA) with GIS coordinates, society fee BPS, immutable ownership lineage (`INITIAL_ALLOTMENT` → `ATOMIC_P2P_CLOSING` → `CONSORTIUM_RECOVERY`), High Court Stay freezes (`isEncumbered`), and consortium lost-wallet recovery. Blocks raw off-escrow `transferFrom` calls to prevent tax evasion. |
| `MockPKR.sol` | **Simulated SBP Raast Escrowed PKR (`mPKR`)** | 1:1 PKR-pegged settlement token (`ERC-20`) with a 1-click **Simulate Raast Deposit** faucet so buyers and sellers transact in stable PKR terms without crypto volatility. |
| `AtomicPropertyEscrow.sol` | **Deterministic 2-Stage Pakistani Closing Engine** | Enforces `LISTED` → `BIYAANA_LOCKED` → `FUNDED` → `SETTLED` / `CANCELLED`, immediately locks the Property Title NFT upon 10% *Biyaana* deposit to prevent double-selling, dynamically computes FBR `236C` & `236K` taxes, and settles all 4 legs atomically in a single Avalanche transaction. |

### Statutory FBR Withholding Tax & Fee Split Model

| Fee / Statutory Tax | Filer Rate (ATL) | Non-Filer Rate | Paid By | Recipient |
| :--- | :---: | :---: | :--- | :--- |
| **FBR Section 236C** (Advance Seller Tax) | `3.00%` | `6.00%` | Withheld from Seller's Gross Price | `fbrTreasury` |
| **FBR Section 236K** (Advance Buyer Tax) | `3.00%` | `10.50%` | Paid by Buyer in Stage 2 | `fbrTreasury` |
| **Society / Authority NOC Fee** | `0.50% – 0.75%` | `0.50% – 0.75%` | Paid by Buyer in Stage 2 | `societyTreasury` |
| **Middleman / Broker Commission** | **`0.00%`** | **`0.00%`** | **4.00% Market Fee Eliminated** | **Retained by Citizen** |

### 2-Stage Pakistani Closing State Machine

```mermaid
stateDiagram-v2
    [*] --> LISTED: Seller calls listProperty()
    LISTED --> BIYAANA_LOCKED: Buyer pays 10% Biyaana (PropertyTitleNFT locked!)
    LISTED --> CANCELLED: Seller unlists before Biyaana
    BIYAANA_LOCKED --> FUNDED: Buyer deposits 90% + FBR 236K + Society Fee
    BIYAANA_LOCKED --> SETTLED: 1-Click fundAndSettleAtomically()
    FUNDED --> SETTLED: executeAtomicSettlement() (<2s Avalanche finality)
    BIYAANA_LOCKED --> CANCELLED: High Court Stay (100% Buyer Refund) / Deadline Forfeiture
    FUNDED --> CANCELLED: High Court Stay (100% Buyer Refund)
```

---

## 2. Monorepo Directory Structure

```text
/
├── contracts/                  # Hardhat + TypeScript + Solidity 0.8.24 + OpenZeppelin v5
│   ├── contracts/
│   │   ├── IdentityRegistry.sol
│   │   ├── PropertyTitleNFT.sol
│   │   ├── MockPKR.sol
│   │   └── AtomicPropertyEscrow.sol
│   ├── scripts/deploy.ts       # Deploys all 4 contracts, seeds 3 Pakistani plots, exports ABIs & addresses
│   ├── test/Malkiat.test.ts    # Unit & edge-case tests (Filer/Non-Filer, Court Stay, Recovery, Forfeiture)
│   └── hardhat.config.ts       # Configured for Hardhat (31337) & Avalanche Fuji (43113)
├── frontend/                   # Next.js 14 (App Router) + TypeScript + Tailwind CSS + wagmi v2 + viem
│   ├── src/app/                # Institutional GovTech Dashboard
│   ├── src/components/         # Navbar, Marketplace, DealRoom, MyProperties, AuthorityPanel, PDFGenerator
│   ├── src/config/wagmi.ts     # Avalanche Fuji (43113) + Core Wallet & MetaMask configuration
│   └── src/contracts/          # Auto-generated ABIs & per-chain deployedAddresses.json
├── l1-architecture/
│   └── l1-genesis-spec.json    # Target Permissioned Sovereign Avalanche L1 Genesis Specification
└── README.md
```

---

## 3. Quickstart & Avalanche Fuji Testnet (`43113`) Deployment

### Prerequisites
- **Node.js** `v18+` (tested on `v20`–`v24`)
- **Core Wallet** or **MetaMask** browser extension
- Testnet AVAX on **Avalanche Fuji (43113)** from the [Official Avalanche Faucet](https://core.app/tools/testnet-faucet/)

### Step 1: Install & Run Smart Contract Tests
```bash
cd contracts
npm install
npx hardhat test
```

### Step 2: Deploy to Avalanche Fuji C-Chain Testnet (`43113`)
1. Copy `.env.example` to `.env` inside `/contracts` and add your Fuji wallet private key:
   ```bash
   cp .env.example .env
   # Edit contracts/.env and set PRIVATE_KEY=0xYourFujiFundedPrivateKey
   ```
2. Run the automated deployment & seed script:
   ```bash
   npx hardhat run scripts/deploy.ts --network fuji
   ```
   **What `deploy.ts` does automatically:**
   - Deploys `IdentityRegistry`, `MockPKR`, `PropertyTitleNFT`, and `AtomicPropertyEscrow` to Fuji (`43113`).
   - Wires `ESCROW_ROLE` on `PropertyTitleNFT` to `AtomicPropertyEscrow`.
   - Funds a secondary deterministic Demo Seller account, verifies NADRA CNIC hashes, mints **3 realistic Pakistani plots** (`DHA Lahore Phase 6`, `Bahria Town Phase 8 Rawalpindi`, and `CDA Sector F-7/2 Islamabad`), and lists 2 plots on the P2P Marketplace so even a single-wallet reviewer can immediately test buying!
   - Exports all 4 ABIs and live Fuji contract addresses directly to `frontend/src/contracts/deployedAddresses.json`.

*(Optional Local Hardhat Mode: Run `npx hardhat node` in terminal 1 and `npx hardhat run scripts/deploy.ts --network localhost` in terminal 2.)*

### Step 3: Launch the Next.js Institutional Web App
```bash
cd ../frontend
npm install
npm run dev
```
Open `http://localhost:3000` in your browser.

---

## 4. End-to-End Reviewer / Judge Walkthrough (< 90 Seconds)

1. **Connect Wallet:** Click **Connect Wallet** (supports **Core Wallet** & **MetaMask**). If on another network, click **Switch to Avalanche Fuji (43113)**.
2. **Verify Pakistani Identity & Tax Status:** Open **4. Authority & Regulator Sandbox**, enter any 13-digit CNIC (notice the client-side `keccak256` hash preview), select **FBR Filer (3%)** or **Non-Filer (6% / 10.5%)**, and click **Register & Verify Citizen Identity**.
3. **Simulate SBP Raast Deposit:** Click **+ Raast Deposit** in the top header bar to mint `5.0 Crore mPKR` (1:1 bank-escrowed PKR).
4. **Execute 2-Stage Closing:**
   - Open **1. P2P Property Marketplace**, view exact **4% Broker Commission Saved**, and click **Open 2-Stage Deal Room** on a listed DHA or Bahria Town plot.
   - **Stage 1:** Click **Pay 10% Biyaana & Freeze Property Title NFT** — observe the title immediately lock on-chain against double-selling.
   - **Stage 2:** Click **1-Click Atomic Settlement** — title NFT, Seller net PKR, FBR `236C` + `236K` taxes, and Society NOC fee settle simultaneously in a single Avalanche transaction.
5. **Download QR-Verified Digital Transfer Deed:** Click **Download QR-Verified Transfer Certificate (PDF)** and scan the embedded QR code to open the live settlement transaction on `https://testnet.snowtrace.io/tx/<txHash>`.

---

## 5. Production Scaling Path: Fuji C-Chain → Sovereign Permissioned Avalanche L1 + ICM

While the MVP runs on **Avalanche Fuji C-Chain (`43113`)** for open public verification, production national land registries require sovereign regulatory controls, zero gas-token friction for citizens, and institutional validator governance.

See [`l1-architecture/l1-genesis-spec.json`](./l1-architecture/l1-genesis-spec.json) for the complete `Subnet-EVM` genesis configuration:

1. **ACP-77 Consortium Validator Set:** Operated jointly by **PLRA (Punjab)**, **SBCA / Sindh Board of Revenue**, **CDA Islamabad**, **FBR**, **State Bank of Pakistan (Raast/1LINK)**, and **NADRA**, eliminating single-agency database tampering while maintaining sovereign legal finality.
2. **Native EVM Precompiles:**
   - `ContractDeployerAllowList`: Restricts smart contract deployments to audited statutory registry upgrades.
   - `FeeManager` + Gasless Relayers: Enables predictable PKR-denominated or zero-gas meta-transactions so ordinary citizens never have to purchase volatile crypto gas tokens.
3. **Avalanche Teleporter / Interchain Messaging (ICM):** Connects the **Malkiat Real Estate L1** with commercial bank settlement L1s and **Roshan Digital Account (RDA)** rails, enabling Overseas Pakistanis to purchase verified domestic real estate atomically with cross-chain settlement proofs.
