import React from "react";
import {
  Activity,
  Antenna,
  DoorOpen,
  Gauge,
  Orbit,
  Zap,
} from "lucide-react";
import type {
  Ae35Status,
  MissionPatchPayload,
  MissionState,
  PodId,
} from "../types/mission";

interface SystemsDashboardProps {
  mission: MissionState;
  busy: boolean;
  onPatch: (patch: MissionPatchPayload) => Promise<void>;
}

const AE35_MODES: Array<{ value: Ae35Status; label: string }> = [
  { value: "NOMINAL", label: "Nominal Track" },
  { value: "FAULT_PREDICTED", label: "72h Fault Alert" },
  { value: "BENCH_TEST_CLEAR", label: "Bench Test Clear" },
  { value: "OFFLINE", label: "Dish Offline" },
];

export const SystemsDashboard: React.FC<SystemsDashboardProps> = ({
  mission,
  busy,
  onPatch,
}) => {
  const togglePod = (podId: PodId) => {
    void onPatch({ togglePod: podId });
  };

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {/* AE-35 High-Gain Antenna Control */}
      <section
        aria-label="AE-35 High-Gain Antenna Telemetry"
        className="rounded-xl border border-slate-800/90 bg-[#0a0e17]/95 p-4 space-y-3"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <Antenna className="h-4 w-4 text-amber-400" />
            <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-slate-200">
              COM // AE-35 High-Gain Unit
            </h3>
          </div>
          <span
            className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
              mission.ae35Status === "NOMINAL"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/50 bg-amber-500/15 text-amber-300"
            }`}
          >
            {mission.ae35Status}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 font-mono text-xs">
          <div className="rounded border border-slate-800 bg-slate-950/70 p-2">
            <div className="text-[10px] text-slate-500">DSN LINK</div>
            <div className="font-semibold tabular-nums text-slate-100">
              {mission.earthLinkSignalDb} dBm
            </div>
          </div>
          <div className="rounded border border-slate-800 bg-slate-950/70 p-2">
            <div className="text-[10px] text-slate-500">AZIMUTH</div>
            <div className="font-semibold tabular-nums text-slate-100">
              {mission.antennaAzimuthDeg.toFixed(1)}&deg;
            </div>
          </div>
          <div className="rounded border border-slate-800 bg-slate-950/70 p-2">
            <div className="text-[10px] text-slate-500">ELEVATION</div>
            <div className="font-semibold tabular-nums text-slate-100">
              {mission.antennaElevationDeg.toFixed(1)}&deg;
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {AE35_MODES.map((mode) => {
            const selected = mission.ae35Status === mode.value;
            return (
              <button
                key={mode.value}
                type="button"
                disabled={busy}
                onClick={() => void onPatch({ ae35Status: mode.value })}
                className={`rounded border px-2.5 py-1.5 font-mono text-[11px] transition cursor-pointer ${
                  selected
                    ? "border-amber-400/70 bg-amber-500/15 text-amber-200 font-semibold"
                    : "border-slate-800 bg-slate-900/90 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Forward Pod Bay & EVA Pods */}
      <section
        aria-label="Forward Pod Bay and EVA Pods"
        className="rounded-xl border border-slate-800/90 bg-[#0a0e17]/95 p-4 space-y-3"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <DoorOpen className="h-4 w-4 text-sky-400" />
            <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-slate-200">
              EVA // Pod Bay Deck
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void onPatch({ podBayDoorsOpen: !mission.podBayDoorsOpen })
            }
            className={`rounded border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition cursor-pointer ${
              mission.podBayDoorsOpen
                ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
            }`}
          >
            Bay Doors: {mission.podBayDoorsOpen ? "OPEN" : "SEALED"}
          </button>
        </div>

        <div className="space-y-2">
          {mission.pods.map((pod) => {
            const active = pod.status === "EVA_ACTIVE";
            return (
              <div
                key={pod.id}
                className="flex items-center justify-between rounded-lg border border-slate-800/90 bg-slate-950/70 px-3 py-2"
              >
                <div>
                  <div className="font-mono text-xs font-semibold text-slate-100">
                    {pod.callsign}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400">
                    {pod.status} // FUEL {pod.propellantPct}%
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => togglePod(pod.id)}
                  className={`rounded border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition cursor-pointer ${
                    active
                      ? "border-sky-400/60 bg-sky-500/20 text-sky-200"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-500/50 hover:text-white"
                  }`}
                >
                  {active ? "Recall Pod" : "Launch EVA"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Centrifuge & Main Reactor Engineering */}
      <section
        aria-label="Centrifuge and Reactor Engineering"
        className="rounded-xl border border-slate-800/90 bg-[#0a0e17]/95 p-4 space-y-3.5"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <Orbit className="h-4 w-4 text-emerald-400" />
            <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-slate-200">
              ENG // Centrifuge &amp; Reactor
            </h3>
          </div>
          <span className="font-mono text-[11px] text-emerald-300 tabular-nums">
            {mission.artificialGravityG} G // {mission.reactorOutputMw} MW
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between font-mono text-xs">
            <label
              htmlFor="centrifuge-rpm-slider"
              className="flex items-center gap-1.5 text-slate-300"
            >
              <Gauge className="h-3.5 w-3.5 text-emerald-400" />
              Carousel Rotation
            </label>
            <span className="tabular-nums text-slate-200">
              {mission.centrifugeRpm.toFixed(2)} RPM ({mission.artificialGravityG} G)
            </span>
          </div>
          <input
            id="centrifuge-rpm-slider"
            type="range"
            min={0}
            max={4.5}
            step={0.25}
            value={mission.centrifugeRpm}
            disabled={busy}
            onChange={(e) =>
              void onPatch({ centrifugeRpm: Number(e.target.value) })
            }
            className="w-full accent-emerald-400 cursor-pointer"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between font-mono text-xs">
            <label
              htmlFor="reactor-mw-slider"
              className="flex items-center gap-1.5 text-slate-300"
            >
              <Zap className="h-3.5 w-3.5 text-amber-400" />
              Magnetic Plasma Reactor
            </label>
            <span className="tabular-nums text-slate-200">
              {mission.reactorOutputMw} MW
            </span>
          </div>
          <input
            id="reactor-mw-slider"
            type="range"
            min={120}
            max={480}
            step={10}
            value={mission.reactorOutputMw}
            disabled={busy}
            onChange={(e) =>
              void onPatch({ reactorOutputMw: Number(e.target.value) })
            }
            className="w-full accent-amber-400 cursor-pointer"
          />
        </div>
      </section>

      {/* Crew & Cryogenic Hibernation Bay */}
      <section
        aria-label="Crew and Cryogenic Hibernation Telemetry"
        className="rounded-xl border border-slate-800/90 bg-[#0a0e17]/95 p-4 space-y-3"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <Activity
              className={`h-4 w-4 ${
                mission.hibernationMonitorActive
                  ? "text-emerald-400"
                  : "text-red-400"
              }`}
            />
            <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-slate-200">
              HIB // Crew Biotelemetry
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void onPatch({
                hibernationMonitorActive: !mission.hibernationMonitorActive,
              })
            }
            className={`rounded border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition cursor-pointer ${
              mission.hibernationMonitorActive
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-red-500/60 bg-red-500/20 text-red-200"
            }`}
          >
            {mission.hibernationMonitorActive
              ? "Stasis Loop: Nominal"
              : "Life Functions Warning"}
          </button>
        </div>

        <div className="space-y-1.5">
          {mission.crew.map((member) => {
            const warn = member.status === "LIFE_FUNCTIONS_WARNING";
            return (
              <div
                key={member.id}
                className={`flex items-center justify-between rounded border px-2.5 py-1.5 font-mono text-[11px] ${
                  warn
                    ? "border-red-500/50 bg-red-950/35 text-red-200"
                    : "border-slate-800/90 bg-slate-950/60 text-slate-200"
                }`}
              >
                <div>
                  <span className="font-semibold">{member.name}</span>{" "}
                  <span className="text-[10px] text-slate-500">
                    // {member.role}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 tabular-nums text-[10px]">
                  <span>{member.coreTempC.toFixed(1)}&deg;C</span>
                  <span>{member.heartRateBpm} BPM</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-semibold ${
                      warn
                        ? "bg-red-500/30 text-red-200"
                        : member.mode === "HIBERNATION"
                        ? "bg-sky-500/15 text-sky-300"
                        : "bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    {warn
                      ? "WARNING"
                      : member.mode === "HIBERNATION"
                      ? "STASIS"
                      : "AWAKE"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
