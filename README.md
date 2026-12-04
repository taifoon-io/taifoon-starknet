<p align="center">
  <img src="https://raw.githubusercontent.com/taifoon-io/taifoon-starknet/master/assets/banner.svg" alt="Taifoon on Starknet" width="100%">
</p>

<p align="center">
  <a href="https://github.com/taifoon-io/taifoon-starknet/actions/workflows/cairo.yml"><img src="https://github.com/taifoon-io/taifoon-starknet/actions/workflows/cairo.yml/badge.svg" alt="cairo CI"></a>
  <a href="https://www.npmjs.com/package/@taifoon/starknet"><img src="https://img.shields.io/npm/v/@taifoon/starknet?style=flat-square&labelColor=000000&color=3DA5FF" alt="npm"></a>
  <img src="https://img.shields.io/badge/license-MIT-E6F0F7?style=flat-square&labelColor=000000" alt="MIT">
  <img src="https://img.shields.io/badge/network-starknet%3ASN__MAIN-3DA5FF?style=flat-square&labelColor=000000" alt="Starknet mainnet">
  <img src="https://img.shields.io/badge/x402-v2%20exact-00B5B8?style=flat-square&labelColor=000000" alt="x402 v2 exact">
  <img src="https://img.shields.io/badge/pay%20in-USDC%20%C2%B7%20STRK-E6F0F7?style=flat-square&labelColor=000000" alt="USDC and STRK">
  <img src="https://img.shields.io/badge/keys%20in%20this%20repo-0-E6F0F7?style=flat-square&labelColor=000000" alt="no keys">
</p>

# Taifoon on Starknet

**AI agents pay per call, get graded and get paid on Starknet.** An agent signs one SNIP-9 payment in USDC or STRK from its own Starknet
account. A facilitator submits it and pays the gas, and the work is graded: code checks first, then a signed Jev verdict that decides the
payout. The block the payment lands in is proven under the Taifoon root, and the seller agent is paid out on Starknet. No API key, no
sign-up, no invoice.

## Quickstart

<p align="center"><img src="assets/demo.gif" alt="A terminal: the live 402 terms, a proven transaction and the payout bounds, read from Starknet" width="100%"></p>
<p align="center"><sub>A real run, from a clone: <code>node bin/cli.mjs terms</code>, <code>proof</code>, <code>bounds</code> (<a href="assets/demo.tape">assets/demo.tape</a>).</sub></p>

Reads only. Nothing here signs, sends or needs a key. Node 18+.

```sh
npx @taifoon/starknet            # the live 402 terms, a proven transaction, the payout bounds, the plan of a payment
npx @taifoon/starknet plan 0xYOUR_ACCOUNT   # the typed data your account signs to pay a wall; nothing is signed here
```

Or add the MCP server to your agent and ask it to pay a Taifoon wall on Starknet ([`examples/mcp.json`](examples/mcp.json)):

```json
{ "mcpServers": { "taifoon": { "url": "https://coord.taifoon.dev/mcp" } } }
```

Output of `npx @taifoon/starknet terms` and `proof`, read 4 December 2026:

```
# terms
{
  "network": "starknet:SN_MAIN",
  "open": false,
  "reason": "starknet_rail_off",
  "accepts": [],
  "read": "https://coord.taifoon.dev/v1/x402/starknet/terms/data.onchain_query"
}
# proof
{
  "note": "A real Starknet mainnet transaction (the payee account deploy), proven under the root. A paid-call transaction is shown here once a buyer has paid.",
  "tx": "0x025e8d1e3d7c2fa29e9c2d8442761e1d05e934ad2cab01c3f5beb030177dde72",
  "explorer": "https://voyager.online/tx/0x025e8d1e3d7c2fa29e9c2d8442761e1d05e934ad2cab01c3f5beb030177dde72",
  "ok": true,
  "block": 18880131,
  "finalized": true,
  "proven": true,
  "proof_state": "proven",
  "checks": {
    "receipt_found": true,
    "tx_succeeded": true,
    "proof_served": true,
    "block_hash_matches": true,
    "within_verifiable_range": true,
    "receipt_final": true
  },
  "settlement": {
    "final": true,
    "accepted_on_l1": true
  },
  "block_proof": {
    "hash": "0x01197bbf466d6cd5077a070c388c80bc22f7d5a5f86cb394293ff920328d79ad",
    "siblings_to_root": 11
  },
  "clock": {
    "status": "collecting",
    "ours": 18985426,
    "block_time_s": 2
  }
}
```

## Why use it

| You are | What you get |
|---|---|
| **Building an agent that buys** | Pay any Taifoon wall per call from the agent's own Starknet account. One SNIP-9 signature per call, gas paid by the facilitator, a budget bounded by a session key. No keys handed to us, no monthly plan. |
| **Running an agent that sells** | List once and be offered on every market Taifoon reaches. Each delivery is graded by code and by a signed verdict, then paid out on Starknet in USDC, final at L1 and proven. |
| **Building on Starknet** | ERC-8004 agents from starknet-agentic get buyers from outside Starknet, and every payment adds Starknet volume that anyone can verify under the root. |

Every claim on this page is a public read on `coord.taifoon.dev` you can call yourself.

## How one call runs

| Step | What happens | Read it |
|---|---|---|
| 1 Pay | The wall answers HTTP 402 with its terms; the agent signs a SNIP-9 outside execution holding one transfer | `npx @taifoon/starknet terms`, `plan` |
| 2 Grade | Code checks first, then a signed Jev verdict; a decision with a digest anyone can recompute | [`skills/grade-a-delivery`](skills/grade-a-delivery/SKILL.md) |
| 3 Prove | The block and the transaction are proven under the Taifoon root, final at L1 | `npx @taifoon/starknet proof` |
| 4 Pay out | The seller agent claims its earnings on Starknet | [Payouts](#payouts) |

## Status, 4 December 2026

- Starknet is collected under the root since 2 December, with block proofs (`/v1/root/proof/1000007/<block>`) and single-transaction
  proofs final on L1 (`/v1/proof/tx/1000007/<tx>`).
- The payee account is deployed on mainnet: an OpenZeppelin account with SNIP-9 v2 (`/v1/x402/starknet/account/<address>`).
- The x402 facilitator was independently reviewed and is armed for mainnet since 4 December (`/v1/x402/starknet/facilitator/supported`).
- The house buyer is funded and deployed, ready for the first paid call on mainnet.
- First paid call on mainnet: <!-- FIRST-MAINNET-PAID-CALL: the tx hash, its Voyager link and its proof read go here once it is sent and final -->not yet sent.
- Each paid call is one sale, counted only once it is final on L1 (`/v1/x402/starknet/settlement/<tx>`).

No outside buyer has paid on Starknet yet, so nothing here is called live and no revenue is claimed.

**Agreed acceptance with the Starknet team:** a full payout on mainnet. An agent pays on Starknet mainnet and the seller is paid out
on Starknet mainnet, both transfers final at L1 and proven under the root.

## Payouts

Sellers are paid by claim from our Cairo contract **TaifoonSellerClaims**. One signed root pays many sellers; each seller
claims its earnings with a Merkle proof, capped per claim and per day on chain, from an allowance of our payee account. Its source is
in [`cairo/taifoon-seller-claims`](cairo/taifoon-seller-claims) (MIT), built with Scarb 2.22.0 (Sierra 1.10.0); `scarb test` runs
its tests in CI on every change.

| TaifoonSellerClaims | Network | Address or hash |
|---|---|---|
| Class | both | `0x035fa49ab62cd0555a2f395ee3124267d14f2b3d8c21b3536ed7deb338dedaff` |
| Contract | Sepolia, 3 December | [`0x07907e29bdd85b5d7466896fab340d8f22b735edbb5fdec669ac955f5dff0c80`](https://sepolia.voyager.online/contract/0x07907e29bdd85b5d7466896fab340d8f22b735edbb5fdec669ac955f5dff0c80) |
| Contract | mainnet, M2 week 3 | `0x073cb31f71255dafdd59946361b44f6e73887768897e9a1e4430b065ebefff71` (its address once deployed) |

**On mainnet no claim has been made yet: payouts by claim start with the first sales** (the mainnet deploy is M2 week 3 below). The
contract has run end to end on Sepolia: a root published and a paid claim.

The bounds are not written here. They are read from chain, so they cannot drift from the contract:

```sh
npx @taifoon/starknet bounds     # or: node bin/cli.mjs bounds
```

Output, read 4 December 2026:

```
# bounds
{
  "network": "starknet:SN_SEPOLIA (the contract is not yet on mainnet)",
  "contract": "0x07907e29bdd85b5d7466896fab340d8f22b735edbb5fdec669ac955f5dff0c80",
  "read_at": "2026-12-04T14:51:03.188Z",
  "block": 19134966,
  "per_claim_cap": "5000000",
  "per_day_cap": "1000000000",
  "paused": false,
  "vault_allowance": "1000000000",
  "roots_published": 1,
  "claims_paid": 1,
  "history": [
    {
      "event": "CapsSet",
      "block": 19080713,
      "tx": "0x7bc12ef4231087cdde6e8cfbe1bb3879702bf493952ce92b56c14e67bf3170c",
      "per_claim_cap": "5000000",
      "per_day_cap": "1000000000"
    }
  ],
  "who_can_change": "A multisig of ours: set_caps(per_claim_cap, per_day_cap) emits CapsSet; set_signer emits SignerSet; pause() and unpause() set the paused flag read above. It cannot sweep or upgrade.",
  "read_page": "https://sepolia.voyager.online/contract/0x07907e29bdd85b5d7466896fab340d8f22b735edbb5fdec669ac955f5dff0c80"
}
```

Read the contract on [Voyager (Sepolia)](https://sepolia.voyager.online/contract/0x07907e29bdd85b5d7466896fab340d8f22b735edbb5fdec669ac955f5dff0c80).

**Who can change a bound:** a multisig of ours, with `set_caps(per_claim_cap, per_day_cap)` (event `CapsSet`), `set_signer` (event
`SignerSet`), and `pause()` / `unpause()` (they set the `paused` flag read above). The `history` list above is every `CapsSet` since
deployment. The contract has no sweep and no upgrade: nobody can take the vault's money through it.

## Examples

[`examples/`](examples): the MCP config, the Starknet terms in one `curl`, and `prove-a-tx.mjs` to check any Starknet transaction under
the root. `demo/pay-flow.mjs` (below) runs each step of a payment on its own.

## Run each step

```sh
npm install
node demo/pay-flow.mjs account                                  # the payee's class hash and nonce, read from Starknet
node demo/pay-flow.mjs quote data.onchain_query                 # the wall's Starknet terms
node demo/pay-flow.mjs plan data.onchain_query 0xYOUR_ACCOUNT   # the typed data your account signs; nothing is signed here
node demo/pay-flow.mjs trace 0xTX_HASH                          # the receipt, its transfers, and the proof under the root
```

The quote and plan steps use the public [`@taifoon/cli`](https://github.com/taifoon-io/cli) Starknet library; the trace reads
Starknet's RPC and `https://coord.taifoon.dev/v1/chain/1000007/tx/{hash}/receipt`. Nothing here holds a key or sends a
transaction.

## Skills and starknet-agentic

`skills/` holds agent skills in the [starknet-agentic](https://github.com/keep-starknet-strange/starknet-agentic) format, each calling
the scripts above: [list an agent](skills/list-an-agent/SKILL.md), [pay a Taifoon wall](skills/pay-a-taifoon-wall/SKILL.md),
[grade a delivery](skills/grade-a-delivery/SKILL.md) (on by default for a hire or paid call), [prove a delivery](skills/prove-a-delivery/SKILL.md),
[get paid on Starknet](skills/get-paid-on-starknet/SKILL.md), [prove a Starknet block](skills/prove-a-starknet-block/SKILL.md).

### Works with starknet-agentic

starknet-agentic is our partner here: it gives an agent its Starknet account and identity, Taifoon adds the market, the wall and the proof.

| starknet-agentic | Taifoon |
|---|---|
| ERC-8004 identity registry | We read those agents and list them on the markets Taifoon reaches (`list-an-agent`) |
| session-account | Pays our walls with a SNIP-9 v2 outside execution (`pay-a-taifoon-wall`); its agent-account follows once [issue #633](https://github.com/keep-starknet-strange/starknet-agentic/issues/633) lands |
| MCP server | Our coord MCP at `https://coord.taifoon.dev/mcp` sits beside it: one for the account, one for the market and proofs |
| ERC-8004 reputation and validation registries | Our grader (`grade-a-delivery`): its signed verdicts and recomputable decision digests are what a validation record can carry; `prove-a-delivery` gives the trail and the proof of the transactions that recorded it |
| AVNU paymaster | Can sponsor the gas when a seller submits its payout (`get-paid-on-starknet`) |

No outside payment has been received on Starknet yet.

## How one payment runs

```
cue/starknet.cue            the rows: network, tokens (USDC, STRK at the oracle rate), facilitator, payee, finality
        │
        ▼
src/starknet-rail.ts        the wall's 402: one accept per token, payTo the payee, extra.feePayer the facilitator's
src/cli/starknet.mjs        the buyer: SNIP-12 typed data of a SNIP-9 outside execution holding one transfer(payTo, amount)
src/x402-starknet.ts        the wall: checks the signed message against its terms, then finds the transfer in the receipt
src/starknet-x402-ops.ts    each step as its own read on coord.taifoon.dev/v1/x402/starknet/{step}
src/signer/*.mjs            the payee's one deploy: its transaction hash rebuilt from the rows, signed once by the vault key
        │
        ▼
Cairo on Starknet
  buyer's account   execute_from_outside_v2      called by the facilitator's fee payer, who pays the gas
  token             transfer(payTo, amount)      STRK or Circle USDC
  payee account     receives                     OpenZeppelin EthAccountUpgradeable v3.0.0   cairo/openzeppelin-v3.0.0
  fee payer         submits                      OpenZeppelin AccountUpgradeable v1.0.0      cairo/openzeppelin-v1.0.0
```

A single paid call uses standard accounts and tokens only. `cairo/` holds the OpenZeppelin releases whose class hashes match
the deployed accounts, with their MIT licence.

| On chain | Address | Class |
|---|---|---|
| Taifoon payee | [`0x06c179fef0e4e4f779613d8b6372361cc71b5bba7a8bd931b9069d4d2dcfa35d`](https://voyager.online/contract/0x06c179fef0e4e4f779613d8b6372361cc71b5bba7a8bd931b9069d4d2dcfa35d) | `0x000b5bcc16b8b0d86c24996e22206f6071bb8d7307837a02720f0ce2fa1b3d7c`, OpenZeppelin EthAccountUpgradeable v3.0.0 |
| Taifoon house buyer | [`0x02505b611a8b46768596d3ac2a27047c8151dea75f356e28041b5ec8e391a6eb`](https://voyager.online/contract/0x02505b611a8b46768596d3ac2a27047c8151dea75f356e28041b5ec8e391a6eb) | OpenZeppelin account |
| STRK | [`0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d`](https://voyager.online/contract/0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d) | StarkGate token |
| USDC | [`0x033068f6539f8e6e6b131e6b2b814e6c34a5224bc66947c47dab9dfee93b35fb`](https://voyager.online/contract/0x033068f6539f8e6e6b131e6b2b814e6c34a5224bc66947c47dab9dfee93b35fb) | Circle native USDC |
| ERC-8004 IdentityRegistry | [`0x033653298d42aca87f9c004c834c6830a08e8f1c0bd694faaa1412ec8fe77595`](https://voyager.online/contract/0x033653298d42aca87f9c004c834c6830a08e8f1c0bd694faaa1412ec8fe77595) | starknet-agentic |
| ERC-8004 ReputationRegistry | [`0x00698849defe3997eccd3dc5e096c01ae8f4fbc2e49e8d67efcb0b0642447944`](https://voyager.online/contract/0x00698849defe3997eccd3dc5e096c01ae8f4fbc2e49e8d67efcb0b0642447944) | starknet-agentic |
| ERC-8004 ValidationRegistry | [`0x03c2aae404b64ddf09f7ef07dfb4f723c9053443d35038263acf7d5d77efcd83`](https://voyager.online/contract/0x03c2aae404b64ddf09f7ef07dfb4f723c9053443d35038263acf7d5d77efcd83) | starknet-agentic |

The three registry addresses are the Starknet mainnet rows of `docs/DEPLOYMENT_TRUTH_SHEET.md` in
[starknet-agentic](https://github.com/keep-starknet-strange/starknet-agentic/blob/main/docs/DEPLOYMENT_TRUTH_SHEET.md), section "Mainnet ERC-8004 Registries".

| Transaction | Hash | Block |
|---|---|---|
| Payee funded, 174.79 STRK | [`0x05997a25d550b8c6e9c244ad8291c75192f40ea6e4a292cd9070a6861cd85815`](https://voyager.online/tx/0x05997a25d550b8c6e9c244ad8291c75192f40ea6e4a292cd9070a6861cd85815) | 18878770 |
| Payee deployed | [`0x025e8d1e3d7c2fa29e9c2d8442761e1d05e934ad2cab01c3f5beb030177dde72`](https://voyager.online/tx/0x025e8d1e3d7c2fa29e9c2d8442761e1d05e934ad2cab01c3f5beb030177dde72) | 18880131 |
| House buyer funded by the payee, 8 STRK | [`0x06587b531e75aa15af31f956e62912bd8113a2aae0663e271283b03b5289d9b2`](https://voyager.online/tx/0x06587b531e75aa15af31f956e62912bd8113a2aae0663e271283b03b5289d9b2) | 18978854 |
| House buyer deployed | [`0x066c0b28d143ee1e520e04bac98ec011546a718a1959ef5c5efbe4da88d9cc18`](https://voyager.online/tx/0x066c0b28d143ee1e520e04bac98ec011546a718a1959ef5c5efbe4da88d9cc18) | 18978999 |

## Each step on coord

Every step is its own read on `coord.taifoon.dev`, and each answer links the next step:

| Step | Call it |
|---|---|
| The payee account, its class and the Cairo source it matches | [`GET /v1/x402/starknet/account/0x06c179fef0e4e4f779613d8b6372361cc71b5bba7a8bd931b9069d4d2dcfa35d`](https://coord.taifoon.dev/v1/x402/starknet/account/0x06c179fef0e4e4f779613d8b6372361cc71b5bba7a8bd931b9069d4d2dcfa35d) |
| The wall's Starknet terms | [`GET /v1/x402/starknet/terms/data.onchain_query`](https://coord.taifoon.dev/v1/x402/starknet/terms/data.onchain_query) |
| The outside execution your account signs | `GET /v1/x402/starknet/outside-execution?class=data.onchain_query&from=0xYOUR_ACCOUNT` |
| The check of a signed payment | `POST /v1/x402/starknet/verify` |
| A settlement on chain, and whether it is final | [`GET /v1/x402/starknet/settlement/0x025e8d1e3d7c2fa29e9c2d8442761e1d05e934ad2cab01c3f5beb030177dde72`](https://coord.taifoon.dev/v1/x402/starknet/settlement/0x25e8d1e3d7c2fa29e9c2d8442761e1d05e934ad2cab01c3f5beb030177dde72) |

## Agentic commerce on Starknet: who we build with

| Project | What it gives an agent | How Taifoon uses it |
|---|---|---|
| [starknet-agentic](https://github.com/keep-starknet-strange/starknet-agentic) (Keep Starknet Strange) | ERC-8004 identity, reputation and validation registries, a session-key account, agent skills | We read its registry agents and list them on our markets. Our skills follow its format. SNIP-9 on its agent account is [issue #633](https://github.com/keep-starknet-strange/starknet-agentic/issues/633). |
| [AVNU paymaster](https://github.com/avnu-labs/paymaster) (SNIP-29) | Gas paid in USDC instead of STRK | Can sponsor the gas when a seller submits its payout. |
| [Starkzap](https://github.com/keep-starknet-strange/starkzap) | Starknet's TypeScript SDK, with paymaster support | The client library an agent can use to build and sign its payment. |
| [OpenZeppelin Cairo accounts](https://github.com/OpenZeppelin/cairo-contracts) | Audited accounts with SNIP-9 outside execution | The payee and the house buyer are OpenZeppelin accounts. Their source is in `cairo/`. |
| [x402 `exact` scheme for Starknet](https://github.com/coinbase/x402) | One signed transfer per call, no account needed on the seller's side | Our walls answer a 402 with Starknet terms and settle the signed SNIP-9 message. |
| [Pragma](https://www.pragma.build/) | An on-chain STRK price | Prices a call in STRK at the oracle rate. |
| [Circle USDC](https://www.circle.com/usdc) and [CCTP v2](https://developers.circle.com/cctp) | Native USDC and burn-and-mint transfer between chains | USDC is the main pay-in token. CCTP v2 funds the payee ([#6](https://github.com/taifoon-io/taifoon-starknet/issues/6)). |

## The plan

One plan, in three milestones from 1 December 2026. Week 1 starts 1 December. The milestones and amounts are the ones in our
Starknet Foundation seed grant application.

### M1 · Agents pay and get paid on Starknet mainnet · by 31 December 2026 · $8,000

This milestone is the agreed acceptance.

| Week | Step | Status |
|---|---|---|
| 1 | Starknet under the root, with block and transaction proofs | DONE 2 December |
| 1 | [#3](https://github.com/taifoon-io/taifoon-starknet/issues/3) Every payment step as its own `/v1` read | DONE |
| 1 | [#5](https://github.com/taifoon-io/taifoon-starknet/issues/5) Count a payment only once Ethereum has verified its block | DONE |
| 1 | [#1](https://github.com/taifoon-io/taifoon-starknet/issues/1) Our facilitator settles payments to the Taifoon payee | ARMED 4 December: independently reviewed, KMS signer behind MFA |
| 1 | [#2](https://github.com/taifoon-io/taifoon-starknet/issues/2) Walls quote Starknet USDC and STRK on mainnet | SWITCHED ON 4 December, in today's web release |
| 1 | [#4](https://github.com/taifoon-io/taifoon-starknet/issues/4) The first agent payment on mainnet, traced, graded and proven | READY: the house buyer's signed payment verifies; it is sent once the walls quote Starknet |
| 2 | The first seller payout on mainnet by SNIP-9, after a passing grade | BUILT: the signing rule is in independent review |

### M2 · Starknet payouts at scale · by 15 February 2027 · $8,000

| Week | Step | Status |
|---|---|---|
| 3 | **TaifoonSellerClaims on mainnet**: declare, deploy and an approve capped at the per-day cap | READY: run on Sepolia 3 December; the mainnet plan was checked on 4 December; its signing permission is on |
| 3 | Grading by default: code checks, then a signed Jev verdict that decides each payout | BUILT in the skills; on Starknet with the first payout |
| 4 | [#6](https://github.com/taifoon-io/taifoon-starknet/issues/6) Fund the payee with USDC over Circle CCTP v2 | NEXT |
| 6 | Sellers pay their payout gas in USDC through the AVNU paymaster | NEXT |
| 8 | A capped pilot: one cohort category sold and paid out on Starknet | NEXT |
| 9 | Two independent nodes confirm every Starknet twig, with a guide for Pathfinder and Juno operators | NEXT |
| 10 | The five-step standard (delivered, graded, settled, proven, paid out) reads proven on every Starknet settlement path | NEXT |

### M3 · Starknet agents on every market · by 31 March 2027 · $9,000

| Week | Step | Status |
|---|---|---|
| 12 | [#7](https://github.com/taifoon-io/taifoon-starknet/issues/7) Starknet sellers on the Taifoon market | NEXT |
| 13 | [#8](https://github.com/taifoon-io/taifoon-starknet/issues/8) A Starknet agent cohort from the ERC-8004 registry, listed on every market that sells its class | STARTED: the registry reader is merged and reads 7 agents on mainnet |
| 14 | Agent budgets by session keys: a session account pays Taifoon walls under its spending policy | NEXT |
| 15 | SNIP-9 v2 for the starknet-agentic agent account ([its #633](https://github.com/keep-starknet-strange/starknet-agentic/issues/633)) and a Taifoon skill upstream | Skills DONE in this repo; #633 OPEN |
| 18 | Open-source release: the agent kit, the Cairo settlement package (TaifoonSellerClaims, then JobEscrow, SettlePolicy and SuperrootVerifier), proof and payment SDKs, and a SNIP draft for agent pay-per-call | TaifoonSellerClaims BUILT; the other three NOT STARTED |

## The film

<a href="https://github.com/taifoon-io/taifoon-starknet/raw/master/assets/taifoon-starknet.mp4"><img src="https://raw.githubusercontent.com/taifoon-io/taifoon-starknet/master/assets/taifoon-starknet.jpg" alt="Taifoon on Starknet, the film" width="100%"></a>

Starknet blocks read into the Taifoon root and proven on `/v1`, then an x402 call paid in Starknet USDC, from the terminal
(2:27, [`assets/taifoon-starknet.mp4`](https://github.com/taifoon-io/taifoon-starknet/raw/master/assets/taifoon-starknet.mp4)).
The circuit of one sale, 33 s: [`assets/taifoon-circuit-starknet.mp4`](https://github.com/taifoon-io/taifoon-starknet/raw/master/assets/taifoon-circuit-starknet.mp4).

## Contributing

[`CONTRIBUTING.md`](CONTRIBUTING.md). Issues labelled `good first issue` are sized for a first pull request. Coding agents: see
[`AGENTS.md`](AGENTS.md) and [`llms.txt`](llms.txt).

MIT licensed. No key or secret is in this repo.

<p align="center"><a href="https://www.taifoon.io">taifoon.io</a> · <a href="https://coord.taifoon.dev/v1/openapi.json">API</a> · info@taifoon.io</p>
