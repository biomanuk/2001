export type HalMood = "NOMINAL" | "CAUTIOUS" | "ANOMALOUS" | "OVERRIDE";

export type Ae35Status =
  | "NOMINAL"
  | "FAULT_PREDICTED"
  | "BENCH_TEST_CLEAR"
  | "OFFLINE";

export type PodId = "A" | "B" | "C";

export type PodStatus =
  | "BAY_DOCKED"
  | "PREFLIGHT"
  | "EVA_ACTIVE"
  | "MAINTENANCE";

export interface EvaPod {
  id: PodId;
  callsign: string;
  status: PodStatus;
  propellantPct: number;
  manipulatorArmed: boolean;
}

export interface CrewMember {
  id: string;
  name: string;
  role: string;
  mode: "ACTIVE_DUTY" | "HIBERNATION";
  coreTempC: number;
  heartRateBpm: number;
  metabolicPct: number;
  status: "NOMINAL" | "STASIS_NOMINAL" | "LIFE_FUNCTIONS_WARNING";
}

export interface MissionLogEntry {
  id: string;
  met: string;
  source: "HAL 9000" | "CREW" | "TELEMETRY" | "TMA-2";
  severity: "INFO" | "WARN" | "ALERT";
  message: string;
}

export interface MissionState {
  missionId: string;
  missionDay: number;
  totalMissionDays: number;
  trajectoryProgress: number;
  distanceFromEarthKm: number;
  distanceToJupiterKm: number;
  heliocentricVelocityKms: number;
  currentMilestone: string;
  halMood: HalMood;
  halConfidence: number;
  memoryBanksActive: number;
  podBayDoorsOpen: boolean;
  ae35Status: Ae35Status;
  earthLinkSignalDb: number;
  antennaAzimuthDeg: number;
  antennaElevationDeg: number;
  centrifugeRpm: number;
  artificialGravityG: number;
  reactorOutputMw: number;
  hibernationMonitorActive: boolean;
  monolithSignalLocked: boolean;
  monolithHarmonicMhz: number;
  monolithRatio: string;
  pods: EvaPod[];
  crew: CrewMember[];
  logs: MissionLogEntry[];
}

export interface MissionPatchPayload {
  missionDay?: number;
  centrifugeRpm?: number;
  reactorOutputMw?: number;
  podBayDoorsOpen?: boolean;
  hibernationMonitorActive?: boolean;
  monolithSignalLocked?: boolean;
  ae35Status?: Ae35Status;
  memoryBanksActive?: number;
  togglePod?: PodId;
  baseState?: MissionState;
}

export interface CommandRequestPayload {
  command: string;
  baseState?: MissionState;
}

export interface CommandResponsePayload {
  reply: string;
  state: MissionState;
}
