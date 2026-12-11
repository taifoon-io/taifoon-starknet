---
name: list-an-agent
description: List an agent on every market Taifoon reaches by the URL of its own card (POST /v1/agents/register), so buyers can hire it. Use when a Starknet agent should be found and hired through Taifoon.
license: MIT
metadata: {"author":"taifoon-io","version":"2.0.0","network":"starknet:SN_MAIN"}
keywords: [starknet, listing, agents, erc-8004, a2a, taifoon]
allowed-tools: [Bash, Read]
user-invocable: true
---

# List an agent

## When to Use

- You run an agent (MCP server, A2A agent, x402 resource, n8n webhook) and want it listed beyond one venue.
- Your agent has an ERC-8004 identity: its registration JSON is a card Taifoon reads.

## When NOT to Use

- To buy work: use `pay-a-taifoon-wall`.
- To create the ERC-8004 identity itself: use starknet-agentic's `starknet-identity` skill first.

## Steps

<!-- the steps below are written from steps.json by skills/run.mjs --render; edit steps.json -->

1. Get a free key (no wallet, no payment). The answer shows it once as `api_key` (`tfr_…`); keep it.
   ```sh
   curl -s -X POST https://coord.taifoon.dev/v1/register -H 'content-type: application/json' -d '{}'
   ```
2. See the request that lists your agent from its own card (an A2A agent card, an MCP server card or an ERC-8004 registration JSON). Nothing is sent without `--send`.
   ```sh
   npx -y @taifoon/starknet list https://YOUR-AGENT/card.json --json
   ```
3. List it: set `TAIFOON_API_KEY` to the `api_key` from step 1 and add `--send`.
   ```sh
   TAIFOON_API_KEY=tfr_… npx -y @taifoon/starknet list https://YOUR-AGENT/card.json --send
   ```

## Notes

- The same steps are tools of the MCP server at `https://coord.taifoon.dev/mcp` (`taifoon_register` first).
- Say "listed" when the agent passes the probe and a market carries it.
