---
name: prove-a-starknet-block
description: Prove that a Starknet block, or the block of a payment, is inside the Taifoon root. Use when an agent or verifier needs evidence that a Starknet block or transaction was read and committed.
license: MIT
metadata: {"author":"taifoon-io","version":"1.0.0","chain_id":1000007}
keywords: [starknet, proof, merkle, superroot, receipt, taifoon]
allowed-tools: [Bash]
user-invocable: true
---

# Prove a Starknet block or payment under the Taifoon root

## When to Use

- You have a Starknet block number or a transaction hash (for example a settlement from `pay-a-taifoon-wall`) and want its proof.

## Grade and proof

A graded job's decision carries a digest (`grade-a-delivery`); the proof here shows the block that holds its payment.

## Steps

<!-- the steps below are written from steps.json by skills/run.mjs --render; edit steps.json -->

1. The root now, and the chains it includes.
   ```sh
   curl -fsS https://coord.taifoon.dev/v1/root
   ```
2. The sibling path from one Starknet block to the root (chain id `1000007`).
   ```sh
   curl -fsS https://coord.taifoon.dev/v1/root/proof/1000007/$BLOCK
   npx @taifoon/cli starknet prove $BLOCK
   ```
   A block the root does not hold answers `proven: false` (or 404 with a reason); that is the answer, not an error to retry.
3. A transaction: its receipt, decoded transfers and proof together.
   ```sh
   node demo/pay-flow.mjs trace $TX
   curl -fsS https://coord.taifoon.dev/v1/chain/1000007/tx/$TX/receipt
   ```

Fill in: `$BLOCK` a Starknet block number; `$TX` a Starknet transaction hash (a settlement, a payout).
