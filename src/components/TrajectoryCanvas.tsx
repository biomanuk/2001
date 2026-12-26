import React, { useEffect, useRef } from "react";
import { Compass, Radio } from "lucide-react";
import type { MissionState } from "../types/mission";

interface TrajectoryCanvasProps {
  mission: MissionState;
  busy: boolean;
  onScrubDay: (day: number) => Promise<void>;
  onToggleMonolithLock: (locked: boolean) => Promise<void>;
}

const MILESTONE_JUMPS = [
  { label: "Day 18 // Cislunar", day: 18 },
  { label: "Day 143 // Belt Transit", day: 143 },
  { label: "Day 210 // Jovian Magnetosphere", day: 210 },
  { label: "Day 254 // TMA-2 Rendezvous", day: 254 },
];

export const TrajectoryCanvas: React.FC<TrajectoryCanvasProps> = ({
  mission,
  busy,
  onScrubDay,
  onToggleMonolithLock,
}) => {
  const orbitCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spectrumCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let frameId = 0;
    let tick = 0;

    const render = () => {
      tick += 1;
      const orbitCanvas = orbitCanvasRef.current;
      if (orbitCanvas) {
        let ctx: CanvasRenderingContext2D | null = null;
        try {
          ctx = orbitCanvas.getContext("2d");
        } catch {
          ctx = null;
        }
        if (ctx) {
          const w = orbitCanvas.width;
          const h = orbitCanvas.height;
          ctx.clearRect(0, 0, w, h);

          // Deep cockpit grid
          ctx.fillStyle = "#060911";
          ctx.fillRect(0, 0, w, h);

          ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
          ctx.lineWidth = 1;
          for (let x = 28; x < w; x += 36) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
          }
          for (let y = 24; y < h; y += 36) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }

          // Sun reference at bottom-left focal point
          const sunX = 76;
          const sunY = h - 38;

          // Heliocentric orbital arcs
          ctx.setLineDash([4, 5]);
          ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
          [95, 225, 380].forEach((radius) => {
            ctx!.beginPath();
            ctx!.arc(sunX, sunY, radius, -Math.PI * 0.52, 0.12);
            ctx!.stroke();
          });
          ctx.setLineDash([]);

          // Transfer trajectory Bezier curve from Earth to Jupiter
          const startX = 112;
          const startY = h - 54;
          const ctrlX = w * 0.44;
          const ctrlY = 26;
          const endX = w - 84;
          const endY = 58;

          // Full planned arc
          ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
          ctx.stroke();
          ctx.setLineDash([]);

          // Completed transfer segment up to t = trajectoryProgress
          const t = Math.max(0.01, Math.min(1, mission.trajectoryProgress));
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          const steps = 40;
          let shipX = startX;
          let shipY = startY;
          for (let i = 1; i <= steps; i += 1) {
            const u = (i / steps) * t;
            const px =
              (1 - u) * (1 - u) * startX +
              2 * (1 - u) * u * ctrlX +
              u * u * endX;
            const py =
              (1 - u) * (1 - u) * startY +
              2 * (1 - u) * u * ctrlY +
              u * u * endY;
            ctx.lineTo(px, py);
            if (i === steps) {
              shipX = px;
              shipY = py;
            }
          }
          ctx.stroke();

          // Sol marker
          ctx.fillStyle = "#fbbf24";
          ctx.beginPath();
          ctx.arc(sunX, sunY, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = "10px ui-monospace, monospace";
          ctx.fillStyle = "rgba(251, 191, 36, 0.85)";
          ctx.fillText("SOL", sunX - 10, sunY + 18);

          // Earth / TMA-1 origin
          ctx.fillStyle = "#38bdf8";
          ctx.beginPath();
          ctx.arc(startX, startY, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#cbd5e1";
          ctx.fillText("EARTH // TMA-1", startX + 10, startY + 4);

          // Jupiter + Galilean Moons + TMA-2 Monolith
          ctx.strokeStyle = "rgba(245, 158, 11, 0.45)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(endX, endY, 24, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = "#f59e0b";
          ctx.beginPath();
          ctx.arc(endX, endY, 10, 0, Math.PI * 2);
          ctx.fill();

          const moonAngle = tick * 0.025;
          const ioX = endX + Math.cos(moonAngle) * 24;
          const ioY = endY + Math.sin(moonAngle) * 24;
          ctx.fillStyle = "#fde68a";
          ctx.beginPath();
          ctx.arc(ioX, ioY, 2.5, 0, Math.PI * 2);
          ctx.fill();

          // Monolith 1:4:9 slab silhouette near Jupiter
          const monoX = endX - 38;
          const monoY = endY - 12;
          if (mission.monolithSignalLocked) {
            const pulseR = 10 + (tick % 28) * 0.8;
            ctx.strokeStyle = `rgba(244, 63, 94, ${Math.max(
              0,
              0.7 - (tick % 28) / 40
            )})`;
            ctx.beginPath();
            ctx.arc(monoX + 3, monoY + 9, pulseR, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = mission.monolithSignalLocked ? "#f43f5e" : "#64748b";
          ctx.fillRect(monoX, monoY, 6, 18);
          ctx.fillStyle = "#f8fafc";
          ctx.fillText("JUPITER // TMA-2", endX - 50, endY + 38);

          // Discovery One reticle
          const pulse = 10 + Math.sin(tick * 0.1) * 2.5;
          ctx.strokeStyle = "#f43f5e";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(shipX, shipY, pulse, 0, Math.PI * 2);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(shipX - 15, shipY);
          ctx.lineTo(shipX + 15, shipY);
          ctx.moveTo(shipX, shipY - 15);
          ctx.lineTo(shipX, shipY + 15);
          ctx.stroke();

          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(shipX, shipY, 3.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#fda4af";
          ctx.fillText(
            `XD-1 DISCOVERY (${Math.round(mission.trajectoryProgress * 100)}%)`,
            Math.min(w - 175, Math.max(12, shipX + 14)),
            Math.max(18, shipY - 10)
          );
        }
      }

      const specCanvas = spectrumCanvasRef.current;
      if (specCanvas) {
        let sctx: CanvasRenderingContext2D | null = null;
        try {
          sctx = specCanvas.getContext("2d");
        } catch {
          sctx = null;
        }
        if (sctx) {
          const sw = specCanvas.width;
          const sh = specCanvas.height;
          sctx.fillStyle = "#05080f";
          sctx.fillRect(0, 0, sw, sh);

          sctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
          sctx.beginPath();
          sctx.moveTo(0, sh / 2);
          sctx.lineTo(sw, sh / 2);
          sctx.stroke();

          sctx.lineWidth = 1.8;
          sctx.strokeStyle = mission.monolithSignalLocked
            ? "#f43f5e"
            : "#38bdf8";
          sctx.beginPath();

          for (let x = 0; x < sw; x += 2) {
            const norm = x / sw;
            let yOffset = 0;
            if (mission.monolithSignalLocked) {
              // 1 : 4 : 9 harmonic standing wave
              yOffset =
                Math.sin(norm * Math.PI * 2 * 1 + tick * 0.09) * 8 +
                Math.sin(norm * Math.PI * 2 * 4 - tick * 0.14) * 11 +
                Math.sin(norm * Math.PI * 2 * 9 + tick * 0.22) * 7;
            } else {
              // Broadband S-band carrier + mild cosmic noise
              yOffset =
                Math.sin(norm * Math.PI * 10 + tick * 0.07) * 5 +
                Math.cos(norm * Math.PI * 23 - tick * 0.11) * 3;
            }
            const py = sh / 2 + yOffset;
            if (x === 0) sctx.moveTo(x, py);
            else sctx.lineTo(x, py);
          }
          sctx.stroke();
        }
      }

      frameId = window.requestAnimationFrame(render);
    };

    frameId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [mission.trajectoryProgress, mission.monolithSignalLocked]);

  return (
    <section
      aria-label="Jupiter Orbital Trajectory and TMA Signal Analyzer"
      className="rounded-xl border border-slate-800/90 bg-[#0a0e17]/95 p-4 shadow-xl shadow-black/50 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-sky-400" />
          <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-slate-200">
            NAV // Heliocentric Jupiter Transfer Plot
          </h2>
        </div>
        <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[11px] text-sky-300">
          {mission.currentMilestone}
        </span>
      </div>

      {/* Orbital Canvas */}
      <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#060911]">
        <canvas
          ref={orbitCanvasRef}
          width={640}
          height={200}
          className="h-44 w-full block"
        />
      </div>

      {/* Key Orbital Metrics */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800/90 bg-slate-950/70 px-3 py-2">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Mission Day
          </div>
          <div className="font-mono text-base font-semibold tabular-nums text-white">
            {mission.missionDay}{" "}
            <span className="text-xs text-slate-500">
              / {mission.totalMissionDays}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-slate-950/70 px-3 py-2">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Earth Range
          </div>
          <div className="font-mono text-base font-semibold tabular-nums text-sky-300">
            {(mission.distanceFromEarthKm / 1_000_000).toFixed(1)}M km
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-slate-950/70 px-3 py-2">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Jupiter Range
          </div>
          <div className="font-mono text-base font-semibold tabular-nums text-amber-300">
            {(mission.distanceToJupiterKm / 1_000_000).toFixed(1)}M km
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-slate-950/70 px-3 py-2">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Velocity
          </div>
          <div className="font-mono text-base font-semibold tabular-nums text-emerald-300">
            {mission.heliocentricVelocityKms} km/s
          </div>
        </div>
      </div>

      {/* Interactive Timeline Scrubber */}
      <div className="rounded-lg border border-slate-800/80 bg-slate-950/50 p-3 space-y-2.5">
        <div className="flex items-center justify-between font-mono text-[11px]">
          <label htmlFor="trajectory-day-slider" className="text-slate-300 uppercase tracking-wider">
            Scrub Transfer Timeline (MET Day)
          </label>
          <span className="text-sky-400 tabular-nums">
            {(mission.trajectoryProgress * 100).toFixed(1)}% Arc Complete
          </span>
        </div>
        <input
          id="trajectory-day-slider"
          type="range"
          min={1}
          max={mission.totalMissionDays}
          value={mission.missionDay}
          disabled={busy}
          onChange={(e) => void onScrubDay(Number(e.target.value))}
          className="w-full accent-sky-400 cursor-pointer"
        />
        <div className="flex flex-wrap gap-1.5">
          {MILESTONE_JUMPS.map((m) => (
            <button
              key={m.day}
              type="button"
              disabled={busy}
              onClick={() => void onScrubDay(m.day)}
              className={`rounded border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition cursor-pointer ${
                Math.abs(mission.missionDay - m.day) <= 6
                  ? "border-sky-400/60 bg-sky-500/15 text-sky-200"
                  : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-600 hover:text-slate-200"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* TMA-2 Monolith Harmonic Spectrometer */}
      <div className="rounded-lg border border-slate-800 bg-[#070b13] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio
              className={`h-4 w-4 ${
                mission.monolithSignalLocked
                  ? "text-rose-400"
                  : "text-slate-400"
              }`}
            />
            <span className="font-mono text-xs uppercase tracking-wider text-slate-200">
              SIG // TMA-2 Monolith Harmonic Spectrometer
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-slate-400">
              {mission.monolithHarmonicMhz} MHz ({mission.monolithRatio})
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void onToggleMonolithLock(!mission.monolithSignalLocked)
              }
              className={`rounded border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition cursor-pointer ${
                mission.monolithSignalLocked
                  ? "border-rose-500/60 bg-rose-500/20 text-rose-200"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-500/50"
              }`}
            >
              {mission.monolithSignalLocked
                ? "1:4:9 Harmonic Locked"
                : "Lock TMA-2 Carrier"}
            </button>
          </div>
        </div>
        <canvas
          ref={spectrumCanvasRef}
          width={640}
          height={68}
          className="h-16 w-full rounded border border-slate-800/80 block"
        />
      </div>
    </section>
  );
};
