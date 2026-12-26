import type {
  CommandResponsePayload,
  MissionPatchPayload,
  MissionState,
} from "../types/mission";

export async function fetchMissionState(): Promise<MissionState> {
  const res = await fetch("/api/mission", {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Telemetry link failed (${res.status})`);
  }
  return (await res.json()) as MissionState;
}

export async function updateMissionState(
  patch: MissionPatchPayload
): Promise<MissionState> {
  const res = await fetch("/api/mission", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    throw new Error(`Subsystem update failed (${res.status})`);
  }
  return (await res.json()) as MissionState;
}

export async function resetMissionSimulation(): Promise<MissionState> {
  const res = await fetch("/api/mission/reset", {
    method: "POST",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    const fallback = await fetch("/api/mission", {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    if (!fallback.ok) {
      throw new Error(`Mission reset failed (${res.status})`);
    }
    return (await fallback.json()) as MissionState;
  }
  return (await res.json()) as MissionState;
}

export async function sendHalCommand(
  command: string,
  baseState?: MissionState
): Promise<CommandResponsePayload> {
  const res = await fetch("/api/command", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ command, baseState }),
  });
  if (!res.ok) {
    throw new Error(`HAL 9000 console error (${res.status})`);
  }
  return (await res.json()) as CommandResponsePayload;
}
