import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { createApp } from "../server/index.ts";
import {
  executeHalCommand,
  getMissionState,
  patchMissionState,
  resetMissionState,
} from "../server/missionState.ts";
import App from "../src/App.tsx";

describe("Discovery One Mission Simulation Engine", () => {
  beforeEach(() => {
    resetMissionState();
  });

  it("initializes on Mission Day 143 with nominal HAL 9000 telemetry", () => {
    const state = getMissionState();
    expect(state.missionDay).toBe(143);
    expect(state.halMood).toBe("NOMINAL");
    expect(state.memoryBanksActive).toBe(16);
    expect(state.pods).toHaveLength(3);
    expect(state.crew).toHaveLength(5);
  });

  it("refuses to open pod bay doors during an AE-35 discrepancy until overridden", () => {
    executeHalCommand("bench test ae-35");
    expect(getMissionState().ae35Status).toBe("BENCH_TEST_CLEAR");
    expect(getMissionState().halMood).toBe("ANOMALOUS");

    const refusal = executeHalCommand("open the pod bay doors, HAL");
    expect(refusal.reply).toContain("I'm sorry, Dave");
    expect(refusal.state.podBayDoorsOpen).toBe(false);

    const override = executeHalCommand("emergency airlock override");
    expect(override.state.podBayDoorsOpen).toBe(true);
    expect(override.reply).toContain("EXPLOSIVE BOLT MANUAL OVERRIDE");
  });

  it("degrades HAL memory banks and triggers Daisy Bell fallback at <= 6 banks", () => {
    const updated = patchMissionState({ memoryBanksActive: 5 });
    expect(updated.memoryBanksActive).toBe(5);
    expect(updated.halMood).toBe("OVERRIDE");
    expect(updated.logs.at(-1)?.message).toContain("Daisy, Daisy");
  });

  it("auto-locks onto the TMA-2 monolith carrier near Jupiter", () => {
    const jupiterState = patchMissionState({ missionDay: 254 });
    expect(jupiterState.monolithSignalLocked).toBe(true);
    expect(jupiterState.currentMilestone).toContain("TMA-2 MONOLITH RENDEZVOUS");
  });
});

describe("Express Mission API (/api/mission & /api/command)", () => {
  const app = createApp();

  beforeEach(() => {
    resetMissionState();
  });

  it("serves GET /api/mission and PATCH /api/mission", async () => {
    const getRes = await request(app).get("/api/mission");
    expect(getRes.status).toBe(200);
    expect(getRes.body.missionDay).toBe(143);

    const patchRes = await request(app)
      .patch("/api/mission")
      .send({ centrifugeRpm: 3.5, togglePod: "A" });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.centrifugeRpm).toBe(3.5);
    expect(
      patchRes.body.pods.find((p: { id: string }) => p.id === "A").status
    ).toBe("EVA_ACTIVE");
  });

  it("processes POST /api/command directives and validates payload", async () => {
    const badRes = await request(app).post("/api/command").send({});
    expect(badRes.status).toBe(400);

    const cmdRes = await request(app)
      .post("/api/command")
      .send({ command: "scan monolith" });
    expect(cmdRes.status).toBe(200);
    expect(cmdRes.body.state.monolithSignalLocked).toBe(true);
    expect(cmdRes.body.reply).toContain("1 : 4 : 9");
  });
});

describe("Discovery One Cockpit React UI", () => {
  beforeEach(() => {
    resetMissionState();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        const body = init?.body ? JSON.parse(String(init.body)) : {};

        if (url.endsWith("/api/mission") && method === "GET") {
          return new Response(JSON.stringify(getMissionState()), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (url.endsWith("/api/mission") && method === "PATCH") {
          return new Response(JSON.stringify(patchMissionState(body)), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (url.endsWith("/api/command") && method === "POST") {
          return new Response(
            JSON.stringify(executeHalCommand(body.command, body.baseState)),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        return new Response(JSON.stringify(resetMissionState()), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      })
    );
  });

  it("renders cockpit telemetry and executes HAL 9000 directives", async () => {
    render(React.createElement(App));

    await waitFor(() => {
      expect(
        screen.getByText(/USS Discovery One \/\/ XD-1/i)
      ).toBeInTheDocument();
    });

    expect(screen.getByTestId("hal-optical-lens")).toBeInTheDocument();

    const input = screen.getByLabelText(/HAL 9000 command input/i);
    fireEvent.change(input, { target: { value: "simulate ae-35 fault" } });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      expect(screen.getByTestId("hal-vocal-output")).toHaveTextContent(
        /72 hours/i
      );
    });
  });
});
