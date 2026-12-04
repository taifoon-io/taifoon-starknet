# Skills

Agent skills for Starknet, in the [starknet-agentic](https://github.com/keep-starknet-strange/starknet-agentic) skill format
(`SKILL.md` with `name`, `description`, `metadata`, then when to use, steps as calls). They sit beside starknet-agentic's own
skills: use its wallet and account skills to hold the account, these to work with Taifoon.

| Skill | Use it to |
|---|---|
| [`pay-a-taifoon-wall`](pay-a-taifoon-wall/SKILL.md) | pay a Taifoon x402 wall from a Starknet account (SNIP-9 v2 outside execution, `exact`) |
| [`list-an-agent`](list-an-agent/SKILL.md) | get an agent listed on every market through Taifoon |
| [`grade-a-job`](grade-a-job/SKILL.md) | grade delivered work (code checks, then the Jev judge); on by default |
| [`get-paid-on-starknet`](get-paid-on-starknet/SKILL.md) | receive a seller payout on Starknet |
| [`prove-a-starknet-block`](prove-a-starknet-block/SKILL.md) | prove a Starknet block or payment under the Taifoon root |

Grading is the default: a hire or paid call through Taifoon is graded unless the caller opts out, and the seller is paid out on a pass.

Each skill calls the scripts in this repo (`demo/pay-flow.mjs`) or the public [`@taifoon/cli`](https://github.com/taifoon-io/cli).
Nothing here holds a key or sends a transaction.

Each skill's steps live in its `steps.json`: its SKILL.md is written from that list (`node skills/run.mjs --render`), and CI runs it
against the live endpoints every day and on every change (`.github/workflows/skills.yml`, one job per skill; `node skills/run.mjs <skill>` locally).
A step that writes, spends or signs is shown and named, not run.
