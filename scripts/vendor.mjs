#!/usr/bin/env node
// Writes coord-lang/starknet.json from the coord language's generated exports. That file is the only place this repo gets its
// network, chain, RPC, token and facilitator values from; nothing in src/ or bin/ types one.
//   COORD_GEN=<coord checkout>/lang/gen node scripts/vendor.mjs          write the file
//   COORD_GEN=<coord checkout>/lang/gen node scripts/vendor.mjs --check  fail when the committed file differs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'coord-lang', 'starknet.json');
const NETWORK = 'starknet:SN_MAIN';
const GEN = process.env.COORD_GEN;
if (!GEN) { process.stderr.write('vendor: set COORD_GEN to the lang/gen folder of a coord checkout\n'); process.exit(2); }
const J = (f) => JSON.parse(readFileSync(join(GEN, f), 'utf8'));

const payIn = J('pay-in.json');
const settle = J('settle-rule.json');
const kinds = J('chain-kinds.json');
const rail = payIn.own_rails?.[NETWORK];
if (!rail) throw new Error(`vendor: the pay-in register has no own rail on ${NETWORK}`);
const id = (rail.facilitators ?? []).find((k) => payIn.facilitators?.[k]?.schemes?.[NETWORK]);
const f = payIn.facilitators?.[id];
if (!f) throw new Error(`vendor: no facilitator of ${NETWORK} is a row`);
const scheme = f.schemes[NETWORK][0];
const token = settle.pay_tokens?.[NETWORK];
if (!token) throw new Error(`vendor: the settle rule names no pay token on ${NETWORK}`);
const chain = kinds.chains?.[NETWORK]?.starknet;
if (!chain?.rpc || !chain?.spinner_id) throw new Error(`vendor: the chain row of ${NETWORK} names no rpc and spinner id`);
// the Starknet rail is offered on these classes only (the plan and the terms reads refuse any other)
const doors = (rail.door_classes ?? []).map((c) => c.class);
if (!doors.length) throw new Error(`vendor: the own rail of ${NETWORK} names no door class`);
const quote = Object.entries(f.own?.tokens ?? {}).filter(([symbol]) => symbol !== token.symbol).map(([symbol, address]) => ({ symbol, address }));

const doc = {
  generated_from: 'coord lang/gen/pay-in.json (own_rails, facilitators), settle-rule.json (pay_tokens) and chain-kinds.json (the chain row), by scripts/vendor.mjs; never edit by hand',
  network: NETWORK,
  chain_id: chain.spinner_id,
  rpc: chain.rpc,
  final_status: chain.final_status,
  token: { symbol: token.symbol, address: token.address, decimals: token.decimals },
  quote_tokens: quote,
  door_classes: doors,
  facilitator: { id, url: f.url, docs: f.terms, x402_version: 2, scheme, body: f.body ?? 'standard' },
};
const text = `${JSON.stringify(doc, null, 2)}\n`;
if (process.argv.includes('--check')) {
  const now = readFileSync(OUT, 'utf8');
  if (now !== text) { process.stderr.write('vendor: coord-lang/starknet.json differs from the coord language (node scripts/vendor.mjs)\n'); process.exit(1); }
  process.stdout.write('vendor: coord-lang/starknet.json is current\n');
} else { writeFileSync(OUT, text); process.stdout.write(`vendor: wrote ${OUT}\n`); }
