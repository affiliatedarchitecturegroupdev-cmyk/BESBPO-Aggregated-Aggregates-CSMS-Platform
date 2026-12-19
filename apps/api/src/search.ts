interface Searchable {
  name: string;
  spec: string | null;
  class_name?: string;
}

const normalize = (value: string): string =>
  value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const singular = (word: string): string => (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word);

const distance = (a: string, b: string): number => {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const substitution = (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      current[j] = Math.min((current[j - 1] ?? 0) + 1, (previous[j] ?? 0) + 1, substitution);
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
};

const tokenScore = (token: string, words: string[]): number => {
  const stem = singular(token);
  let best = 0;
  for (const word of words) {
    if (word === token || singular(word) === stem) best = Math.max(best, 5);
    else if (word.startsWith(token) || singular(word).startsWith(stem)) best = Math.max(best, 3);
    else if (word.includes(token)) best = Math.max(best, 2);
    else if (token.length >= 3) {
      const allowed = token.length >= 7 ? 2 : 1;
      if (distance(word, token) <= allowed || distance(singular(word), stem) <= allowed) best = Math.max(best, 1);
    }
    if (best === 5) break;
  }
  return best;
};

export function searchScore(query: string, item: Searchable): number {
  const tokens = normalize(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return 0;
  const text = normalize(`${item.name} ${item.spec ?? ""} ${item.class_name ?? ""}`);
  const words = text.split(" ").filter(Boolean);
  let score = 0;
  for (const token of tokens) {
    const value = tokenScore(token, words);
    if (value === 0) return 0;
    score += value;
  }
  if (text.includes(normalize(query))) score += 3;
  return score;
}

export function rankProducts<T extends Searchable>(rows: T[], query: string): T[] {
  return rows
    .map((row) => ({ row, score: searchScore(query, row) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.row.name.localeCompare(b.row.name))
    .map((item) => item.row);
}
