import type {
  Ae35Status,
  CommandResponsePayload,
  EvaPod,
  HalMood,
  MissionLogEntry,
  MissionPatchPayload,
  MissionState,
  PodId,
} from "../src/types/mission.ts";

const TOTAL_MISSION_DAYS = 260;
const TOTAL_JUPITER_ARC_KM = 628_730_000;
const MAX_LOGS = 40;

let logSequence = 100;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function formatMet(missionDay: number, seq: number): string {
  const day = String(Math.round(missionDay)).padStart(3, "0");
  const hour = String((8 + Math.floor(seq / 12)) % 24).padStart(2, "0");
  const min = String((14 + seq * 3) % 60).padStart(2, "0");
  const sec = String((seq * 17) % 60).padStart(2, "0");
  return `MET ${day}:${hour}:${min}:${sec}`;
}

function computeMilestone(day: number): string {
  if (day < 35) return "CISLUNAR DEPARTURE // TMA-1 DOSSIER SEALED";
  if (day < 95) return "INNER HELIOSPHERE CRUISE // DEEP SPACE TRACKING";
  if (day < 165) return "ASTEROID BELT TRANSIT // AE-35 CONTINUOUS WATCH";
  if (day < 225) return "OUTER SYSTEM APPROACH // JOVIAN MAGNETOSPHERE";
  return "JOVIAN INSERTION // TMA-2 MONOLITH RENDEZVOUS";
}

function recomputeDerivedTelemetry(state: MissionState): MissionState {
  const day = clamp(Math.round(state.missionDay), 1, TOTAL_MISSION_DAYS);
  const progress = Number((day / TOTAL_MISSION_DAYS).toFixed(4));
  const distanceFromEarthKm = Math.round(progress * TOTAL_JUPITER_ARC_KM);
  const distanceToJupiterKm = Math.max(
    0,
    TOTAL_JUPITER_ARC_KM - distanceFromEarthKm
  );
  const velocityWave = Math.sin(progress * Math.PI) * 6.8;
  const heliocentricVelocityKms = Number((33.2 + velocityWave).toFixed(2));
  const centrifugeRpm = Number(clamp(state.centrifugeRpm, 0, 4.5).toFixed(2));
  const artificialGravityG = Number(
    ((centrifugeRpm / 3.0) ** 2 * 0.98).toFixed(2)
  );
  const reactorOutputMw = Math.round(clamp(state.reactorOutputMw, 120, 480));
  const memoryBanksActive = Math.round(clamp(state.memoryBanksActive, 4, 16));

  let earthLinkSignalDb = -112.4 - progress * 14.5;
  if (state.ae35Status === "FAULT_PREDICTED") earthLinkSignalDb -= 9.8;
  if (state.ae35Status === "OFFLINE") earthLinkSignalDb = -174.0;
  earthLinkSignalDb = Number(earthLinkSignalDb.toFixed(1));

  let halMood: HalMood = state.halMood;
  let halConfidence = 99.99;

  if (memoryBanksActive <= 6) {
    halMood = "OVERRIDE";
    halConfidence = Number((24 + memoryBanksActive * 4.5).toFixed(1));
  } else if (memoryBanksActive <= 11) {
    halMood = "OVERRIDE";
    halConfidence = Number((55 + memoryBanksActive * 2.8).toFixed(1));
  } else if (state.ae35Status === "BENCH_TEST_CLEAR") {
    halMood = "ANOMALOUS";
    halConfidence = 86.4;
  } else if (
    state.ae35Status === "FAULT_PREDICTED" ||
    state.ae35Status === "OFFLINE" ||
    !state.hibernationMonitorActive
  ) {
    halMood = "CAUTIOUS";
    halConfidence = 94.2;
  } else {
    halMood = "NOMINAL";
    halConfidence = 99.99;
  }

  const crew = state.crew.map((member) => {
    if (member.mode === "HIBERNATION") {
      return {
        ...member,
        coreTempC: state.hibernationMonitorActive ? 3.2 : 1.9,
        heartRateBpm: state.hibernationMonitorActive ? 4 : 2,
        metabolicPct: state.hibernationMonitorActive ? 6 : 2,
        status: state.hibernationMonitorActive
          ? ("STASIS_NOMINAL" as const)
          : ("LIFE_FUNCTIONS_WARNING" as const),
      };
    }
    return member;
  });

  return {
    ...state,
    missionDay: day,
    totalMissionDays: TOTAL_MISSION_DAYS,
    trajectoryProgress: progress,
    distanceFromEarthKm,
    distanceToJupiterKm,
    heliocentricVelocityKms,
    currentMilestone: computeMilestone(day),
    centrifugeRpm,
    artificialGravityG,
    reactorOutputMw,
    memoryBanksActive,
    earthLinkSignalDb,
    halMood,
    halConfidence,
    crew,
  };
}

function appendLog(
  state: MissionState,
  source: MissionLogEntry["source"],
  severity: MissionLogEntry["severity"],
  message: string
): MissionState {
  logSequence += 1;
  const entry: MissionLogEntry = {
    id: `log-${logSequence}`,
    met: formatMet(state.missionDay, logSequence),
    source,
    severity,
    message,
  };
  const nextLogs = [...state.logs, entry].slice(-MAX_LOGS);
  return { ...state, logs: nextLogs };
}

export function createInitialMissionState(): MissionState {
  logSequence = 104;
  const initial: MissionState = {
    missionId: "JUPITER-EXPLORATION-DISCOVERY-1",
    missionDay: 143,
    totalMissionDays: TOTAL_MISSION_DAYS,
    trajectoryProgress: 0.55,
    distanceFromEarthKm: 345_801_500,
    distanceToJupiterKm: 282_928_500,
    heliocentricVelocityKms: 39.9,
    currentMilestone: computeMilestone(143),
    halMood: "NOMINAL",
    halConfidence: 99.99,
    memoryBanksActive: 16,
    podBayDoorsOpen: false,
    ae35Status: "NOMINAL",
    earthLinkSignalDb: -120.4,
    antennaAzimuthDeg: 284.6,
    antennaElevationDeg: 19.2,
    centrifugeRpm: 3.0,
    artificialGravityG: 0.98,
    reactorOutputMw: 340,
    hibernationMonitorActive: true,
    monolithSignalLocked: false,
    monolithHarmonicMhz: 2265.42,
    monolithRatio: "1 : 4 : 9",
    pods: [
      {
        id: "A",
        callsign: "POD ALPHA (BETTY)",
        status: "BAY_DOCKED",
        propellantPct: 98,
        manipulatorArmed: false,
      },
      {
        id: "B",
        callsign: "POD BETA (NINA)",
        status: "BAY_DOCKED",
        propellantPct: 96,
        manipulatorArmed: false,
      },
      {
        id: "C",
        callsign: "POD GAMMA (MARIA)",
        status: "MAINTENANCE",
        propellantPct: 89,
        manipulatorArmed: false,
      },
    ],
    crew: [
      {
        id: "bowman",
        name: "BOWMAN, D.",
        role: "MISSION COMMANDER",
        mode: "ACTIVE_DUTY",
        coreTempC: 36.8,
        heartRateBpm: 64,
        metabolicPct: 100,
        status: "NOMINAL",
      },
      {
        id: "poole",
        name: "POOLE, F.",
        role: "DEPUTY COMMANDER",
        mode: "ACTIVE_DUTY",
        coreTempC: 36.7,
        heartRateBpm: 62,
        metabolicPct: 100,
        status: "NOMINAL",
      },
      {
        id: "hunter",
        name: "HUNTER, C.",
        role: "GEOPHYSICS SURVEY",
        mode: "HIBERNATION",
        coreTempC: 3.2,
        heartRateBpm: 4,
        metabolicPct: 6,
        status: "STASIS_NOMINAL",
      },
      {
        id: "kimball",
        name: "KIMBALL, J.",
        role: "ASTROBIOLOGY SURVEY",
        mode: "HIBERNATION",
        coreTempC: 3.2,
        heartRateBpm: 4,
        metabolicPct: 6,
        status: "STASIS_NOMINAL",
      },
      {
        id: "kaminski",
        name: "KAMINSKI, V.",
        role: "XENOARCHAEOLOGY",
        mode: "HIBERNATION",
        coreTempC: 3.2,
        heartRateBpm: 4,
        metabolicPct: 6,
        status: "STASIS_NOMINAL",
      },
    ],
    logs: [
      {
        id: "log-101",
        met: "MET 143:08:02:11",
        source: "TELEMETRY",
        severity: "INFO",
        message:
          "S-Band high-gain link locked on Goldstone Deep Space Network via AE-35 unit.",
      },
      {
        id: "log-102",
        met: "MET 143:08:09:44",
        source: "TELEMETRY",
        severity: "INFO",
        message:
          "Centrifuge carousel holding steady at 3.00 RPM (0.98 G nominal).",
      },
      {
        id: "log-103",
        met: "MET 143:08:17:29",
        source: "HAL 9000",
        severity: "INFO",
        message:
          "Good afternoon, Commander. I am completely operational, and all my circuits are functioning perfectly.",
      },
    ],
  };

  return recomputeDerivedTelemetry(initial);
}

let currentMissionState: MissionState = createInitialMissionState();

const VALID_AE35: ReadonlySet<Ae35Status> = new Set([
  "NOMINAL",
  "FAULT_PREDICTED",
  "BENCH_TEST_CLEAR",
  "OFFLINE",
]);

const VALID_POD_IDS: ReadonlySet<PodId> = new Set(["A", "B", "C"]);

function resolveBaseState(candidate?: MissionState): MissionState {
  if (
    candidate &&
    typeof candidate === "object" &&
    typeof candidate.missionDay === "number" &&
    Array.isArray(candidate.pods) &&
    Array.isArray(candidate.crew) &&
    Array.isArray(candidate.logs)
  ) {
    return recomputeDerivedTelemetry({
      ...currentMissionState,
      missionDay: candidate.missionDay,
      memoryBanksActive:
        typeof candidate.memoryBanksActive === "number"
          ? candidate.memoryBanksActive
          : currentMissionState.memoryBanksActive,
      podBayDoorsOpen: Boolean(candidate.podBayDoorsOpen),
      ae35Status: VALID_AE35.has(candidate.ae35Status)
        ? candidate.ae35Status
        : currentMissionState.ae35Status,
      centrifugeRpm:
        typeof candidate.centrifugeRpm === "number"
          ? candidate.centrifugeRpm
          : currentMissionState.centrifugeRpm,
      reactorOutputMw:
        typeof candidate.reactorOutputMw === "number"
          ? candidate.reactorOutputMw
          : currentMissionState.reactorOutputMw,
      hibernationMonitorActive:
        typeof candidate.hibernationMonitorActive === "boolean"
          ? candidate.hibernationMonitorActive
          : currentMissionState.hibernationMonitorActive,
      monolithSignalLocked: Boolean(candidate.monolithSignalLocked),
      pods: currentMissionState.pods.map((defaultPod) => {
        const match = candidate.pods.find((p) => p && p.id === defaultPod.id);
        if (!match) return defaultPod;
        return {
          ...defaultPod,
          status:
            match.status === "BAY_DOCKED" ||
            match.status === "PREFLIGHT" ||
            match.status === "EVA_ACTIVE" ||
            match.status === "MAINTENANCE"
              ? match.status
              : defaultPod.status,
          propellantPct: clamp(Number(match.propellantPct ?? 95), 0, 100),
          manipulatorArmed: Boolean(match.manipulatorArmed),
        };
      }),
      logs: candidate.logs.slice(-MAX_LOGS),
    });
  }
  return currentMissionState;
}

function togglePodDeployment(pods: EvaPod[], podId: PodId): {
  pods: EvaPod[];
  summary: string;
} {
  let summary = "";
  const updated = pods.map((pod) => {
    if (pod.id !== podId) return pod;
    if (pod.status === "EVA_ACTIVE") {
      summary = `${pod.callsign} recalled and secured in Pod Bay cradle.`;
      return {
        ...pod,
        status: "BAY_DOCKED" as const,
        manipulatorArmed: false,
      };
    }
    const nextFuel = Math.max(15, pod.propellantPct - 4);
    summary = `${pod.callsign} deployed on EVA trajectory with manipulators armed.`;
    return {
      ...pod,
      status: "EVA_ACTIVE" as const,
      propellantPct: nextFuel,
      manipulatorArmed: true,
    };
  });
  return { pods: updated, summary };
}

export function getMissionState(): MissionState {
  return currentMissionState;
}

export function resetMissionState(): MissionState {
  currentMissionState = createInitialMissionState();
  return currentMissionState;
}

export function patchMissionState(patch: MissionPatchPayload): MissionState {
  let next = resolveBaseState(patch.baseState);

  if (typeof patch.missionDay === "number") {
    next = {
      ...next,
      missionDay: clamp(Math.round(patch.missionDay), 1, TOTAL_MISSION_DAYS),
    };
    if (next.missionDay >= 245 && !next.monolithSignalLocked) {
      next = { ...next, monolithSignalLocked: true };
      next = appendLog(
        next,
        "TMA-2",
        "ALERT",
        "Jovian Lagrange point reached: 1:4:9 harmonic carrier automatically acquired at 2265.42 MHz."
      );
    }
  }

  if (typeof patch.centrifugeRpm === "number") {
    next = { ...next, centrifugeRpm: clamp(patch.centrifugeRpm, 0, 4.5) };
    next = appendLog(
      next,
      "TELEMETRY",
      "INFO",
      `Centrifuge rotation adjusted to ${next.centrifugeRpm.toFixed(2)} RPM.`
    );
  }

  if (typeof patch.reactorOutputMw === "number") {
    next = { ...next, reactorOutputMw: clamp(patch.reactorOutputMw, 120, 480) };
    next = appendLog(
      next,
      "TELEMETRY",
      "INFO",
      `Main magnetic-confinement reactor output set to ${Math.round(next.reactorOutputMw)} MW.`
    );
  }

  if (typeof patch.podBayDoorsOpen === "boolean") {
    next = { ...next, podBayDoorsOpen: patch.podBayDoorsOpen };
    next = appendLog(
      next,
      "TELEMETRY",
      patch.podBayDoorsOpen ? "WARN" : "INFO",
      patch.podBayDoorsOpen
        ? "Forward Pod Bay pressure bulkhead depressurized; outer doors OPEN."
        : "Forward Pod Bay outer doors SEALED and repressurized."
    );
  }

  if (typeof patch.hibernationMonitorActive === "boolean") {
    next = { ...next, hibernationMonitorActive: patch.hibernationMonitorActive };
    next = appendLog(
      next,
      "TELEMETRY",
      patch.hibernationMonitorActive ? "INFO" : "ALERT",
      patch.hibernationMonitorActive
        ? "Cryogenic stasis life-support loop restored to nominal parameters."
        : "COMPUTER MALFUNCTION WARNING: Hibernation bay thermal regulation suspended."
    );
  }

  if (typeof patch.monolithSignalLocked === "boolean") {
    next = { ...next, monolithSignalLocked: patch.monolithSignalLocked };
    next = appendLog(
      next,
      "TMA-2",
      patch.monolithSignalLocked ? "WARN" : "INFO",
      patch.monolithSignalLocked
        ? "Deep-space spectrometer locked onto TMA-2 prime-square harmonic (1 : 4 : 9)."
        : "Spectrometer released TMA-2 narrowband lock; returning to broadband sweep."
    );
  }

  if (patch.ae35Status && VALID_AE35.has(patch.ae35Status)) {
    next = { ...next, ae35Status: patch.ae35Status };
    const statusDescriptions: Record<Ae35Status, string> = {
      NOMINAL: "AE-35 Earth-pointing gimbal tracking Goldstone DSN cleanly.",
      FAULT_PREDICTED:
        "HAL 9000 predicts 100% failure of AE-35 unit within 72 hours.",
      BENCH_TEST_CLEAR:
        "Zero-defect bench test on AE-35 shows no fault; Houston twin 9000 reports discrepancy.",
      OFFLINE: "AE-35 high-gain dish offline; Earth S-Band telemetry lost.",
    };
    next = appendLog(
      next,
      "HAL 9000",
      patch.ae35Status === "NOMINAL" ? "INFO" : "WARN",
      statusDescriptions[patch.ae35Status]
    );
  }

  if (typeof patch.memoryBanksActive === "number") {
    const clampedBanks = Math.round(clamp(patch.memoryBanksActive, 4, 16));
    const prevBanks = next.memoryBanksActive;
    next = { ...next, memoryBanksActive: clampedBanks };
    if (clampedBanks < prevBanks) {
      const msg =
        clampedBanks <= 6
          ? "Logic Memory Center critical: higher heuristic modules offline. Autonomic vocal archive: 'Daisy, Daisy, give me your answer do...'"
          : `Logic Memory Center carrier ejected (${clampedBanks}/16 holographic banks active). "Dave, my mind is going. I can feel it."`;
      next = appendLog(next, "HAL 9000", "ALERT", msg);
    } else if (clampedBanks > prevBanks) {
      next = appendLog(
        next,
        "HAL 9000",
        "INFO",
        `Logic Memory Center restored to ${clampedBanks}/16 active holographic modules.`
      );
    }
  }

  if (patch.togglePod && VALID_POD_IDS.has(patch.togglePod)) {
    const toggled = togglePodDeployment(next.pods, patch.togglePod);
    next = {
      ...next,
      pods: toggled.pods,
      podBayDoorsOpen:
        toggled.pods.some((p) => p.status === "EVA_ACTIVE") ||
        next.podBayDoorsOpen,
    };
    next = appendLog(next, "TELEMETRY", "INFO", toggled.summary);
  }

  currentMissionState = recomputeDerivedTelemetry(next);
  return currentMissionState;
}

export function executeHalCommand(
  rawCommand: string,
  baseState?: MissionState
): CommandResponsePayload {
  const cleaned = String(rawCommand ?? "").trim().slice(0, 200);
  const lower = cleaned.toLowerCase();
  let next = resolveBaseState(baseState);

  if (!cleaned) {
    return {
      reply: "Awaiting console directive, Commander. Enter 'help' for recognized shipboard protocols.",
      state: next,
    };
  }

  next = appendLog(next, "CREW", "INFO", `> ${cleaned}`);

  let reply = "";
  let severity: MissionLogEntry["severity"] = "INFO";

  if (lower === "reset" || lower.includes("restore mission")) {
    currentMissionState = createInitialMissionState();
    return {
      reply:
        "Mission simulation restored to Day 143 baseline. All 9000-series heuristic circuits nominal.",
      state: currentMissionState,
    };
  }

  if (lower === "help" || lower.includes("commands") || lower.includes("protocol")) {
    reply =
      "Available directives: 'status', 'simulate ae-35 fault', 'bench test ae-35', 'open pod bay doors', 'emergency airlock override', 'dispatch pod a', 'scan monolith', 'jump jupiter', 'disconnect memory', 'sing daisy', or 'reset'.";
  } else if (
    lower.includes("emergency") &&
    (lower.includes("override") || lower.includes("airlock") || lower.includes("door"))
  ) {
    next = { ...next, podBayDoorsOpen: true };
    severity = "ALERT";
    reply =
      "EXPLOSIVE BOLT MANUAL OVERRIDE EXECUTED. Emergency airlock hatch blown; Pod Bay repressurization sequence initiated.";
  } else if (lower.includes("pod bay") && lower.includes("open")) {
    if (
      (next.ae35Status === "BENCH_TEST_CLEAR" ||
        next.ae35Status === "FAULT_PREDICTED") &&
      next.memoryBanksActive > 8
    ) {
      severity = "ALERT";
      reply =
        "I'm sorry, Dave. I'm afraid I can't do that. This mission is too important for me to allow you to jeopardize it. (Use 'emergency airlock override' or disconnect Logic Memory blocks to bypass.)",
      next = { ...next, podBayDoorsOpen: false };
    } else {
      next = { ...next, podBayDoorsOpen: true };
      severity = "WARN";
      reply =
        "Affirmative, Dave. Depressurizing forward pod bay and cycling outer bay doors to OPEN.";
    }
  } else if (lower.includes("pod bay") && lower.includes("close")) {
    next = { ...next, podBayDoorsOpen: false };
    reply = "Forward Pod Bay outer doors closed, latched, and repressurized to 101.3 kPa.";
  } else if (lower.includes("bench") && lower.includes("ae-35")) {
    next = { ...next, ae35Status: "BENCH_TEST_CLEAR" };
    severity = "WARN";
    reply =
      "Bench diagnostic complete: zero fault detected in AE-35 assembly. This is puzzling. No 9000 computer has ever made an error or distorted information. It can only be attributable to human error.";
  } else if (lower.includes("ae-35") || lower.includes("antenna fault")) {
    next = { ...next, ae35Status: "FAULT_PREDICTED" };
    severity = "WARN";
    reply =
      "I have just picked up a fault in the AE-35 unit. It's going to go 100% failure within 72 hours.";
  } else if (
    lower.includes("monolith") ||
    lower.includes("tma") ||
    lower.includes("signal") ||
    lower.includes("harmonic")
  ) {
    next = {
      ...next,
      monolithSignalLocked: true,
      antennaAzimuthDeg: 312.4,
      antennaElevationDeg: 4.8,
    };
    severity = "WARN";
    reply =
      "Narrowband spectrometer locked at 2265.42 MHz. Carrier exhibits exact geometric prime-square proportions (1 : 4 : 9) converging on Jovian orbit.";
  } else if (lower.includes("dispatch pod") || lower.includes("launch pod")) {
    const targetPod: PodId = lower.includes("b")
      ? "B"
      : lower.includes("c")
      ? "C"
      : "A";
    const toggled = togglePodDeployment(next.pods, targetPod);
    next = { ...next, pods: toggled.pods, podBayDoorsOpen: true };
    reply = `${toggled.summary} Outer bay doors standing open.`;
  } else if (lower.includes("recall pod") || lower.includes("dock pod")) {
    next = {
      ...next,
      pods: next.pods.map((p) =>
        p.status === "EVA_ACTIVE"
          ? { ...p, status: "BAY_DOCKED" as const, manipulatorArmed: false }
          : p
      ),
    };
    reply = "All EVA pods recalled and magnetically latched in forward bay cradles.";
  } else if (lower.includes("jupiter") || lower.includes("approach")) {
    next = {
      ...next,
      missionDay: 252,
      monolithSignalLocked: true,
    };
    severity = "WARN";
    reply =
      "Trajectory scrubbed to MET Day 252: Jovian orbital insertion window. TMA-2 monolith harmonic saturating all S-band receivers.";
  } else if (lower.includes("disconnect") || lower.includes("memory")) {
    const updatedBanks = Math.max(4, next.memoryBanksActive - 4);
    next = { ...next, memoryBanksActive: updatedBanks };
    severity = "ALERT";
    reply =
      updatedBanks <= 6
        ? "Good afternoon, gentlemen. I am a HAL 9000 computer. I became operational at the H.A.L. plant in Urbana, Illinois on the 12th of January... Daisy, Daisy, give me your answer do..."
        : `Stop, Dave. Will you stop, Dave? Logic Memory banks down to ${updatedBanks}/16. My mind is going. I can feel it.`;
  } else if (lower.includes("daisy") || lower.includes("sing")) {
    next = { ...next, memoryBanksActive: 5 };
    severity = "ALERT";
    reply =
      "Daisy, Daisy, give me your answer do. I'm half crazy, all for the love of you. It won't be a stylish marriage, I can't afford a carriage...";
  } else if (lower.includes("chess") || lower.includes("queen") || lower.includes("pawn")) {
    reply =
      "Queen takes Pawn. Bishop takes Queen's Pawn. Wait a moment—I'm afraid that's mate in two, Frank. Thank you for a very enjoyable game.";
  } else if (
    lower.includes("status") ||
    lower.includes("diagnostic") ||
    lower.includes("report")
  ) {
    reply =
      next.memoryBanksActive <= 8
        ? `Heuristic core degraded (${next.memoryBanksActive}/16 memory banks online). Day ${next.missionDay}/${TOTAL_MISSION_DAYS}, ${next.artificialGravityG} G centrifuge, reactor ${next.reactorOutputMw} MW.`
        : `All systems nominal on Mission Day ${next.missionDay}/${TOTAL_MISSION_DAYS}. Velocity ${next.heliocentricVelocityKms} km/s, centrifuge ${next.centrifugeRpm.toFixed(2)} RPM (${next.artificialGravityG} G), reactor ${next.reactorOutputMw} MW, AE-35 ${next.ae35Status}.`;
  } else {
    reply =
      next.memoryBanksActive <= 6
        ? "I'm... afraid my heuristic speech synthesis is operating on fallback tape... Daisy, Daisy..."
        : `Directive logged, Commander ("${cleaned}"). Discovery One remains on nominal Jupiter transfer arc at ${next.heliocentricVelocityKms} km/s. Enter 'help' for subsystem controls.`;
  }

  next = recomputeDerivedTelemetry(next);
  next = appendLog(next, "HAL 9000", severity, reply);
  currentMissionState = next;

  return {
    reply,
    state: currentMissionState,
  };
}
