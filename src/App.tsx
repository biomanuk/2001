import React, { useCallback, useEffect, useState } from "react";
import { RotateCcw, Satellite } from "lucide-react";
import {
  fetchMissionState,
  resetMissionSimulation,
  sendHalCommand,
  updateMissionState,
} from "./api/missionClient";
import { HalConsole } from "./components/HalConsole";
import { SystemsDashboard } from "./components/SystemsDashboard";
import { TrajectoryCanvas } from "./components/TrajectoryCanvas";
import type { MissionPatchPayload, MissionState } from "./types/mission";
import { cockpitAudio } from "./utils/audioSynth";

export const App: React.FC = () => {
  const [mission, setMission] = useState<MissionState | null>(null);
  const [lastReply, setLastReply] = useState<string>(
    "Good afternoon, Commander. I am completely operational, and all my circuits are functioning perfectly."
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audioEnabled, setAudioEnabled] = useState(true);

  useEffect(() => {
    let active = true;
    fetchMissionState()
      .then((data) => {
        if (!active) return;
        setMission(data);
        const lastHal = [...data.logs]
          .reverse()
          .find((entry) => entry.source === "HAL 9000");
        if (lastHal) {
          setLastReply(lastHal.message);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Unable to load ship telemetry."
        );
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      cockpitAudio.enabled = next;
      if (next) cockpitAudio.playTelemetryBeep();
      return next;
    });
  }, []);

  const handlePatch = useCallback(
    async (patch: MissionPatchPayload) => {
      if (!mission) return;
      setBusy(true);
      setError(null);
      try {
        const updated = await updateMissionState({
          ...patch,
          baseState: mission,
        });
        setMission(updated);

        if (patch.monolithSignalLocked) {
          cockpitAudio.playMonolithChord();
        } else if (
          patch.hibernationMonitorActive === false ||
          patch.ae35Status === "FAULT_PREDICTED" ||
          patch.ae35Status === "BENCH_TEST_CLEAR"
        ) {
          cockpitAudio.playAlertChime();
        } else if (
          typeof patch.memoryBanksActive === "number" &&
          patch.memoryBanksActive <= 6
        ) {
          cockpitAudio.playDaisyMotif();
        } else {
          cockpitAudio.playTelemetryBeep();
        }

        const latestHal = [...updated.logs]
          .reverse()
          .find((l) => l.source === "HAL 9000");
        if (latestHal) {
          setLastReply(latestHal.message);
        }
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Failed to update subsystem."
        );
      } finally {
        setBusy(false);
      }
    },
    [mission]
  );

  const handleSendCommand = useCallback(
    async (command: string) => {
      setBusy(true);
      setError(null);
      try {
        const result = await sendHalCommand(command, mission ?? undefined);
        setMission(result.state);
        setLastReply(result.reply);

        const lower = command.toLowerCase();
        if (lower.includes("daisy") || result.state.memoryBanksActive <= 6) {
          cockpitAudio.playDaisyMotif();
        } else if (lower.includes("monolith") || lower.includes("tma")) {
          cockpitAudio.playMonolithChord();
        } else if (
          result.state.halMood === "ANOMALOUS" ||
          result.state.halMood === "CAUTIOUS"
        ) {
          cockpitAudio.playAlertChime();
        } else {
          cockpitAudio.playTelemetryBeep();
        }
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Command transmission failed."
        );
      } finally {
        setBusy(false);
      }
    },
    [mission]
  );

  const handleReset = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const fresh = await resetMissionSimulation();
      setMission(fresh);
      setLastReply(
        "Mission simulation restored to Day 143 baseline. All 9000-series heuristic circuits nominal."
      );
      cockpitAudio.playTelemetryBeep();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setBusy(false);
    }
  }, []);

  if (!mission) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#05070b] p-6 font-mono text-slate-300">
        <div className="rounded-xl border border-slate-800 bg-[#0a0e17] px-8 py-6 text-center space-y-2">
          <div className="mx-auto h-5 w-5 animate-ping rounded-full bg-red-500/80" />
          <div className="text-xs uppercase tracking-[0.25em]">
            Initializing XD-1 Discovery One Telemetry Bus...
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Spacecraft Flight Deck Header */}
      <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-[#070a11]/95 backdrop-blur px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/40 bg-red-950/30 text-red-400">
              <Satellite className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-mono text-sm font-bold uppercase tracking-[0.22em] text-white sm:text-base">
                  USS Discovery One // XD-1
                </h1>
                <span className="hidden rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-300 sm:inline-block">
                  2001 JUPITER MISSION CONTROL
                </span>
              </div>
              <p className="font-mono text-[11px] text-slate-400">
                Flight Deck Command &bull; S-Band Deep Space Telemetry &bull;{" "}
                {mission.missionId}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {!mission.hibernationMonitorActive && (
              <span className="animate-pulse rounded border border-red-500 bg-red-600/25 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-red-200">
                Computer Malfunction
              </span>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReset()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-xs text-slate-200 transition hover:border-slate-500 hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Baseline
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div className="mx-auto mt-3 w-full max-w-7xl px-4 sm:px-6">
          <div className="rounded-lg border border-red-500/50 bg-red-950/40 px-4 py-2 font-mono text-xs text-red-200">
            TELEMETRY BUS NOTICE: {error}
          </div>
        </div>
      )}

      {/* Main Cockpit Grid */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <HalConsole
            mission={mission}
            lastReply={lastReply}
            busy={busy}
            audioEnabled={audioEnabled}
            onToggleAudio={handleToggleAudio}
            onSendCommand={handleSendCommand}
            onChangeMemoryBanks={(banks) =>
              handlePatch({ memoryBanksActive: banks })
            }
          />
        </div>

        <div className="lg:col-span-7 space-y-5">
          <TrajectoryCanvas
            mission={mission}
            busy={busy}
            onScrubDay={(day) => handlePatch({ missionDay: day })}
            onToggleMonolithLock={(locked) =>
              handlePatch({ monolithSignalLocked: locked })
            }
          />
          <SystemsDashboard
            mission={mission}
            busy={busy}
            onPatch={handlePatch}
          />
        </div>
      </main>

      <footer className="border-t border-slate-900 bg-[#05070b] px-4 py-3 text-center font-mono text-[11px] text-slate-500">
        UNITED STATES ASTRONAUTICS AGENCY // DISCOVERY ONE FLIGHT SYSTEMS // HAL
        9000 SERIES-III URBANA HEURISTIC CORE
      </footer>
    </div>
  );
};

export default App;
