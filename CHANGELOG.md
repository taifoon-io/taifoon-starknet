# Changelog

## Unreleased

- `discover` lists every Taifoon service that takes USDC on Starknet, not only the rail's door classes: every wall's Starknet offer is
  priced at the facilitator's minimum and settles.
- `plan` builds the payment for any service: a class wall by its class, any other service from the Starknet entry of its own 402.

## 0.2.0

- The verbs: `discover`, `terms`, `plan`, `verify`, `pay`, `grade`, `list`, `payout`, `prove`. With no verb it runs `discover`, `terms` and `prove` and pays nothing.
- `plan` returns the SNIP-12 typed data of the SNIP-9 v2 outside execution your own account signs (one transfer of the price, a fresh nonce, a window the service accepts) and reads your USDC balance from the chain. Nothing is signed.
- `verify` asks the facilitator to check a signed payment and reports its refusal reason, never a crash; `pay` sends it to the service.
- Every verb ends with one line to share: the public link to what it found, priced, graded or proved, or the next command to run.
- `--json` prints the answer alone, for scripts and agents; the skills run their steps with it.
- `prove` says when a block is not under the Taifoon root and exits 2; `verify` and `pay` exit 2 when the payment is refused.
- The package is a library too (`import … from '@taifoon/starknet'`).
- The network, the chain, the RPC (`STARKNET_RPC` overrides it), the USDC token and the facilitator come from the coord language (`scripts/vendor.mjs` into `coord-lang/starknet.json`, checked by `cue/starknet.cue`).
- Five skills, each run against production every day: `pay-a-taifoon-wall`, `grade-a-delivery`, `list-an-agent`, `track-your-sales`, `prove-a-starknet-block`.
- The words the CLI prints live in `src/words.json`. Published with provenance. The package no longer depends on `@taifoon/cli`.
- Removed: `proof` (now `prove`), `bounds`, and the demo scripts. The Cairo source of the seller-claims contract and its tests stay in the repo.

## 0.1.1

- `--json`, the CLI's text file, the sign example.

## 0.1.0

- First release: the live 402 terms, a proven transaction, the plan of a payment.
