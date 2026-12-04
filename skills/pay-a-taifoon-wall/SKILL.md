---
name: pay-a-taifoon-wall
description: Pay a Taifoon x402 wall from a Starknet account. The account signs a SNIP-9 v2 outside execution holding one token transfer (x402 `exact`), and the facilitator named in the 402 submits it and pays the gas. Use when an agent with a Starknet account must buy a call from a Taifoon wall.
license: MIT
metadata: {"author":"taifoon-io","version":"1.0.0","network":"starknet:SN_MAIN","scheme":"exact","works_with":"starknet-agentic session-account"}
keywords: [starknet, x402, snip-9, outside-execution, usdc, strk, payment, taifoon]
allowed-tools: [Bash, Read]
user-invocable: true
---

# Pay a Taifoon wall on Starknet

## When to Use

- An agent holds a Starknet account and needs one call from a Taifoon wall (a priced `/v1` route that answers HTTP 402).
- The account is a [starknet-agentic](https://github.com/keep-starknet-strange/starknet-agentic) **session-account** (or any account that implements SNIP-9 `execute_from_outside_v2`).

## When NOT to Use

- The wall does not list Starknet yet (step 1 says so). Nothing can be paid then.
- The account is starknet-agentic's agent-account: it does not take outside executions until its issue
  [#633](https://github.com/keep-starknet-strange/starknet-agentic/issues/633) lands. Use a session-account meanwhile.
- Wallet creation, funding or session keys: use starknet-agentic's `starknet-wallet` skill.

## Steps

<!-- the steps below are written from steps.json by skills/run.mjs --render; edit steps.json -->

```sh
npm install                                                    # in this repo; installs @taifoon/cli
```

1. Read the wall's Starknet terms. `open: true` with an `accepts` entry means the wall takes Starknet now; `ok: false` with a `reason` (such as `network_not_offered`) means it does not yet.
   ```sh
   node demo/pay-flow.mjs quote data.onchain_query
   curl -fsS https://coord.taifoon.dev/v1/x402/starknet/terms/data.onchain_query
   curl -fsS https://coord.taifoon.dev/v1/x402/starknet/facilitator/supported   # the facilitator's kinds and tokens
   ```
2. Build the typed data your account signs (unsigned; nothing is signed or sent here). Where the wall does not take Starknet yet, the answer is `ok: false` with its reason.
   ```sh
   node demo/pay-flow.mjs plan data.onchain_query $ACCOUNT
   ```
3. Sign `typed_data` with your account's own signer (`account.signMessage(plan.typed_data)` in starknet.js; with a session-account, the session key signs). CI stops here, at the unsigned plan.
4. Build the `PAYMENT-SIGNATURE` header and call the wall. `starknet.header(plan, signature)` from `@taifoon/cli/starknet` returns `{ header, request }`; send `request` with the header.
5. Check the settlement and its finality once the facilitator has submitted it.
   ```sh
   node demo/pay-flow.mjs trace $TX
   curl -fsS https://coord.taifoon.dev/v1/x402/starknet/settlement/$TX
   ```
6. Grade the delivery (default; skip it to opt out). See `grade-a-delivery`: the verdict decides whether the seller is paid out. A plain x402 wall charges when the call is paid, so the grade follows the payment.

Fill in: `$ACCOUNT` your Starknet account address; `$TX` a Starknet transaction hash (a settlement, a payout).

## Notes

- The payer needs the token (Circle USDC or STRK) in the account and no gas: the facilitator's fee payer submits the outside execution.
- The facilitator answers `supported` on `starknet:SN_MAIN` and is not armed yet; no outside payment on Starknet has been received. Treat this path as designed and verified up to the signed plan, not as live.
- Source of each step: `src/cli/starknet.mjs`, `src/x402-starknet.ts`, `src/starknet-x402-ops.ts`.
