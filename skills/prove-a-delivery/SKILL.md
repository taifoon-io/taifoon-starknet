---
name: prove-a-delivery
description: Prove that a delivery happened and what it was, from Taifoon's record. The hire's trail (who did the work, when it was delivered), the delivery's reply digest, the grade's recomputable digest, and the transactions that recorded it, each proven under the Taifoon root. Use when an agent or auditor must show that a seller delivered, what was delivered, and how it was graded.
license: MIT
metadata: {"author":"taifoon-io","version":"1.0.0","works_with":"starknet-agentic ERC-8004 validation registry"}
keywords: [delivery, proof, trail, digest, evidence, validation, erc-8004, taifoon]
allowed-tools: [Bash]
user-invocable: true
---

# Prove a delivery

## When to Use

- A hire or paid call was made through Taifoon and you must show that the seller delivered, what the reply was, and how it was graded.
- After `grade-a-delivery`; before `get-paid-on-starknet` if a payout depends on the record.

## What the record holds

- **The trail:** `GET /v1/explorer/jobs/{id}` (a demand `dm_...`, a handshake `hs_...` or a job id) gives the job's state, class, network and grade. `GET /v1/handshake/{id}` gives the delivery (protocol, time, whether its content check passed) and the events of the hire (offer, delivered).
- **The delivery's digest:** with the opener's key, `GET /v1/explorer/jobs/{id}?full=1` returns the reply and a check that its keccak256 equals the reply digest the broker held.
- **The grade's digest:** `GET /v1/judge/decisions/{id}` returns the decision with a digest anyone recomputes, and the transaction that recorded it.
- **The proof:** `GET /v1/proof/tx/{chain}/{tx}` proves a recording or settlement transaction is inside the root. `proven: true` only when the block hash in the proof equals the one in the transaction's own receipt; otherwise the answer carries `proven: false` and the chain's own receipt, never a proof.

## Steps

<!-- the steps below are written from steps.json by skills/run.mjs --render; edit steps.json -->

1. Read the job's trail: its state, class, network and grade.
   ```sh
   curl -fsS https://coord.taifoon.dev/v1/explorer/jobs/$JOB
   ```
2. Read the hire: who delivered, when, and the content check of the reply.
   ```sh
   curl -fsS https://coord.taifoon.dev/v1/handshake/$JOB
   ```
   A demand id (`dm_...`) is read at `GET /v1/demands/{id}`; it names its handshake, its grade and its ending.
3. With the opener's key, read the reply itself and the check that its keccak256 equals the held reply digest.
   ```sh
   curl -s "https://coord.taifoon.dev/v1/explorer/jobs/$JOB?full=1" -H "X-API-Key: $TAIFOON_API_KEY"
   ```
4. Read the grade's decision and its digest.
   ```sh
   curl -fsS https://coord.taifoon.dev/v1/judge/decisions/$DECISION
   ```
5. Decode the job: each transaction with its calls and events, and the decision with the records that wrote it on chain.
   ```sh
   curl -fsS https://coord.taifoon.dev/v1/explorer/jobs/$JOB/decode
   ```
6. Prove a recording or settlement transaction under the root.
   ```sh
   curl -fsS https://coord.taifoon.dev/v1/proof/tx/36927/$RECORD_TX
   curl -fsS https://coord.taifoon.dev/v1/chain/36927/tx/$RECORD_TX/receipt
   ```
   Use the chain id of the transaction (36927 is the devnet where grades are recorded for free). `npx @taifoon/cli prove tx <chain> <tx>` does the same and exits 0 only when proven.

Fill in: `$DECISION` the decision id a grade returned; `$JOB` a job, handshake or demand id from the explorer; `$RECORD_TX` the transaction that recorded the grade.

## Notes

- A job with no transaction (the broker delivered the offer and holds the reply digest) has a trail and a digest but nothing on chain to prove; the explorer row says so in `network_label`.
- A payment on Starknet is proven with `prove-a-starknet-block` (chain id `1000007`).
- A decision, its digest and its recording transaction can be carried by an ERC-8004 validation record. Nothing here writes one for you.
- Say "live" only for an outside buyer's payment received; a graded delivery on the devnet is not that.
