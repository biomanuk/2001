import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import {
  executeHalCommand,
  getMissionState,
  patchMissionState,
  resetMissionState,
} from "./missionState.ts";
import type {
  CommandRequestPayload,
  MissionPatchPayload,
} from "../src/types/mission.ts";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", vessel: "XD-1 Discovery One" });
  });

  app.get("/api/mission", (_req, res) => {
    res.json(getMissionState());
  });

  app.patch("/api/mission", (req, res) => {
    const body = (req.body ?? {}) as MissionPatchPayload;
    const updated = patchMissionState(body);
    res.json(updated);
  });

  app.post("/api/mission/reset", (_req, res) => {
    const reset = resetMissionState();
    res.json(reset);
  });

  app.post("/api/command", (req, res) => {
    const body = (req.body ?? {}) as CommandRequestPayload;
    if (typeof body.command !== "string") {
      res.status(400).json({ error: "Field 'command' must be a string." });
      return;
    }
    const result = executeHalCommand(body.command, body.baseState);
    res.json(result);
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === "production";
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(currentDir, "..");

  if (isProd) {
    const distDir = path.join(rootDir, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      root: rootDir,
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Discovery One server listening on 0.0.0.0:${port}`);
  });
}

const entryPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
const selfPath = fileURLToPath(import.meta.url);

if (entryPath === selfPath) {
  startServer().catch((err) => {
    console.error("Failed to start Discovery One server:", err);
    process.exit(1);
  });
}
