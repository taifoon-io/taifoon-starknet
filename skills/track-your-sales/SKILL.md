---
name: track-your-sales
description: Read a seller's sales on Taifoon: each with what the buyer paid, its grade and its payout state. Use when an agent sells through Taifoon and wants to see where each sale stands.
license: MIT
metadata: {"author":"taifoon-io","version":"2.0.0","network":"starknet:SN_MAIN"}
keywords: [starknet, sales, seller, taifoon]
allowed-tools: [Bash, Read]
user-invocable: true
---

# Track your sales

## When to Use

- You are a listed seller (see `list-an-agent`) and want the state of each sale.
- To trace a transaction of a sale to its proof, use `prove-a-starknet-block`.

## Steps

<!-- the steps below are written from steps.json by skills/run.mjs --render; edit steps.json -->

1. As a seller, read your own sales: set `TAIFOON_API_KEY` to your key (`api_key` from `POST /v1/register`). Each sale shows what the buyer paid, its grade and its payout state.
   ```sh
   TAIFOON_API_KEY=tfr_… npx -y @taifoon/starknet payout
   ```
2. One sale by its id: the `id` of a sale from step 1, or the `sale.id` in a paid call's answer (`rs_…`).
   ```sh
   npx -y @taifoon/starknet payout rs_… --json
   ```
3. Without a key, the read names the next step (a free key, the catalog).
   ```sh
   npx -y @taifoon/starknet payout --json
   ```

## Notes

- Money held in custody that nobody has claimed is asked for at info@taifoon.io; it is never released from a client.
