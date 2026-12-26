import type { IncomingMessage, ServerResponse } from "node:http";
import { executeHalCommand } from "../server/missionState.ts";
import type { CommandRequestPayload } from "../src/types/mission.ts";

type ServerlessReq = IncomingMessage & {
  body?: unknown;
  method?: string;
};

function sendJson(res: ServerResponse, statusCode: number, payload: unknown) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

async function readBody(req: ServerlessReq): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object") {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    total += buf.length;
    if (total > 32_768) break;
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<
      string,
      unknown
    >;
  } catch {
    return {};
  }
}

export default async function handler(req: ServerlessReq, res: ServerResponse) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  const body = (await readBody(req)) as Partial<CommandRequestPayload>;
  if (typeof body.command !== "string") {
    sendJson(res, 400, { error: "Field 'command' must be a string." });
    return;
  }
  const result = executeHalCommand(body.command, body.baseState);
  sendJson(res, 200, result);
}
