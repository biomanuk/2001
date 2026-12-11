// Penny's books live in Ledger. The Hub reads and marks; it never keeps its own copy.

export type WalkStep = 'issue' | 'reminder' | 'chase' | 'second_chase' | 'call';
export interface WalkAction {
  invoiceId: number; invoiceNumber: string; customerName: string; customerEmail: string | null;
  amount: number; dueDate: string; step: WalkStep; scheduledFor: string; daysOverdue: number;
  needsPaymentCheck: boolean; forOwner: boolean; line: string;
}
export interface WalkResult {
  today: string; workingDay: boolean; actions: WalkAction[];
  blocked: { invoiceId: number; invoiceNumber: string; customerName: string; reason: string }[];
  totals: { owed: number; overdue: number; dueThisWeek: number; openInvoices: number };
}
export interface SendPackage { to: string; subject: string; body: string; pdfBase64?: string; filename?: string }

export interface Ledger {
  walk(today?: string): Promise<WalkResult>;
  sendPackage(id: number): Promise<SendPackage>;
  markSent(id: number, messageId: string): Promise<void>;
  markChased(id: number, step: WalkStep, messageId?: string): Promise<void>;
}

export class HttpLedger implements Ledger {
  constructor(private base = process.env.LEDGER_URL ?? '', private key = process.env.JOTS_BOT_KEY ?? '') {}

  private async call<T>(method: 'GET' | 'POST', p: string, body?: object): Promise<T> {
    if (!this.base || !this.key) throw new Error('Ledger is not connected (LEDGER_URL / JOTS_BOT_KEY).');
    const res = await fetch(`${this.base}${p}`, {
      method,
      headers: { 'x-jots-bot-key': this.key, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`Ledger ${p}: ${res.status} ${await res.text()}`);
    return (await res.json()) as T;
  }

  walk(today?: string) { return this.call<WalkResult>('GET', `/api/jots/walk${today ? `?today=${today}` : ''}`); }
  sendPackage(id: number) { return this.call<SendPackage>('POST', '/api/jots/send-package', { kind: 'invoice', id }); }
  async markSent(id: number, messageId: string) { await this.call('POST', '/api/jots/mark-sent', { kind: 'invoice', id, messageId }); }
  async markChased(id: number, step: WalkStep, messageId?: string) { await this.call('POST', '/api/jots/mark-chased', { id, step, messageId }); }
}
