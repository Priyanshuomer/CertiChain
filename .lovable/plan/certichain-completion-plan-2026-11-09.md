# CertiChain completion plan

## Build
- Complete the public experience: polished home, wallet-free certificate lookup by ID, student/org wallet search, QR scanning, shareable certificate details, metadata, recent checks, and useful not-found states.
- Add student and organisation portals with wallet/role guards, certificate lists/details, single issuance, CSV bulk issuance with row validation, batches of 25, retryable chunk results, and issued-certificate management.
- Add admin overview and organisation/certificate/settings screens with role-appropriate registry and NFT actions, registration codes, status management, certificate revocation/reinstatement, and activity history.
- Finish navigation and shared layouts so every promised URL resolves and all wallet/demo/live-chain states are clear.

## Verify
- Add focused tests for bulk batch sizing/validation and route matching, run the relevant tests, inspect build/runtime signals, and exercise the primary demo flows in the preview.
- Preserve the supplied contract behavior, especially token IDs beginning at 0, separate contract owners, and soulbound certificates.

## Technical approach
- Keep the existing TanStack Start, ethers, TanStack Query, semantic token CSS, and demo chain. Add file-based route modules and small shared page helpers; do not introduce a backend.
- Keep missing/placeholder contract addresses in demo mode. Live contract writes remain dependent on the user's deployed addresses and wallet.
