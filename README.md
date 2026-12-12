# CertiChain

Soulbound (non-transferable) certificates on Ethereum Sepolia. Organisations apply, an admin verifies them, and approved organisations issue certificates as NFTs to student wallets. **Anyone can verify a certificate without connecting a wallet.**

- **Frontend:** TanStack Start (React 19, Vite), Tailwind v4, shadcn/ui, ethers v6, TanStack Query
- **Contracts:** `CertificateRegistry` (who may issue) and `CertificateNFT` (the soulbound ERC-721), built with Foundry
- **Backend:** server functions (Nitro, Cloudflare Workers runtime) + Supabase (Postgres and private file storage) for organisation applications
- **Wallets:** any injected wallet (MetaMask, Rabby) or Reown AppKit (optional)
- **IPFS:** Pinata, uploaded through a server function so the JWT never reaches the browser

---

## 1. Current deployment (Sepolia)

| Item | Value |
|---|---|
| Network | Ethereum Sepolia, chain ID `11155111` |
| `CertificateRegistry` | [`0x882c8CFeaf34ef90c4fab89Ea02E81C8f7Bb6C0a`](https://sepolia.etherscan.io/address/0x882c8CFeaf34ef90c4fab89Ea02E81C8f7Bb6C0a) |
| `CertificateNFT` | [`0xc9Bb4454B1099f3952e47e6732C7F14402697E47`](https://sepolia.etherscan.io/address/0xc9Bb4454B1099f3952e47e6732C7F14402697E47) |
| Owner (admin wallet) | [`0x751B81E3582aF40F485eE68C12585eb992D70C79`](https://sepolia.etherscan.io/address/0x751B81E3582aF40F485eE68C12585eb992D70C79) |

The owner wallet is the admin. Connect it to open `/admin`. Whoever owns the Registry reviews organisation applications and approves them on-chain, and whoever owns the NFT contract can revoke, reinstate and change the registry.

---

## 2. How it works

```
                  ┌───────────── Supabase (off-chain) ─────────────┐
Organisation ──apply (form + documents)──▶ applications table, private document bucket
                  └──────────────────────┬─────────────────────────┘
Admin ──reviews──▶ Approve ──registerOrg + approveOrg──▶ CertificateRegistry ◀──isApprovedOrg()── CertificateNFT
        └─────────▶ Reject (with reason, no gas)                                                     ▲
Approved organisation ──mint / bulk mint / voucher─────────────────────────────────────────────────┘
Student wallet ◀── holds soulbound certificate (cannot be transferred)
Anyone ──/verify/:tokenId── reads the chain directly (no wallet needed)
```

| Role | How the app detects it | What they can do |
|---|---|---|
| **Admin** | wallet equals `owner()` of the Registry and/or the NFT contract | review applications; approve or reject organisations; block, re-approve or rotate organisation wallets; revoke and reinstate certificates; change the registry |
| **Organisation** | `getOrgStatus(wallet) == 2` (Approved) | mint single, bulk (CSV) and signed vouchers; revoke their own certificates |
| **Applicant** | any connected wallet that is not registered | submit an organisation application and see its status |
| **Student** | any connected wallet | see and share certificates held by that wallet |
| **Public** | no wallet | verify by ID, by student wallet, by organisation wallet, or by QR scan |

### What is stored where

| On-chain (contracts) | Off-chain (Supabase) |
|---|---|
| organisation wallet, generated `bytes32` organisation code, status (Pending / Approved / Blocked), registration and update times | institute name and type, registration number, country, state, city, address, website, contact name, email and phone, description, uploaded documents (private bucket), review status, rejection reason, reviewer, review time, approval transaction hash, attempt count |
| certificates: issuer, student, metadata URI, revoked flag, expiry | certificate metadata JSON and images live on IPFS (Pinata) |

The contracts are the source of truth for **who can mint**. The backend only handles onboarding and display data, so a backend outage never changes who is authorised, and certificate verification keeps working because it reads only the chain.

### Organisation onboarding flow

1. A wallet that is not registered opens `/org` and sees the **application form**: institute name and type, registration number, location, contact details, and 1 to 3 supporting documents (PDF, PNG or JPEG, 2 MB each).
2. The server generates the `bytes32` organisation code and stores the application as **pending**.
3. The admin opens `/admin/applications`, reviews the details and documents, then:
   - **Approve:** the admin wallet sends `registerOrg` and `approveOrg` on-chain (two transactions, sent together), then the backend records the decision.
   - **Reject:** only the backend is updated, with a required reason. No gas.
4. A rejected applicant sees the reason and can edit and re-apply (up to 5 attempts).
5. For approved organisations, the verify page shows the verified institute name, type, city and website next to the issuer address.

Any wallet already registered on-chain as Pending, with no application on file, also shows in the Pending tab as an "On-chain request" that the admin can approve.

### Signing in (no repeated wallet prompts)

Backend actions need proof of who you are. You sign **one gas-free message** and the server returns a token that is valid for **8 hours** on that device. After that, applying, viewing a rejection reason and every admin review action are silent. The signed token is checked on every call, and admin calls additionally check on-chain that the token's wallet owns the Registry.

### Contract behaviour worth knowing

- Token IDs start at **0**.
- Certificates are soulbound: every transfer reverts with `SoulboundTransferBlocked`.
- A certificate is **valid** only if it exists, is not revoked, and is not expired (`expiry == 0` means no expiry).
- `revokeCertificate` can be called by the issuing org **or** the NFT owner. `reinstateCertificate` only by the NFT owner.
- `bulkMintCertificates` is atomic: one bad row reverts the whole batch. The app mints in batches of 25.
- A blocked organisation can still revoke its own earlier certificates.
- Blocking an organisation stops **new** minting only. Existing certificates stay valid.
- The Registry function is spelled `getBlockededOrgs` (the contract's own typo). The app uses that exact name.
- Each contract is owned by whoever deployed it. If different wallets deployed them, the admin portal handles the two owners separately.
- Organisation status lifecycle: `Unregistered → Pending → Approved ⇄ Blocked`.

---

## 3. Prerequisites

| Tool | Version | Install |
|---|---|---|
| Node.js | 20.19+ or 22.12+ | https://nodejs.org |
| Bun | latest | https://bun.sh |
| Foundry (forge, cast) | latest | https://book.getfoundry.sh/getting-started/installation (only needed to redeploy the contracts) |
| MetaMask (or Rabby) | latest | browser extension, set to the Sepolia network |
| Sepolia ETH | a little | any Sepolia faucet; needed by the admin wallet and by organisations that mint |
| Supabase project | free tier | https://supabase.com |
| Pinata account | free tier | https://app.pinata.cloud (optional, for IPFS uploads) |

---

## 4. Run the app

```bash
bun install
```

Create `.env` (section 5), then:

```bash
bun run dev
```

Open the URL printed in the terminal. The home page badge says **Live on Sepolia** and the footer shows both contract addresses. If you see sample data instead, the contract addresses are not being read (see Troubleshooting).

---

## 5. Environment variables (`.env`)

Create `.env` in the project root (next to `package.json`). **Never commit it.** It is listed in `.gitignore`.

```env
# ── Public: bundled into the browser at build time. Never put secrets here ──
VITE_CHAIN_ID=11155111
VITE_CHAIN_NAME=Sepolia
VITE_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
VITE_EXPLORER_URL=https://sepolia.etherscan.io

VITE_REGISTRY_ADDRESS=0x882c8CFeaf34ef90c4fab89Ea02E81C8f7Bb6C0a
VITE_NFT_ADDRESS=0xc9Bb4454B1099f3952e47e6732C7F14402697E47

# From https://cloud.reown.com (optional; without it the app uses an injected wallet)
# VITE_REOWN_PROJECT_ID=

# Optional footer links
# VITE_DOCS_URL=
# VITE_GITHUB_URL=

# ── Server only: never prefix with VITE_ ──
# Supabase: Settings, API (Project URL and the service_role key)
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=
# Optional: a long random string used to sign session tokens (defaults to the service key)
# SESSION_SECRET=
# Pinata: API Keys, then JWT. Needed for IPFS uploads.
# PINATA_JWT=
```

| Variable | Public? | Purpose |
|---|---|---|
| `VITE_CHAIN_ID`, `VITE_CHAIN_NAME` | yes | the chain the app expects (wrong-network banner uses this) |
| `VITE_RPC_URL` | yes | read-only RPC used by the wallet-less Verify page and by the server |
| `VITE_EXPLORER_URL` | yes | base URL for "view on explorer" links |
| `VITE_REGISTRY_ADDRESS`, `VITE_NFT_ADDRESS` | yes | the deployed contract addresses |
| `VITE_REOWN_PROJECT_ID` | yes | enables the Reown wallet modal |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | **no** | organisation applications backend |
| `SESSION_SECRET` | **no** | signs 8-hour session tokens (optional) |
| `PINATA_JWT` | **no** | server-side IPFS uploads |

Rules:

- **Restart `bun run dev` after editing `.env`.** Vite reads it only at startup.
- `VITE_*` values are baked into the build. Set them **before** `bun run build`.
- Server variables have no `VITE_` prefix, so they never reach the browser. If you ever put a secret in a `VITE_` variable, rotate it, because anyone can read it from the bundle.
- The public RPC can rate-limit. For heavier use, create a free key with Alchemy or Infura and use its Sepolia URL as `VITE_RPC_URL`.
- On your host, set all server variables as **secrets**.

---

## 6. Set up the backend (Supabase)

1. Create a project at https://supabase.com.
2. Open **SQL Editor** and run the schema below. The same SQL is in `supabase/schema.sql`.
3. Open **Settings, API** and copy the **Project URL** and the **service_role** key (a secret). Put them in `.env` as `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

```sql
create extension if not exists pgcrypto;

create table if not exists public.org_applications (
  id uuid primary key default gen_random_uuid(),
  wallet text not null unique check (wallet = lower(wallet)),
  org_code text not null unique,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  institute_name text not null,
  institute_type text not null,
  registration_number text not null,
  country text not null,
  state text not null default '',
  city text not null,
  address text not null,
  website text not null default '',
  contact_name text not null,
  contact_email text not null,
  contact_phone text not null default '',
  description text not null default '',
  documents jsonb not null default '[]'::jsonb,
  rejection_reason text,
  reviewed_by text,
  reviewed_at timestamptz,
  tx_hash text,
  attempt int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists org_applications_status_idx on public.org_applications (status, updated_at desc);

-- RLS on with no policies: only the server's service-role key can read or write.
alter table public.org_applications enable row level security;

-- Private bucket for uploaded documents.
insert into storage.buckets (id, name, public)
values ('org-documents', 'org-documents', false)
on conflict (id) do nothing;
```

How the backend is protected:

- Row Level Security is on with **no policies**, so the database cannot be read or written from a browser. Only the server, holding the service-role key, can.
- The browser never talks to Supabase. Everything goes through server functions in `src/lib/applications.ts`.
- Documents are stored in a **private** bucket and shown to the admin through links that expire after 15 minutes.
- Only the name, type, city, country, website and description of **approved** organisations are public. Emails, phone numbers, addresses and documents are visible to the admin only.

---

## 7. First run on Sepolia: step by step

1. Set MetaMask to **Sepolia**. Connect the **owner wallet** `0x751B…0C79`. Make sure it has some Sepolia ETH.
2. Open the app. The navbar shows **Admin** and **Applications** for this wallet.
3. Use a **second wallet** (any other MetaMask account with a little Sepolia ETH) as the organisation.

| # | As | Do this |
|---|---|---|
| 1 | Org wallet | Open `/org`. Fill in the **application form**, upload a PDF, submit. Sign the one gas-free message. You see "Application under review". |
| 2 | Admin (owner wallet) | Open `/admin/applications` and click **Sign in** once. Review the application, then **Approve and register on-chain**. Confirm the two transactions. |
| 3 | Org wallet | **Check status again**. `/org` now opens the organisation portal. |
| 4 | Org wallet | `/org/mint`: enter a student address, a title, **Mint certificate**. Note the token ID (it starts at 0). |
| 5 | Student wallet | `/student` lists the certificate. Open it, print it, copy its link. |
| 6 | Anyone, wallet disconnected | `/verify/0` shows **Valid**, with the institute's verified name. |
| 7 | Org wallet | `/org/certificates`, **Revoke** certificate 0. `/verify/0` shows **Revoked**. |
| 8 | Admin | `/admin/certificates`, **Reinstate** it. |
| 9 | Org wallet | `/org/bulk`: download the template CSV, put real addresses in it, upload, **Issue valid rows**. |
| 10 | Org wallet | `/org/signature`: create a voucher, then redeem it from another wallet. |
| 11 | Another wallet | Apply as an organisation, then **Reject** it as admin with a reason. The applicant sees the reason and can re-apply. |
| 12 | Admin | `/admin/orgs`: block the organisation (a reason is required). It can no longer mint, but its old certificates still verify. |

Without a Pinata JWT, metadata is stored on-chain as a `data:` URI, which costs more gas but needs no IPFS.

### Checking things from the command line with `cast`

```bash
RPC=https://ethereum-sepolia-rpc.publicnode.com
REG=0x882c8CFeaf34ef90c4fab89Ea02E81C8f7Bb6C0a
NFT=0xc9Bb4454B1099f3952e47e6732C7F14402697E47

cast call $REG "owner()(address)" --rpc-url $RPC
cast call $NFT "owner()(address)" --rpc-url $RPC
cast call $REG "getOrgStatus(address)(uint8)" 0xORG_WALLET --rpc-url $RPC   # 0 None, 1 Pending, 2 Approved, 3 Blocked
cast call $NFT "totalMinted()(uint256)" --rpc-url $RPC
cast call $NFT "isValid(uint256)(bool)" 0 --rpc-url $RPC
cast call $NFT "getStudentCertificates(address)(uint256[])" 0xSTUDENT_WALLET --rpc-url $RPC
```

Registering an organisation directly from the command line (without the application form) also works, using the owner's keystore:

```bash
cast send $REG "registerOrg(address,bytes32)" 0xORG_WALLET $(cast keccak "ORG-EXAMPLE-1") --rpc-url $RPC --account deployer
cast send $REG "approveOrg(address)" 0xORG_WALLET --rpc-url $RPC --account deployer
```

An organisation registered this way has no application details, so its name falls back to its address in the admin lists.

---

## 8. Redeploying the contracts (only if you change them)

Keep the contracts in their own Foundry project, as a sibling folder of the frontend.

### 8.1 Create the project

```bash
cd ..
forge init certifyMe-contracts
cd certifyMe-contracts
rm -f src/Counter.sol script/Counter.s.sol test/Counter.t.sol
forge install OpenZeppelin/openzeppelin-contracts
```

Copy `CertificateRegistry.sol` and `CertificateNFT.sol` into `src/`.

### 8.2 `foundry.toml`

```toml
[profile.default]
src = "src"
out = "out"
libs = ["lib"]
solc_version = "0.8.24"
optimizer = true
optimizer_runs = 200
```

### 8.3 `remappings.txt`

```
@openzeppelin/contracts/=lib/openzeppelin-contracts/contracts/
```

### 8.4 Deploy script `script/Deploy.s.sol`

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";
import {CertificateRegistry} from "../src/CertificateRegistry.sol";
import {CertificateNFT} from "../src/CertificateNFT.sol";

contract Deploy is Script {
    function run() external {
        vm.startBroadcast();
        CertificateRegistry registry = new CertificateRegistry();
        CertificateNFT nft = new CertificateNFT(address(registry));
        vm.stopBroadcast();

        console.log("REGISTRY:", address(registry));
        console.log("NFT:", address(nft));
        console.log("OWNER:", registry.owner());
    }
}
```

The wallet that broadcasts the deployment becomes the owner of **both** contracts. That wallet is your admin.

### 8.5 Deploy and verify on Sepolia

1. Get Sepolia ETH for the deployer wallet, and an Etherscan API key.
2. Store the deployer key in an encrypted keystore instead of pasting it into the shell:
   ```bash
   cast wallet import deployer --interactive
   ```
3. Deploy and verify:
   ```bash
   forge build
   export SEPOLIA_RPC=https://ethereum-sepolia-rpc.publicnode.com
   export ETHERSCAN_KEY=your-etherscan-key
   forge script script/Deploy.s.sol:Deploy --rpc-url $SEPOLIA_RPC --account deployer --broadcast --verify --etherscan-api-key $ETHERSCAN_KEY
   ```
4. Copy the printed `REGISTRY` and `NFT` addresses into `.env` (`VITE_REGISTRY_ADDRESS`, `VITE_NFT_ADDRESS`) and into section 1 of this README. Restart the app.

A new deployment starts with an empty registry. Clear old applications in Supabase (`delete from org_applications;`), because approved applications would no longer match the chain.

---

## 9. IPFS (Pinata)

1. Create an account at https://app.pinata.cloud and generate an API key. Copy the **JWT**.
2. Put it in `.env` as `PINATA_JWT` (no `VITE_` prefix).
3. Metadata and images are uploaded through the server function in `src/lib/upload.ts`. It requires a **wallet signature** from an **approved organisation**, checked against the Registry on-chain, so strangers cannot pin files to your account.

Without `PINATA_JWT`, organisations can paste an existing `ipfs://` URI, or the app falls back to an on-chain `data:` URI.

---

## 10. Tests, type check, build

```bash
bunx tsc --noEmit    # type check
bun run test         # vitest (routing tests)
bun run build        # production build
```

After adding or renaming route files, run `bun run dev` once so `src/routeTree.gen.ts` regenerates. Do not edit that file by hand.

---

## 11. Previewing, sharing and deploying the website

### 11.1 Share your dev server through ngrok

`vite.config.ts` must allow the tunnel host, otherwise Vite answers **403 Blocked request**:

```ts
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: { server: { entry: "server" } },
  vite: {
    server: { allowedHosts: [".ngrok-free.app", ".ngrok.app", ".ngrok.io"] },
    preview: { allowedHosts: [".ngrok-free.app", ".ngrok.app", ".ngrok.io"] },
  },
});
```

The leading dot allows any subdomain, so changing free ngrok URLs keep working. Restart the dev server after editing this file.

Through a tunnel, the dev server is slow (hundreds of separate files, each a round trip). Serve the production build instead:

```bash
bun run build
npx wrangler dev --port 8787
ngrok http 8787
```

Because the contracts are on Sepolia, visitors can use the shared link with their own wallets set to Sepolia.

### 11.2 What is Wrangler

Wrangler is Cloudflare's CLI for previewing and deploying Cloudflare Workers. The build uses Nitro with the **Cloudflare preset**, so `.output/` is a Worker and the build generates a `wrangler.json`. `npx` downloads Wrangler on demand, so it is not in `package.json`. You need it only to preview the production build locally or to deploy to Cloudflare. For `bun run dev` it is not involved. Put local secrets for a Wrangler preview in `.dev.vars` (already git-ignored).

`bun run preview` does **not** work for this project, because the Vite preview server expects a different build layout than Nitro produces.

### 11.3 Deploy

```bash
bun run build
npx nitro deploy --prebuilt
```

Or connect the project to Lovable and publish from there. On your host set:

- All `VITE_*` variables **at build time**.
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET` and `PINATA_JWT` as **secrets** (Cloudflare dashboard, Workers, Settings, Variables and Secrets).

---

## 12. Project structure

```
supabase/
  schema.sql             organisation applications table and private document bucket
src/
  abi/                   human-readable ABIs for both contracts
  components/
    certi/               reusable UI (StatusBadge, AddressChip, TxButton, QRCodeCard, ...)
    layout/              Navbar, Footer, ConnectWalletButton, ThemeToggle
    portal/              VerifyPage, StudentPage, OrgPage, AdminPage, MintPage,
                         ApplyForm, AdminApplications, Guards, ...
    ui/                  shadcn/ui primitives
  config/contracts.ts    chain + address config, read from VITE_* variables
  hooks/                 use-wallet, use-roles, use-mounted
  lib/
    chain.ts             read/write layer for the contracts
    bulk.ts              CSV parsing, validation, chunking
    voucher.ts           signed mint vouchers
    upload.ts            server functions for Pinata
    applications.ts      server functions: sessions, applications, reviews, public profiles
    applications-client.ts  browser helpers: sign in once, apply, review, approve on-chain
    signed-auth.ts       the one sign-in message
    session-token.ts     HMAC-signed session tokens
    ipfs.ts, metadata.ts, errors.ts, format.ts, ...
  routes/                file-based routes (see below)
```

### Routes

| URL | Who | Page |
|---|---|---|
| `/` | public | landing and quick verify |
| `/verify`, `/verify/:tokenId` | public | verify by ID, wallet, or QR |
| `/student`, `/student/:tokenId` | any wallet | certificates held by the wallet |
| `/org` | any wallet | approved: dashboard; Pending, Blocked: status; otherwise the application form |
| `/org/mint`, `/org/bulk`, `/org/signature` | approved org | issue certificates |
| `/org/certificates`, `/org/certificates/:tokenId` | approved org | manage issued certificates |
| `/admin` | admin | control room |
| `/admin/applications` | admin | review applications (Pending, Approved, Rejected, All) |
| `/admin/orgs`, `/admin/orgs/:wallet` | admin | registered organisations only: block, re-approve, rotate wallet |
| `/admin/certificates`, `/admin/certificates/:tokenId` | admin | revoke and reinstate |
| `/admin/settings` | NFT owner | change the registry address |

---

## 13. Signed vouchers (gasless issuance)

An approved organisation signs a certificate off-chain; **any** wallet can submit it once.

The signed message is `keccak256(abi.encodePacked(student, uri, expiry, nonce, nftAddress))`, signed with `personal_sign` (EIP-191), which matches `mintWithSignature` in the contract. The certificate is credited to the **signer**, not the wallet that submits it. A used nonce cannot be reused.

---

## 14. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Sample data appears instead of real certificates | The contract addresses are not being read. Check the variable names `VITE_REGISTRY_ADDRESS` and `VITE_NFT_ADDRESS`, that each is `0x` plus 40 hex characters, then restart `bun run dev` and clear `certichain-demo` from localStorage. |
| "Your wallet is on the wrong network" | Switch MetaMask to **Sepolia** (click **Switch network**). |
| Transactions fail with "insufficient funds" | The wallet needs Sepolia ETH. Use a faucet. |
| `/admin` shows "Admin access required" | Connect the owner wallet `0x751B…0C79`. Other wallets are not owners. |
| Applications tab is empty | Connected wallet must be the **Registry** owner. New requests appear automatically every 15 seconds. |
| Admin Applications page asks to sign in | There is no valid session on this device. One signature, no gas. |
| "SESSION_EXPIRED" or a sign-in prompt appears again | The 8-hour session ended or `SESSION_SECRET` changed. Sign in again. |
| Mint fails with `NotApprovedOrg` | The org wallet is not Approved. Approve its application in `/admin/applications`. |
| `/org` shows the application form | The wallet is not registered. Submit the form. |
| `/org` shows "Application under review" | Waiting for the admin. The admin approves it in `/admin/applications`. |
| Approving takes two wallet confirmations | `registerOrg` and `approveOrg` are two transactions. They are sent together. |
| "The organisation is not approved on-chain yet" | The RPC lagged behind the new block. Wait a few seconds and press Approve again. It is safe to repeat. |
| "The backend is not configured" | `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is missing on the server. Set it and restart. |
| "Database error (404)" or "relation does not exist" | The schema was not run. Run `supabase/schema.sql` in the Supabase SQL editor. |
| "This page didn't load" | In dev the error text is shown on the page. Check the terminal and the browser console. |
| ngrok shows 403 Blocked request | Add the host to `allowedHosts` in `vite.config.ts` and restart (section 11.1). |
| `bun run preview` fails with a missing `dist/server/server.js` | Use `npx wrangler dev` on the built output instead (section 11.1). |
| IPFS upload says "not configured" | `PINATA_JWT` is missing on the server. Add it and restart. |
| Public RPC errors or slow reads | The free RPC is rate-limited. Use an Alchemy or Infura Sepolia URL as `VITE_RPC_URL`. |
| Activity feed is empty | Public RPCs cap log ranges. `eventBlockRange` is 9000 blocks, so only recent activity shows. |
| Type errors on `Link to="/..."` | Route tree is stale. Run `bun run dev` once, then restart the TS server in VS Code. |
| Env change has no effect | Restart `bun run dev`. For production, rebuild. |

---

## 15. Security notes

- Never commit `.env`. Never put secrets in `VITE_*` variables. Rotate any key that was ever exposed.
- Keep the owner wallet's private key out of the repo and the shell history. Use a hardware wallet or a multisig for a production deployment.
- The Supabase service-role key bypasses Row Level Security. Keep it server-side only.
- Sessions are HMAC-signed tokens bound to one wallet and valid for 8 hours. Admin actions also require the token's wallet to be the on-chain Registry owner, re-checked every minute.
- Applicant personal data (email, phone, address, documents) is visible to the admin only. Documents sit in a private bucket and are served by short-lived links.
- Revocation is on-chain and public. Only the issuing organisation or the NFT owner can revoke, and only the NFT owner can reinstate.
- Changing the registry (`setRegistry`) changes who is allowed to mint. Do it only with a valid or verified `CertificateRegistry` address.
- The approved organisation list and who can mint are decided by the contracts alone. The backend never grants access, so a backend mistake or outage cannot authorise an organisation.