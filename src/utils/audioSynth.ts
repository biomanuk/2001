class CockpitAudioSynth {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playTone(
    freq: number,
    durationSec = 0.09,
    type: OscillatorType = "sine",
    gainLevel = 0.05
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec);
  }

  public playTelemetryBeep() {
    this.playTone(880, 0.06, "sine", 0.04);
  }

  public playAlertChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 392.0, 523.25];
    notes.forEach((freq, idx) => {
      setTimeout(() => {
        this.playTone(freq, 0.14, "triangle", 0.06);
      }, idx * 130);
    });
  }

  public playMonolithChord() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const base = 146.83;
    [base, base * 2, base * 3].forEach((freq) => {
      this.playTone(freq, 0.55, "sine", 0.035);
    });
  }

  public playDaisyMotif() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const melody: Array<[number, number]> = [
      [392.0, 0],
      [329.63, 280],
      [261.63, 560],
      [196.0, 840],
      [220.0, 1140],
      [246.94, 1320],
      [261.63, 1500],
    ];
    melody.forEach(([freq, delayMs]) => {
      setTimeout(() => {
        this.playTone(freq, 0.24, "triangle", 0.05);
      }, delayMs);
    });
  }
}

export const cockpitAudio = new CockpitAudioSynth();
