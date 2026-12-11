---
name: prove-a-starknet-block
description: Prove a Starknet block, or the block of a transaction, under the Taifoon root: the block hash, its siblings to the root and the twig root, read from the public proof API. Use when an agent must show that a transaction is on Starknet and in the root.
license: MIT
metadata: {"author":"taifoon-io","version":"2.0.0","network":"starknet:SN_MAIN"}
keywords: [starknet, proof, block, root, taifoon]
allowed-tools: [Bash, Read]
user-invocable: true
---

# Prove a Starknet block

Taifoon collects Starknet's blocks into one root with every other chain it follows. Each block has a proof anyone can check.

## Steps

<!-- the steps below are written from steps.json by skills/run.mjs --render; edit steps.json -->

1. The newest Starknet block under the Taifoon root, with its proof (its siblings to the root, the twig root).
   ```sh
   npx -y @taifoon/starknet prove --json
   ```
2. A block you name. A block that is not under the root says so and exits 2.
   ```sh
   npx -y @taifoon/starknet prove $BLOCK --json
   ```
3. A transaction you name: a `0x` transaction hash (a settlement `transaction` from `pay`) is read as a transaction, a plain number as a block. You get its receipt checks, its proof state and the proof of its block.
   ```sh
   npx -y @taifoon/starknet prove $TX --json
   ```

Fill in: `$BLOCK` a Starknet block number; `$TX` a Starknet transaction hash (a settlement from `pay`, or any transaction).

## Notes

- A block that is not under the root answers `proven: false`; that is the answer, not an error to retry.
- A transaction's proof carries its receipt checks and the proof state; a block is final once its state update is verified on Ethereum.
