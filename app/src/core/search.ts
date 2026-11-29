// Enkel svensk normalisering så att "tomte" hittar "tomtar" (SÖK-02).
const SUFFIXES = ['arna', 'erna', 'orna', 'arne', 'ens', 'ets', 'ar', 'er', 'or', 'na', 'en', 'et', 'a', 'e', 's'];

export function stem(word: string): string {
  let w = word.toLocaleLowerCase('sv').replace(/[^a-zåäöéü0-9]/g, '');
  for (const s of SUFFIXES) {
    if (w.length - s.length >= 3 && w.endsWith(s)) {
      w = w.slice(0, -s.length);
      break;
    }
  }
  return w;
}

export function tokens(text: string): string[] {
  return text.split(/[\s,.;:/()\-–]+/).filter(Boolean).map(stem).filter(Boolean);
}

/** Alla sökord måste matcha någon term (prefixmatchning på stammar). */
export function matches(query: string, fields: string[]): boolean {
  const q = tokens(query);
  if (!q.length) return true;
  const terms = fields.flatMap(tokens);
  return q.every((t) => terms.some((x) => x.startsWith(t) || t.startsWith(x) && x.length >= 4));
}
