// Plain, predictable matching for questions like "where's my passport?".
// The agent's language model already turns messy speech into a short item name,
// so this only has to rank a handful of saved items well.

const STOP = new Set(
  'a an the my our your his her their is are was were where wheres did do does i we you put keep kept left leave store stored hid hide hidden find found have has it its of in on at to for and or me us whats what which who whos has had this that those these please can could tell know remember'.split(
    ' ',
  ),
);

// Everyday words people use for the same thing.
const SYNONYMS = [
  ['key', 'keys', 'keychain', 'keyring'],
  ['charger', 'cable', 'adapter', 'plug'],
  ['glasses', 'specs', 'spectacles', 'sunglasses'],
  ['passport', 'visa'],
  ['wallet', 'purse'],
  ['remote', 'remotecontrol', 'tvremote'],
  ['documents', 'papers', 'docs', 'certificates', 'certificate'],
  ['jewellery', 'jewelry', 'gold', 'necklace', 'ring', 'earrings', 'bangles'],
  ['present', 'presents', 'gift', 'gifts'],
  ['headphones', 'earphones', 'earbuds', 'airpods'],
  ['drill', 'drillmachine'],
];
const SYN = new Map();
for (const group of SYNONYMS) for (const w of group) SYN.set(w, group[0]);

export function tokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .map(norm);
}

function norm(w) {
  if (SYN.has(w)) return SYN.get(w);
  const stem = w.length > 4 && w.endsWith('es') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w;
  return SYN.get(stem) || stem;
}

function close(a, b) {
  if (a === b) return 1;
  if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) return 0.8;
  if (a.length >= 5 && b.length >= 5 && editDistance(a, b) <= 1) return 0.7;
  return 0;
}

function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

function fieldScore(queryTokens, fieldTokens) {
  let s = 0;
  for (const q of queryTokens) {
    let best = 0;
    for (const f of fieldTokens) best = Math.max(best, close(q, f));
    s += best;
  }
  return s;
}

export function rankMatches(query, items) {
  const q = tokens(query);
  if (q.length === 0) return [];
  return items
    .map((item) => {
      const score =
        3 * fieldScore(q, tokens(item.name)) +
        3 * fieldScore(q, tokens(item.aliases.join(' '))) +
        1 * fieldScore(q, tokens(item.notes)) +
        0.5 * fieldScore(q, tokens(item.place));
      return { item, score: Math.round(score * 100) / 100 };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || b.item.updatedAt.localeCompare(a.item.updatedAt));
}
