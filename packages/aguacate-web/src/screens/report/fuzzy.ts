const tokens = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);

const levenshtein = (a: string, b: string): number => {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length]!;
};

/** Typos allowed for a query word: none up to 3 letters, then one per 3 letters, at most 3. */
const allowedDistance = (length: number) => (length <= 3 ? 0 : Math.min(3, Math.floor(length / 3)));

/** The closest distance of a query word to a name word. A word still being typed is compared with the start of the name word too. */
const wordDistance = (query: string, word: string) => Math.min(levenshtein(query, word), levenshtein(query, word.slice(0, query.length)));

interface Ranked {
  name: string;
  exact: number;
  matched: number;
  distance: number;
}

/**
 * Ranks names against a query. Substring hits come first, prefix hits before inner ones.
 * Then names where query words are close by Levenshtein distance: more matched words first, fewer typos next.
 */
export const fuzzyRank = (query: string, names: string[], limit: number): string[] => {
  const q = query.trim().toLowerCase();
  const queryWords = tokens(q);
  if (!q) {
    return [];
  }
  const ranked: Ranked[] = [];
  for (const name of names) {
    const lower = name.toLowerCase();
    if (lower.includes(q)) {
      ranked.push({ name, exact: lower.startsWith(q) ? 2 : 1, matched: queryWords.length, distance: 0 });
      continue;
    }
    const nameWords = tokens(name);
    let matched = 0;
    let distance = 0;
    for (const word of queryWords) {
      const best = Math.min(...nameWords.map((w) => wordDistance(word, w)));
      if (best <= allowedDistance(word.length)) {
        matched++;
        distance += best;
      }
    }
    if (matched > 0) {
      ranked.push({ name, exact: 0, matched, distance });
    }
  }
  return ranked
    .sort((a, b) => b.exact - a.exact || b.matched - a.matched || a.distance - b.distance || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((r) => r.name);
};
