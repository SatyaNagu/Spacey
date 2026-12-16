// npm run check:picks — the typed-picks reader against the ways people actually write picks.
import { parsePicks } from "../src/pick.ts";

const cases = [
  ["1: 2-9", { 1: [2, 3, 4, 5, 6, 7, 8, 9] }],
  ["Tier 3:\n1, 4, 6, 7, 8\nTier 2:\n2, 3, 4, 5, 7, 8, 9", { 3: [1, 4, 6, 7, 8], 2: [2, 3, 4, 5, 7, 8, 9] }],
  ["TIer 3: 1,4 tier2: 2", { 3: [1, 4], 2: [2] }],
  ["t2 2,3 t3 1", { 2: [2, 3], 3: [1] }],
  ["2.4 1.1", { 2: [4], 1: [1] }],
  ["c1-3", { 0: [1, 2, 3] }],
  ["copies 2, 5", { 0: [2, 5] }],
  ["1: 3–5", { 1: [3, 4, 5] }],
  ["Tier 1: 2-9  Tier 3: 1, 5  c: 1-2", { 1: [2, 3, 4, 5, 6, 7, 8, 9], 3: [1, 5], 0: [1, 2] }],
  ["copies: 3", { 0: [3] }],
];

let bad = 0;
for (const [text, want] of cases) {
  const got = parsePicks(text);
  const flat = Object.fromEntries([...got.rows].map(([t, s]) => [t, [...s].sort((a, b) => a - b)]));
  const same = JSON.stringify(flat) === JSON.stringify(Object.fromEntries(Object.entries(want).map(([k, v]) => [k, v])));
  if (!same || !got.ok) {
    bad++;
    console.log(`✗ ${JSON.stringify(text)}\n   want ${JSON.stringify(want)}\n   got  ${JSON.stringify(flat)} ok=${got.ok}`);
  }
}
const all = parsePicks("1: all");
if (!all.all.has(1)) {
  bad++;
  console.log("✗ 1: all");
}
if (parsePicks("hello").ok || parsePicks("5").ok) {
  bad++;
  console.log("✗ nonsense should not be ok");
}
console.log(bad ? `${bad} failed` : `all ${cases.length + 2} picks read right`);
process.exit(bad ? 1 : 0);
