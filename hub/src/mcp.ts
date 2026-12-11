// The plug for Grok Bot, Claude, ChatGPT and any MCP-speaking bot.
// Bots get these tools and nothing else: no tool here sends mail directly.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { Hub } from './hub.js';

const ok = (data: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data, null, 1) }] });

export function buildMcp(hub: Hub, botName: string): McpServer {
  const s = new McpServer({ name: 'clementine-hub', version: '2.0.0' });

  s.registerTool('queue_email', {
    description: 'Hand a customer email to the Hub. It is checked, sent to James if it needs his yes, then sent from the desk mailbox. Never send customer email any other way.',
    inputSchema: {
      record_id: z.string(), from_desk: z.enum(['mo', 'maddie', 'penny']),
      to: z.array(z.string()), cc: z.array(z.string()).optional(),
      subject: z.string(), body: z.string(),
      kind: z.enum(['weekly', 'milestone', 'reply', 'ack', 'other']),
      must_go_by: z.string().optional().describe('ISO time'),
    },
  }, async (i) => ok({ id: await hub.queueEmail({ recordId: i.record_id, fromDesk: i.from_desk, to: i.to, cc: i.cc, subject: i.subject, body: i.body, kind: i.kind, mustGoBy: i.must_go_by }, botName) }));

  s.registerTool('whats_waiting', { description: 'Everything waiting on James: emails and questions.' },
    async () => ok(await hub.waiting()));

  s.registerTool('live', { description: 'The live picture: every customer, tester and lead, open and finished projects, ideas running, today\'s numbers, recent activity.' },
    async () => ok(await hub.live()));

  s.registerTool('relay_james', {
    description: 'Pass on James\'s exact words about an email (e.g. "yes send it"). Use only for words James himself wrote, quoted exactly.',
    inputSchema: { message_id: z.string(), words: z.string(), where: z.string().describe('Where James said it, e.g. "Grok Bot, Maddie chat"') },
  }, async (i) => { await hub.decide(i.message_id, i.words, `${i.where} (relayed by ${botName})`); return ok({ relayed: true }); });

  s.registerTool('new_lead', {
    description: 'Record a new enquiry. The Hub acknowledges it and briefs James.',
    inputSchema: { name: z.string(), company: z.string(), email: z.string(), source: z.string(), note: z.string() },
  }, async (i) => ok({ workflow: await hub.newLead(i) }));

  s.registerTool('update_project', {
    description: 'Set a project\'s status on a customer record. status "done" marks it finished.',
    inputSchema: { record_id: z.string(), title: z.string(), status: z.enum(['planned', 'in_progress', 'waiting', 'done']), next_step: z.string().optional(), waiting_on: z.string().optional() },
  }, async (i) => { await hub.updateProject({ recordId: i.record_id, title: i.title, status: i.status, next_step: i.next_step, waiting_on: i.waiting_on }); return ok({ saved: true }); });

  s.registerTool('propose_idea', {
    description: 'Start trying an idea. Every idea needs a test, a number to watch, a bar for success and an end date. James keeps or kills it at the end.',
    inputSchema: { title: z.string(), hypothesis: z.string(), test: z.string(), metric: z.string(), success_bar: z.string(), days: z.number().int().min(1).max(90) },
  }, async (i) => ok({ idea: await hub.startIdea({ ...i, owner: botName }) }));

  return s;
}
