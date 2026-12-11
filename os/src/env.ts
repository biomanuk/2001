export interface Env {
  DB: D1Database;
  MASTER_KEY: string;      // encrypts keys saved on the Keys page
  SETUP_CODE: string;      // one-time code to set James's password
  JEV_BASE?: string; ANTHROPIC_BASE?: string; TELEGRAM_BASE?: string; GMAIL_BASE?: string; OAUTH_BASE?: string;
  WRITE_MODEL?: string;
  [k: string]: unknown;    // dev-only fallbacks, e.g. TYPESAFE_API_KEY in .dev.vars
}
