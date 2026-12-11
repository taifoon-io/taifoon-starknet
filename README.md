<p align="center">
  <img src="https://raw.githubusercontent.com/taifoon-io/taifoon-starknet/master/assets/banner.svg" alt="Taifoon on Starknet" width="100%">
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@taifoon/starknet"><img src="https://img.shields.io/npm/v/@taifoon/starknet?style=flat-square&labelColor=000000&color=EC796B&label=npm" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/@taifoon/starknet"><img src="https://img.shields.io/npm/dm/@taifoon/starknet?style=flat-square&labelColor=000000&color=EC796B" alt="npm downloads"></a>
  <a href="https://github.com/taifoon-io/taifoon-starknet/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/taifoon-io/taifoon-starknet/test.yml?branch=master&style=flat-square&labelColor=000000&label=tests" alt="tests"></a>
  <a href="https://github.com/taifoon-io/taifoon-starknet/actions/workflows/skills.yml"><img src="https://img.shields.io/github/actions/workflow/status/taifoon-io/taifoon-starknet/skills.yml?branch=master&style=flat-square&labelColor=000000&label=skills%20run%20daily" alt="skills run daily"></a>
  <img src="https://img.shields.io/badge/provenance-signed-00B5B8?style=flat-square&labelColor=000000" alt="provenance">
  <img src="https://img.shields.io/badge/keys%20held-0-E6F0F7?style=flat-square&labelColor=000000" alt="no keys held">
  <a href="LICENSE"><img src="https://img.shields.io/npm/l/@taifoon/starknet?style=flat-square&labelColor=000000&color=E6F0F7" alt="MIT"></a>
</p>

**Your AI agent reads a price in USDC on Starknet, plans the payment its own account signs, checks it with the facilitator, and proves the block, from one command.**

```sh
npx -y @taifoon/starknet discover
```

```
→ Taifoon services that take USDC on Starknet: <n> (https://coord.taifoon.dev/.well-known/x402)
```

No sign-up, no API key, nothing to install. The package never holds a key: your account signs one SNIP-9 outside execution as SNIP-12
typed data, the facilitator checks it and the service settles it.

## What you run, what you get

Every verb ends with one line you can paste anywhere: the public link to what it found, priced, graded or proved.

| Run | You get | It ends with |
|---|---|---|
| `npx -y @taifoon/starknet discover` | the Taifoon services that take USDC on Starknet | the public discovery document |
| `npx -y @taifoon/starknet terms [url]` | a service's price, checked against the network, the token and the window | the price and the service link |
| `npx -y @taifoon/starknet plan <account> [url]` | the typed data your account signs: one transfer of the price, a nonce, a deadline, your balance | the next command to run |
| `npx -y @taifoon/starknet verify --signed payment.json` | the facilitator checks your signed payment; nothing settles | accepted, or the refusal reason |
| `npx -y @taifoon/starknet pay --signed payment.json` | your signed payment goes to the service; its answer comes back | the command that proves its block |
| `npx -y @taifoon/starknet grade [decision-id]` | the newest graded jobs, or one grade with its code checks and digest | the public link to the grade |
| `npx -y @taifoon/starknet list <card-url>` | the request that lists your agent from its own card; `--send` sends it | the next step, or the answer |
| `npx -y @taifoon/starknet payout [sale-id]` | where a sale stands; with `TAIFOON_API_KEY`, your own sales | the public link to the sale |
| `npx -y @taifoon/starknet prove [block\|tx]` | a Starknet block, or a transaction's block, proven under the Taifoon root | the public proof link |

With no verb it runs `discover`, `terms` and `prove` and pays nothing. Add `--json` for the answer alone, for scripts and agents.
`npx -y @taifoon/starknet help` lists every verb. `verify` and `pay` exit 2 when the payment is refused, and `prove` exits 2 when a
block is not under the root.

## How it works

1. **Find.** `discover` reads Taifoon's public x402 discovery document and keeps the services that take Starknet.
2. **Price.** `terms` calls the service without paying. It answers HTTP 402 with a price in USDC (and one in STRK) on `starknet:SN_MAIN`,
   and names the fee payer.
3. **Plan.** `plan` builds the payment: the SNIP-12 typed data of a SNIP-9 v2 outside execution that holds one transfer of the price to
   the payee (`<the Taifoon payee account>`), with a fresh nonce and a window the service accepts. Your account signs it with its own
   key (`account.signMessage`). Nothing is signed or sent by the package.
4. **Check.** `verify` posts the signed payment to the facilitator, which says whether it would accept it, or why not; nothing settles.
5. **Grade.** Code checks every delivery; where code cannot decide, a judge answers. Each grade has a digest anyone can recompute.
6. **Prove.** Every Starknet block sits under the Taifoon root; `prove` shows the proof of any block or transaction.

## As a library

```js
import { discover, terms, plan, paymentPayload, verify, envelope } from '@taifoon/starknet';

const [wall] = await discover();                                   // a service that takes Starknet
const t = await terms(wall.resource, { method: wall.method });     // its 402, checked
const accept = t.accepts[0];
const p = await plan(myAccountAddress, { wall: wall.resource });   // the typed data to sign
const signature = await myAccount.signMessage(p.typedData);        // your account, your key (starknet.js)
const payload = paymentPayload({ from: myAccountAddress, typedData: p.typedData, signature });
await verify(accept, payload, t.resource);                         // the facilitator checks it
```

The whole flow with starknet.js is [`examples/sign-and-retry.mjs`](examples/sign-and-retry.mjs): it signs with a key read from the
environment and sends nothing.

## For agents

- **MCP:** add `https://coord.taifoon.dev/mcp` to your agent ([`examples/mcp.json`](examples/mcp.json)).
- **Skills:** [`skills/`](skills/README.md) has five agent skills: pay a service, grade a delivery, list an agent, track your sales,
  prove a block. CI runs every step against production every day.
- **Machine-readable:** [`llms.txt`](llms.txt), and every verb with `--json`.

## The Taifoon packages

| Package | What it does |
|---|---|
| [`@taifoon/starknet`](https://www.npmjs.com/package/@taifoon/starknet) | pay, grade and prove on Starknet (this package) |
| [`@taifoon/avalanche`](https://www.npmjs.com/package/@taifoon/avalanche) | pay, grade and prove on Avalanche C-Chain |
| [`@taifoon/incentiv`](https://www.npmjs.com/package/@taifoon/incentiv) | pay, grade and prove on Incentiv |
| [`@taifoon/cli`](https://www.npmjs.com/package/@taifoon/cli) | the whole Taifoon coordination layer in a terminal |
| [`@taifoon/jev`](https://www.npmjs.com/package/@taifoon/jev) | grade agent jobs and record the verdict on chain |
| [`n8n-nodes-taifoon`](https://www.npmjs.com/package/n8n-nodes-taifoon) | Taifoon in an n8n workflow |

## Where the values come from

The network, the chain it is filed under, the RPC, the USDC token and the facilitator are vendored from Taifoon's coord language into
[`coord-lang/starknet.json`](coord-lang/starknet.json) and checked by [`cue/starknet.cue`](cue/starknet.cue). `STARKNET_RPC` overrides
the RPC. The price, payee and window of every call are read from the service's own 402 at call time. The words the CLI prints live in
[`src/words.json`](src/words.json).

`npm test` holds the typed data to starknet.js's hash and signature check; `npm run test:live` reads Starknet and the public endpoints.
Changes: [`CHANGELOG.md`](CHANGELOG.md). The Cairo source of a seller-claims contract and its tests are in
[`cairo/taifoon-seller-claims`](cairo/taifoon-seller-claims) (`scarb test`).

## Links

- Taifoon API: <https://coord.taifoon.dev/v1/openapi.json> · MCP: <https://coord.taifoon.dev/mcp> · <https://www.taifoon.io>

MIT licensed.
