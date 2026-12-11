// One queue, ranked by cash. The top item is "Next".
export interface Item { kind: 'go' | 'invoice' | 'lead' | 'silent' | 'ask' | 'idea' | 'agent'; id: string; title: string; detail: string; value: number; urgency: number; href: string }

/** £ impact × urgency (1-5). Ties go to the older/most urgent. Things with no £ still get a floor. */
export function rank(items: Item[]): Item[] {
  return [...items].sort((a, b) => weight(b) - weight(a));
}
export function weight(i: Item): number {
  return Math.max(i.value, 50) * Math.max(1, Math.min(5, i.urgency));
}
