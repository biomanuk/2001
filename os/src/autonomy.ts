// Earned autonomy. Two-way kinds start at "ask" and graduate to "auto" after a run of clean GOs
// at high Jev confidence. Any No, edit or low-confidence call drops them back. One-way kinds never graduate.
export interface Trust { kind: string; door: 'two_way' | 'one_way'; level: 'ask' | 'auto'; streak: number; needed: number; min_conf: number; pinned: number }

export type Route = { route: 'send' | 'ask' | 'block'; why: string };

export function decide(opts: { blocked: string[]; oneway: string[]; trust: Trust | null; jevConfidence: number | null; jevFlags: string[] }): Route {
  const { blocked, oneway, trust, jevConfidence, jevFlags } = opts;
  if (blocked.length) return { route: 'block', why: blocked.join(' ') };
  if (oneway.length) return { route: 'ask', why: `One-way: ${oneway.join(', ')}.` };
  if (jevFlags.length) return { route: 'ask', why: `Jev flagged: ${jevFlags.join(', ')}.` };
  if (!trust || trust.door === 'one_way') return { route: 'ask', why: 'Not a two-way kind.' };
  if (jevConfidence === null) return { route: 'ask', why: 'No Jev check available.' };
  if (jevConfidence < trust.min_conf) return { route: 'ask', why: `Jev confidence ${jevConfidence.toFixed(2)} under ${trust.min_conf}.` };
  if (trust.level !== 'auto') return { route: 'ask', why: `Earning trust: ${trust.streak}/${trust.needed} clean GOs.` };
  return { route: 'send', why: `Earned: ${trust.kind} is on autopilot. Jev ${jevConfidence.toFixed(2)}.` };
}

/** New trust after James answers. edited = he changed the words before GO. */
export function learn(t: Trust, answer: 'go' | 'no', edited: boolean, jevConfidence: number | null): Trust {
  if (t.door === 'one_way' || t.pinned) return t;
  const clean = answer === 'go' && !edited && jevConfidence !== null && jevConfidence >= t.min_conf;
  if (!clean) return { ...t, streak: 0, level: 'ask' };
  const streak = t.streak + 1;
  return { ...t, streak, level: streak >= t.needed ? 'auto' : t.level };
}
