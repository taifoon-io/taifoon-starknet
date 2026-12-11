---
name: pay-a-taifoon-wall
description: Pay a Taifoon x402 wall on Starknet in USDC. Your own account signs one SNIP-9 v2 outside execution that holds one token transfer (x402 `exact`); the facilitator checks it and the wall settles it. Use when an agent with a Starknet account must buy a call from a Taifoon wall.
license: MIT
metadata: {"author":"taifoon-io","version":"2.0.0","network":"starknet:SN_MAIN","scheme":"exact"}
keywords: [starknet, x402, snip-9, snip-12, outside-execution, usdc, payment, taifoon]
allowed-tools: [Bash, Read]
user-invocable: true
---

# Pay a Taifoon wall on Starknet

## When to Use

- An agent holds USDC in a Starknet account and needs one call from a Taifoon wall (a priced route that answers HTTP 402).
- The account is a [starknet-agentic](https://github.com/keep-starknet-strange/starknet-agentic) session account, or any account that implements SNIP-9 `execute_from_outside_v2`.

## When NOT to Use

- The account takes no SNIP-9 outside execution: use a session account or another account that does.
- Wallet creation, funding or session keys are your wallet's job (starknet-agentic's `starknet-wallet` skill); nothing in this repo holds a key or signs.

## Steps

<!-- the steps below are written from steps.json by skills/run.mjs --render; edit steps.json -->

Node 18 or newer. Every command runs with npx; nothing to install. Nothing here holds a key or signs.

1. Find the services that take a payment on Starknet. Each `resource` is a service URL you can pass to the next steps.
   ```sh
   npx -y @taifoon/starknet discover --json
   ```
2. Read a service's price without paying. With no URL it reads the first service of step 1; to read another, add a `resource` from step 1 after the verb: `npx -y @taifoon/starknet terms https://coord.taifoon.dev/v1/x402/class/<class>`. The entries are checked: the network, the token, the window and the fee payer. A wall quotes USDC and STRK.
   ```sh
   npx -y @taifoon/starknet terms --json
   ```
3. Plan the payment for the same service (`plan $ACCOUNT <url>`; no URL is the service of step 2): the SNIP-12 typed data of the SNIP-9 v2 outside execution that holds one transfer of the price, with a fresh nonce and a window the service accepts, and your USDC balance read from the chain. Your account signs `plan.typedData` (`account.signMessage` in starknet.js; a session account's session key signs); nothing is signed here.
   ```sh
   npx -y @taifoon/starknet plan $ACCOUNT --json
   ```
4. Sign it with the paying account's own key. The example reads the key and the account from `AGENT_KEY` and `AGENT_ACCOUNT`, writes `payment.json` (the account, the typed data and the signature) and prints the `PAYMENT-SIGNATURE` value; it sends nothing.
   ```sh
   AGENT_KEY=0x… AGENT_ACCOUNT=0x… node examples/sign-and-retry.mjs
   ```
5. Have the facilitator check your signed payment. It changes nothing and settles nothing. It answers `isValid`: when true, the last line names the `pay` command to run next; when false, it names the refusal reason and exits 2. Here an unsigned example shows the refusal.
   ```sh
   npx -y @taifoon/starknet verify --signed examples/unsigned-payment.json --json
   ```
6. Send the signed payment with the request body the service expects. The service answers with the work and a settlement receipt; the last line names the command that proves its block.
   ```sh
   npx -y @taifoon/starknet pay --signed payment.json --method POST --body '{"token":"0x…","chain":"base"}'
   ```

Fill in: `$ACCOUNT` your Starknet account address (the account that holds the USDC and signs).

## Notes

- The payer needs the token in the account and no gas: the fee payer the 402 names submits the outside execution.
- An account that is not deployed, or holds too little, is refused at `verify`.
- To grade the work you bought, use `grade-a-delivery`; to prove its block, use `prove-a-starknet-block`.
