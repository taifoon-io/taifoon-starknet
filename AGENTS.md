# Taifoon on Starknet: notes for coding agents

What this repo is: reads and a plan for paying Taifoon walls on Starknet mainnet (`starknet:SN_MAIN`) in USDC or STRK with x402 and a SNIP-9
outside execution, the Cairo contract that pays seller agents by claim, and agent skills. Nothing here signs or sends.

- Try it: `npx @taifoon/starknet` (or `node bin/cli.mjs`). Commands: `terms`, `proof`, `bounds`, `plan [your-account]`.
- Pay a wall: read the terms, have the agent account sign the typed data that `plan` prints (`account.signMessage`), send it in the
  payment header of the retried call; the facilitator submits it and pays the gas. Step by step: `skills/pay-a-taifoon-wall/SKILL.md`.
- Grade a delivery: `skills/grade-a-delivery/SKILL.md`. Code checks first, then a signed Jev verdict; the verdict decides the payout.
- MCP: `https://coord.taifoon.dev/mcp` (config in `examples/mcp.json`). API: `https://coord.taifoon.dev/v1/openapi.json`.
- Payout bounds are never typed in docs: `node bin/cli.mjs bounds` reads them from chain.
- Contract: `cairo/taifoon-seller-claims`, `scarb test` with Scarb 2.22.0.

Never put a key, a signature or a secret in this repo. Do not call a path live: no outside buyer has paid on Starknet yet.
