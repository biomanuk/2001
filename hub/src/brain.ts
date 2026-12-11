// The intelligence. Claude writes and judges; the Hub decides what happens next.
// Every call is narrow, gets the record as facts, and returns checked JSON.
// Plumbing (routing, waiting, sending) never calls the model, so it costs no tokens.

import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

export const MODEL = process.env.HUB_MODEL ?? 'claude-opus-5-5';

const VOICE = `You write for Clementine Labs, a small AI company in Devon, UK.
Write like a capable person, not a robot: short paragraphs, UK spelling, plain words,
warm and direct. No hype, no "I hope this email finds you well", no bullet-point walls.
Use only the facts you are given. Never invent a date, number, name or promise.
If the facts are too thin to write something useful, say so in the "gap" field instead.`;

export const Note = z.object({
  subject: z.string(),
  body: z.string(),
  gap: z.string().describe('Empty if the facts were enough; otherwise what is missing.'),
});
export type Note = z.infer<typeof Note>;

export const Judgement = z.object({
  needs_james: z.boolean(),
  reason: z.string(),
});
export type Judgement = z.infer<typeof Judgement>;

export const InboundRoute = z.object({
  record_id: z.string().describe('Best matching record id from the list, or "unknown".'),
  action: z.enum(['routine_reply', 'needs_james', 'fyi', 'new_lead', 'paid']),
  summary: z.string().describe('One line for James.'),
});
export type InboundRoute = z.infer<typeof InboundRoute>;

export const LeadBrief = z.object({
  brief: z.string().describe('Under 150 words: who they are, why they matter, what to ask on the call.'),
  suggested_stage: z.enum(['lead', 'good_to_test']),
});
export type LeadBrief = z.infer<typeof LeadBrief>;

export interface Brain {
  writeNote(input: { desk: string; kind: string; recordFacts: string; extra?: string }): Promise<Note>;
  judge(input: { draft: string; recordFacts: string }): Promise<Judgement>;
  routeInbound(input: { from: string; subject: string; body: string; records: string }): Promise<InboundRoute>;
  leadBrief(input: { lead: string }): Promise<LeadBrief>;
}

const DESK_SIGNOFF: Record<string, string> = {
  mo: 'Mo Ellis, Operations, Clementine Labs',
  maddie: 'Maddie Keyes, PA to James Trebble-Sargent, Clementine Labs',
  penny: 'Penny Worth, Accounts, Clementine Labs',
};

export class ClaudeBrain implements Brain {
  constructor(private client = new Anthropic()) {}

  private async ask<T extends z.ZodType>(schema: T, system: string, user: string, effort: 'low' | 'medium' | 'high'): Promise<z.infer<T>> {
    const res = await this.client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { effort, format: betaZodOutputFormat(schema) },
    });
    if (res.stop_reason === 'refusal') throw new Error(`Model declined: ${res.stop_details?.category ?? 'unknown'}`);
    if (res.stop_reason === 'max_tokens') throw new Error('Model ran out of room.');
    if (res.parsed_output == null) throw new Error('Model reply did not match the schema.');
    return res.parsed_output as z.infer<T>;
  }

  writeNote(i: { desk: string; kind: string; recordFacts: string; extra?: string }) {
    return this.ask(
      Note,
      `${VOICE}\nYou are writing as ${DESK_SIGNOFF[i.desk] ?? i.desk}. Sign off with that name only.`,
      `Write a ${i.kind} email to this customer.\n\nRecord:\n${i.recordFacts}\n\n${i.extra ?? ''}`,
      'medium',
    );
  }

  judge(i: { draft: string; recordFacts: string }) {
    return this.ask(
      Judgement,
      `You check outgoing customer emails for Clementine Labs. James must approve anything that
contains a price or quote, scope or contract terms, bad news, a delay or apology, first contact,
a first delivery or demo, a new meeting or site visit, or money and filings. Anything that could
embarrass the company if wrong also needs James. Otherwise it can go.`,
      `Record:\n${i.recordFacts}\n\nDraft:\n${i.draft}`,
      'low',
    );
  }

  routeInbound(i: { from: string; subject: string; body: string; records: string }) {
    return this.ask(
      InboundRoute,
      `You sort incoming email for Clementine Labs. "routine_reply" means Mo can answer from the record
(logistics, thanks, confirmations). "needs_james" means price, scope, complaint, bad news or a decision.
"paid" means a remittance or payment confirmation. "new_lead" means someone not on the list asking about work.`,
      `Records:\n${i.records}\n\nFrom: ${i.from}\nSubject: ${i.subject}\n\n${i.body}`,
      'low',
    );
  }

  leadBrief(i: { lead: string }) {
    return this.ask(
      LeadBrief,
      `${VOICE}\nYou brief James before he calls a new lead. Use only what you are given; flag what to find out.`,
      i.lead,
      'medium',
    );
  }
}
