# Taifoon on Starknet: notes for coding agents

What this repo is: reads and a plan for paying Taifoon walls on Starknet mainnet (`starknet:SN_MAIN`) in USDC or STRK with x402 and a SNIP-9
outside execution, the Cairo seller-claims contract, and agent skills. Nothing here signs or sends.

- Try it: `npx -y @taifoon/starknet --help` (or `node bin/cli.mjs`). Commands: `terms`, `proof [tx]`, `bounds`, `plan [your-account]`; `--json` for one compact object per command. Tests: `npm test`.
- Pay a wall: read the terms, have the agent account sign the typed data that `plan` prints (`account.signMessage`), send it in the
  payment header of the retried call; the facilitator submits it and pays the gas. Step by step: `skills/pay-a-taifoon-wall/SKILL.md`.
- Grade a delivery: `skills/grade-a-delivery/SKILL.md`. Code checks first, then a signed Jev verdict.
- MCP: `https://coord.taifoon.dev/mcp` (config in `examples/mcp.json`). API: `https://coord.taifoon.dev/v1/openapi.json`.
- The seller-claims contract's bounds are never typed in docs: `node bin/cli.mjs bounds` reads them from chain.
- Contract: `cairo/taifoon-seller-claims`, `scarb test` with Scarb 2.22.0.

Never put a key, a signature or a secret in this repo.
