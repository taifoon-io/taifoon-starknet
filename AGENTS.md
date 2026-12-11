# Taifoon on Starknet: notes for coding agents

What this repo is: the SDK (`src/index.mjs`) and CLI (`bin/cli.mjs`, `taifoon-starknet`) for paying Taifoon x402 walls on Starknet
(`starknet:SN_MAIN`) in USDC with one SNIP-9 outside execution (`exact`), reading grades, listing an agent, reading sales and proving
Starknet blocks under the Taifoon root. Nothing here holds a key: the payer signs with its own account, and the wall settles through
the facilitator its 402 names. `cairo/taifoon-seller-claims` is the Cairo source of a claims contract and its tests.

- Try it: `node bin/cli.mjs` (the demo pays nothing). Commands: `discover`, `terms`, `plan <account>`, `verify`, `pay`, `grade`, `list`,
  `payout`, `prove`. `node bin/cli.mjs help` lists them; `--json` prints the answer alone. Every word the CLI prints is in
  `src/words.json`; `bin/cli.mjs` holds no sentence.
- Tests: `npm test` (offline, the typed data held to starknet.js's), `npm run test:live` (reads Starknet and the public endpoints),
  `scarb test` in `cairo/taifoon-seller-claims` (the contract, Scarb 2.22.0).
- Skills: `node skills/run.mjs <skill>` runs a skill's steps live; `node skills/run.mjs --render` writes each SKILL.md from its
  `steps.json`. Edit `steps.json`, never the rendered Steps section.
- Values: the network, chain, RPC, token and facilitator come only from `coord-lang/starknet.json` (`scripts/vendor.mjs`, checked by
  `cue vet -c cue/starknet.cue coord-lang/starknet.json`). Never type a network, a token, an RPC or an address in `src/` or `bin/`.
- Guard: `node bin/public-check.mjs` refuses an address of ours or a funding word beside an account word.
- MCP: `https://coord.taifoon.dev/mcp` (`examples/mcp.json`). API: `https://coord.taifoon.dev/v1/openapi.json`.

Never put a key, a signature or a secret in this repo.
