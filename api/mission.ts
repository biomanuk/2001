import type { IncomingMessage, ServerResponse } from "node:http";
import {
  getMissionState,
  patchMissionState,
  resetMissionState,
} from "../server/missionState.ts";
import type { MissionPatchPayload } from "../src/types/mission.ts";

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
  if (req.method === "GET") {
    sendJson(res, 200, getMissionState());
    return;
  }
  if (req.method === "PATCH") {
    const body = (await readBody(req)) as MissionPatchPayload;
    sendJson(res, 200, patchMissionState(body));
    return;
  }
  if (req.method === "POST") {
    sendJson(res, 200, resetMissionState());
    return;
  }
  sendJson(res, 405, { error: "Method not allowed" });
}
