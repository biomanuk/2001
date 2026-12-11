// Jev (TypeSafe System One): typed decisions with confidence. Wire format from @typesafe-ai/sdk 0.7.0:
// POST {base}/v1/systemone, Authorization: Bearer <key>, body {state, questions, model}.
export type Q =
  | { type: 'noul'; instructions: string | null; criteria?: { yes?: string; no?: string } }
  | { type: 'choice'; instructions: string; criteria: Record<string, string | null> }
  | { type: 'score'; instructions: string; criteria: (string | null)[] };
export type A =
  | { type: 'noul'; noul: number }
  | { type: 'choice'; choice: string; confidence: number; probabilities: Record<string, number> }
  | { type: 'score'; score: number; confidence: number; probabilities: Record<string, number> };

export const noul = (instructions: string): Q => ({ type: 'noul', instructions });
export const choice = (instructions: string, labels: Record<string, string | null>): Q => ({ type: 'choice', instructions, criteria: labels });
export const score = (instructions: string, levels: (string | null)[]): Q => ({ type: 'score', instructions, criteria: levels });

/** Confidence for any answer, 0..1. A noul's distance from a coin toss is its confidence. */
export function conf(a: A): number {
  return a.type === 'noul' ? Math.abs(a.noul - 0.5) * 2 : a.confidence;
}
export const yes = (a: A | undefined) => !!a && a.type === 'noul' && a.noul >= 0.5;

export interface JevResult { model: string; answers: Record<string, A>; minConfidence: number }

export async function askJev(key: string, base: string, state: unknown, questions: Record<string, Q>, model = 'jev-latest'): Promise<JevResult> {
  const r = await fetch(`${base.replace(/\/+$/, '')}/v1/systemone`, {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ state, questions, model }),
  });
  if (!r.ok) throw new Error(`Jev ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = (await r.json()) as { model: string; answers: Record<string, A> };
  const cs = Object.values(j.answers).map(conf);
  return { model: j.model, answers: j.answers, minConfidence: cs.length ? Math.min(...cs) : 0 };
}
