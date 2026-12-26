import React, { useEffect, useRef, useState } from "react";
import { Cpu, Send, ShieldAlert, Terminal, Volume2, VolumeX } from "lucide-react";
import type { MissionState } from "../types/mission";

interface HalConsoleProps {
  mission: MissionState;
  lastReply: string;
  busy: boolean;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  onSendCommand: (command: string) => Promise<void>;
  onChangeMemoryBanks: (banks: number) => Promise<void>;
}

const PRESET_DIRECTIVES = [
  { label: "System Status", cmd: "status" },
  { label: "Simulate AE-35 Fault", cmd: "simulate ae-35 fault" },
  { label: "Bench Test AE-35", cmd: "bench test ae-35" },
  { label: "Open Pod Bay Doors", cmd: "open pod bay doors" },
  { label: "Airlock Override", cmd: "emergency airlock override" },
  { label: "Scan TMA-2 Monolith", cmd: "scan monolith" },
  { label: "Play Chess", cmd: "play chess" },
  { label: "Disconnect Memory", cmd: "disconnect memory" },
];

export const HalConsole: React.FC<HalConsoleProps> = ({
  mission,
  lastReply,
  busy,
  audioEnabled,
  onToggleAudio,
  onSendCommand,
  onChangeMemoryBanks,
}) => {
  const [input, setInput] = useState("");
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = logContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [mission.logs.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || busy) return;
    setInput("");
    await onSendCommand(trimmed);
  };

  const isAlert =
    mission.halMood === "ANOMALOUS" || mission.halMood === "OVERRIDE";
  const isDegraded = mission.memoryBanksActive <= 8;

  const moodBadgeClass =
    mission.halMood === "NOMINAL"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
      : mission.halMood === "CAUTIOUS"
      ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
      : "border-red-500/50 bg-red-500/15 text-red-300";

  return (
    <section
      aria-label="HAL 9000 Heuristic Console"
      className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0a0e17]/95 shadow-2xl shadow-black/60 overflow-hidden"
    >
      {/* Top nameplate inspired by HAL 9000 faceplate */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-[#0d121d] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex shrink-0 items-center overflow-hidden rounded border border-slate-600 text-[11px] font-bold tracking-[0.2em]">
            <span className="bg-sky-600 px-2 py-0.5 text-white">HAL</span>
            <span className="bg-slate-950 px-2 py-0.5 text-slate-100">9000</span>
          </div>
          <span className="truncate text-[11px] font-mono uppercase tracking-widest text-slate-400">
            Heuristic Core
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider ${moodBadgeClass}`}
          >
            {mission.halMood} // {mission.halConfidence.toFixed(2)}%
          </span>
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={audioEnabled ? "Mute cockpit audio" : "Unmute cockpit audio"}
            title={audioEnabled ? "Cockpit audio active" : "Cockpit audio muted"}
            className="rounded border border-slate-700 bg-slate-900/90 p-1.5 text-slate-300 transition hover:border-slate-500 hover:text-white cursor-pointer"
          >
            {audioEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 text-slate-500" />}
          </button>
        </div>
      </div>

      {/* Optical Lens + Vocal Readout */}
      <div className="flex flex-col items-center gap-3.5 border-b border-slate-800/80 bg-gradient-to-b from-[#090c13] to-[#0d121c] px-5 py-4">
        <div className="relative flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-b from-slate-600 via-slate-800 to-slate-950 p-2 shadow-[0_0_45px_rgba(220,38,38,0.28)]">
          <div className="flex h-full w-full items-center justify-center rounded-full border-2 border-slate-900 bg-[#090204] p-2 shadow-inner">
            <div
              data-testid="hal-optical-lens"
              style={{
                opacity: isDegraded ? 0.55 + mission.memoryBanksActive * 0.03 : 1,
              }}
              className={`relative h-full w-full rounded-full ${
                isAlert ? "hal-lens-alert" : "hal-lens-nominal"
              } bg-[radial-gradient(circle_at_50%_50%,#fff7c2_0%,#ff4d38_20%,#b91c1c_54%,#350406_82%,#090102_100%)] shadow-[0_0_32px_rgba(239,68,68,0.65)]`}
            >
              {/* Specular cockpit reflections */}
              <span className="absolute left-5 top-4 h-3 w-7 -rotate-30 rounded-full bg-white/30 blur-[0.5px]" />
              <span className="absolute right-6 bottom-5 h-1.5 w-4 -rotate-30 rounded-full bg-red-300/25" />
            </div>
          </div>
        </div>

        <div className="w-full rounded-lg border border-red-950/60 bg-[#12080c]/90 px-4 py-3 text-center">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-red-400/80 mb-1">
            HAL 9000 // VOCAL SYNTHESIS OUTPUT
          </p>
          <p
            data-testid="hal-vocal-output"
            className="text-sm leading-relaxed text-red-100/95 font-medium"
          >
            &ldquo;{lastReply}&rdquo;
          </p>
        </div>

        {/* Logic Memory Center Holographic Blocks */}
        <div className="w-full rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-300">
              <Cpu className="h-3.5 w-3.5 text-red-400" />
              Logic Memory Center ({mission.memoryBanksActive}/16 Holographic Banks)
            </span>
            {mission.memoryBanksActive < 16 && (
              <button
                type="button"
                onClick={() => void onChangeMemoryBanks(16)}
                className="font-mono text-[10px] uppercase tracking-wider text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                Reinsert All
              </button>
            )}
          </div>
          <div className="grid grid-cols-16 gap-1">
            {Array.from({ length: 16 }, (_, i) => {
              const bankNumber = i + 1;
              const active = bankNumber <= mission.memoryBanksActive;
              return (
                <button
                  key={bankNumber}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void onChangeMemoryBanks(Math.max(4, bankNumber))
                  }
                  title={`Set active memory banks to ${Math.max(4, bankNumber)}/16`}
                  aria-label={`Memory bank ${bankNumber}`}
                  className={`h-5 rounded-[2px] border transition cursor-pointer ${
                    active
                      ? bankNumber <= 6
                        ? "border-amber-400/60 bg-amber-400/80 shadow-[0_0_6px_rgba(251,191,36,0.4)]"
                        : "border-red-400/70 bg-red-500/80 shadow-[0_0_8px_rgba(239,68,68,0.45)]"
                      : "border-slate-800 bg-slate-900/50 hover:border-slate-600"
                  }`}
                />
              );
            })}
          </div>
          <p className="mt-1.5 font-mono text-[10px] text-slate-500">
            Click logic carriers to simulate manual disconnection inside HAL&apos;s brain room (minimum 4 autonomic banks).
          </p>
        </div>
      </div>

      {/* Quick Directive Matrix */}
      <div className="border-b border-slate-800/80 bg-[#0b1019] px-4 py-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">
            Quick Directives
          </span>
          {mission.ae35Status !== "NOMINAL" && (
            <span className="flex items-center gap-1 font-mono text-[10px] text-amber-400">
              <ShieldAlert className="h-3 w-3" />
              AE-35 {mission.ae35Status}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_DIRECTIVES.map((preset) => (
            <button
              key={preset.cmd}
              type="button"
              disabled={busy}
              onClick={() => void onSendCommand(preset.cmd)}
              className="rounded border border-slate-700/90 bg-slate-900/90 px-2.5 py-1 font-mono text-[11px] text-slate-200 transition hover:border-red-500/60 hover:bg-red-950/30 hover:text-white disabled:opacity-50 cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mission Event Log */}
      <div
        ref={logContainerRef}
        data-testid="mission-event-log"
        className="h-56 overflow-y-auto bg-[#06090f] px-4 py-3 font-mono text-xs space-y-2"
      >
        {mission.logs.map((entry) => {
          const badgeColor =
            entry.severity === "ALERT"
              ? "text-red-400"
              : entry.severity === "WARN"
              ? "text-amber-400"
              : entry.source === "HAL 9000"
              ? "text-rose-300"
              : entry.source === "CREW"
              ? "text-sky-300"
              : "text-emerald-400";
          return (
            <div
              key={entry.id}
              className="border-l-2 border-slate-800 pl-2.5 py-0.5 leading-relaxed"
            >
              <div className="flex items-center gap-2 text-[10px] text-slate-500">
                <span>{entry.met}</span>
                <span className={`font-semibold ${badgeColor}`}>
                  [{entry.source}]
                </span>
              </div>
              <div className="text-slate-200">{entry.message}</div>
            </div>
          );
        })}
      </div>

      {/* Command Prompt */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-slate-800 bg-[#0c111b] px-3.5 py-3"
      >
        <Terminal className="h-4 w-4 shrink-0 text-red-400" />
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Transmit directive to HAL 9000 (e.g. 'open pod bay doors')..."
          aria-label="HAL 9000 command input"
          maxLength={200}
          className="w-full bg-transparent font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded bg-red-600 px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-red-500 disabled:bg-slate-800 disabled:text-slate-500 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </form>
    </section>
  );
};
