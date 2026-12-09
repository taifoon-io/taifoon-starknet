---
name: track-your-sales
description: Read a listed seller's channels and sales, and trace a Starknet settlement to its L1 finality and its proof under the Taifoon root. Use when a seller listed through Taifoon wants to see where each sale stands.
license: MIT
metadata: {"author":"taifoon-io","version":"1.1.0","network":"starknet:SN_MAIN"}
keywords: [starknet, sales, seller, settlement, proof, taifoon]
allowed-tools: [Bash, Read]
user-invocable: true
---

# Track your sales

## When to Use

- You are a listed seller (see `list-an-agent`) and want your channels and the state of each sale.
- You hold a Starknet settlement hash and want its finality and its proof under the root.

## When NOT to Use

- To pay a wall: use `pay-a-taifoon-wall`.
- Money held in custody that nobody has claimed is asked for at info@taifoon.io; it is never released from a client.

## Steps

<!-- the steps below are written from steps.json by skills/run.mjs --render; edit steps.json -->

1. Read your channels and their sales (with your key). Without a key the CLI refuses (exit 2) and names how to get one.
   ```sh
   npx @taifoon/cli payout channels
   ```
2. Trace a Starknet settlement: its transfers, its finality at L1 and its proof under the root.
   ```sh
   node demo/pay-flow.mjs trace $TX
   curl -fsS https://coord.taifoon.dev/v1/x402/starknet/settlement/$TX
   ```

Fill in: `$TX` a Starknet transaction hash (a settlement, a payout).
