// Plain, predictable matching for questions like "where's my passport?".
// The agent's language model already turns messy speech into a short item name,
// so this only has to rank a handful of saved items well, and explain nothing.

const STOP = new Set(
  `a an the my our your his her their is are was were where wheres whereabouts did do does i im we you put keep kept left leave store stored hid hide hidden
   find found have has it its of on at to for and or me us whats what which who whos had this that those these please can could tell know remember
   last time again any some thing things stuff just now`
    .split(/\s+/)
    .filter(Boolean),
);
// Words that only say "inside" or "on top of"; useful for places, noise for item names.
const PLACE_STOP = new Set(['in', 'inside', 'into', 'under', 'behind', 'top', 'bottom', 'shelf', 'next', 'near', 'by', 'front', 'back', 'side', 'all']);

// Everyday words people use for the same thing.
const SYNONYMS = [
  ['key', 'keys', 'keychain', 'keyring'],
  ['charger', 'cable', 'adapter', 'plug'],
  ['glasses', 'specs', 'spectacles', 'sunglasses', 'shades'],
  ['passport', 'visa'],
  ['wallet', 'purse'],
  ['remote', 'remotecontrol', 'tvremote'],
  ['document', 'documents', 'papers', 'docs', 'certificates', 'certificate', 'file', 'files', 'folder'],
  ['jewellery', 'jewelry', 'gold', 'necklace', 'ring', 'earrings', 'bangles', 'bangle'],
  ['present', 'presents', 'gift', 'gifts'],
  ['headphones', 'earphones', 'earbuds', 'airpods', 'headset'],
  ['drill', 'drillmachine'],
  ['medicine', 'medicines', 'meds', 'tablets', 'pills'],
  ['cupboard', 'almirah', 'wardrobe', 'closet', 'cabinet'],
  ['loft', 'attic'],
  ['phone', 'mobile', 'cellphone'],
  ['laptop', 'notebook', 'macbook'],
];
const SYN = new Map();
for (const group of SYNONYMS) for (const w of group) SYN.set(w, group[0]);

// Rooms used to group things in the gallery. First match in the place text wins.
const ROOMS = [
  ['bedroom', /\b(master )?bed ?rooms?\b/],
  ['kitchen', /\bkitchen\b/],
  ['living room', /\b(living|drawing|sitting) ?rooms?\b|\blounge\b|\bhall\b/],
  ['study', /\bstudy\b|\boffice\b|\bdesk\b/],
  ['bathroom', /\bbath ?rooms?\b|\btoilet\b|\bwashroom\b/],
  ['loft', /\bloft\b|\battic\b/],
  ['garage', /\bgarage\b|\bshed\b/],
  ['balcony', /\bbalcony\b|\bterrace\b|\bverandah?\b/],
  ['car', /\bcar\b|\bboot\b|\bglove ?box\b|\bdickey\b/],
  ['bag', /\bbag\b|\bbackpack\b|\bsuitcase\b/],
  ['store room', /\bstore ?room\b|\bstorage\b/],
];

export function roomOf(place) {
  const p = String(place || '').toLowerCase();
  if (/^lent to\b/.test(p)) return 'lent out';
  for (const [room, re] of ROOMS) if (re.test(p)) return room;
  return null;
}

export function tokens(text, { place = false } = {}) {
  return String(text || '')
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w) && !(place && PLACE_STOP.has(w)))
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
  if (Math.abs(a.length - b.length) > 1) return 2;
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

const round = (n) => Math.round(n * 100) / 100;
const byScore = (a, b) => b.score - a.score || b.item.updatedAt.localeCompare(a.item.updatedAt);

// "where's my passport?" -> items, best first.
// Each hit says how well the item's own name (or other names) covers the question, so commands that
// change something can refuse to act on a match that only came from notes or the place.
export function rankMatches(query, items) {
  const q = tokens(query);
  if (q.length === 0) return [];
  return items
    .map((item) => {
      const nameTokens = tokens(`${item.name} ${item.aliases.join(' ')}`);
      const nameCover = fieldScore(q, nameTokens) / q.length;
      const notes = fieldScore(q, tokens(item.notes));
      const place = fieldScore(q, tokens(item.place));
      const score = 3 * Math.max(fieldScore(q, tokens(item.name)), fieldScore(q, tokens(item.aliases.join(' ')))) + 1 * notes + 0.5 * place;
      const matchedOn = nameCover > 0 ? 'name' : notes > 0 ? 'notes' : 'place';
      return { item, score: round(score), nameCover: round(nameCover), matchedOn };
    })
    .filter((m) => m.score > 0)
    .sort(byScore);
}

// "what's in the loft?" -> items kept there. Every word of the place has to match.
export function rankPlaces(query, items) {
  const q = tokens(query, { place: true });
  if (q.length === 0) return [];
  return items
    .map((item) => {
      const placeTokens = tokens(`${item.place} ${item.room || ''}`, { place: true });
      const s = fieldScore(q, placeTokens);
      return { item, score: s >= q.length * 0.7 ? round(s) : 0 };
    })
    .filter((m) => m.score > 0)
    .sort(byScore);
}
