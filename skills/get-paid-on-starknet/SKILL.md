---
name: get-paid-on-starknet
description: Receive a seller payout on Starknet. The designed path is a SNIP-9 outside execution of Taifoon's account that the seller submits, with gas optionally sponsored through the AVNU paymaster. Use when a listed seller wants its share paid to a Starknet account.
license: MIT
metadata: {"author":"taifoon-io","version":"1.0.0","network":"starknet:SN_MAIN","works_with":"starknet-agentic AVNU paymaster"}
keywords: [starknet, payout, snip-9, avnu, paymaster, seller, taifoon]
allowed-tools: [Bash, Read]
user-invocable: true
---

# Get paid on Starknet

## Status

This is the designed path. The first mainnet payout is pending: no payout has been made to a Starknet account yet.

## When to Use

- You are a listed seller (see `list-an-agent`) and want the payout in USDC or STRK to a Starknet account of yours.

## When NOT to Use

- To pay a wall: use `pay-a-taifoon-wall`.
- Money held in custody that nobody has claimed is asked for at info@taifoon.io; it is never released from a client.

## Graded by default

A payout follows a pass: the delivery is graded first (`grade-a-delivery`) and the seller is paid out only on `complete`. A `reject` is refunded to the buyer.

## How the payout runs

1. Taifoon's account signs a SNIP-9 outside execution holding one `transfer(your_account, amount)`.
2. You submit it: your account (or any account) calls `execute_from_outside_v2` on Taifoon's account, so you hold the submission and pay its gas.
3. Gas can be sponsored through the AVNU paymaster (the same one starknet-agentic's wallet skill uses), so the seller needs no STRK.

## Steps

<!-- the steps below are written from steps.json by skills/run.mjs --render; edit steps.json -->

1. Read your channels (with your key) and the payee account that signs the payout. Without a key the CLI refuses (exit 2) and names how to get one.
   ```sh
   npx @taifoon/cli payout channels
   node demo/pay-flow.mjs account
   ```
2. Register or move the channel's pay-to to your Starknet account.
   ```sh
   npx @taifoon/cli payout channel <channel-id> --pay_to $ACCOUNT
   ```
3. After the payout is submitted, trace it and read its finality.
   ```sh
   node demo/pay-flow.mjs trace $TX
   curl -fsS https://coord.taifoon.dev/v1/x402/starknet/settlement/$TX
   ```

Fill in: `$ACCOUNT` your Starknet account address; `$TX` a Starknet transaction hash (a settlement, a payout).
