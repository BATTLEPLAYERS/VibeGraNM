import { VIBE_MUSIC_TRACKS } from '../types/vibegranm';

type PlayerListener = (activeKey: string | null) => void;

class VibeMusicPlayer {
  private activeKey: string | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private intervalId: number | null = null;
  private stepIndex = 0;
  private listeners = new Set<PlayerListener>();

  subscribe(listener: PlayerListener): () => void {
    this.listeners.add(listener);
    listener(this.activeKey);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    this.listeners.forEach((fn) => fn(this.activeKey));
  }

  getActiveKey(): string | null {
    return this.activeKey;
  }

  stop() {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
      this.audioEl = null;
    }
    this.activeKey = null;
    this.emit();
  }

  async toggle(
    playKey: string,
    opts: { trackId?: string; musicUrl?: string }
  ): Promise<void> {
    if (this.activeKey === playKey) {
      this.stop();
      return;
    }

    this.stop();
    this.activeKey = playKey;
    this.emit();

    if (opts.musicUrl) {
      const audio = new Audio(opts.musicUrl);
      audio.loop = true;
      audio.volume = 0.7;
      this.audioEl = audio;
      try {
        await audio.play();
      } catch {
        this.stop();
      }
      return;
    }

    const track =
      VIBE_MUSIC_TRACKS.find((t) => t.id === opts.trackId) || VIBE_MUSIC_TRACKS[0];
    this.startSynthLoop(track.notes, track.bpm, track.waveform);
  }

  private startSynthLoop(
    notes: number[],
    bpm: number,
    waveform: 'sine' | 'triangle'
  ) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    this.stepIndex = 0;
    const stepMs = Math.round((60 / bpm) * 500);

    const playNote = () => {
      if (!this.ctx || !this.activeKey) return;
      const now = this.ctx.currentTime;
      const freq = notes[this.stepIndex % notes.length];
      const padFreq = notes[(this.stepIndex + 2) % notes.length] / 2;
      this.stepIndex += 1;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.connect(this.ctx.destination);

      // Lead gentle note
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = waveform;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + stepMs / 1000 + 0.15);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now);
      osc.stop(now + stepMs / 1000 + 0.2);

      // Warm sub-pad every 2 steps
      if (this.stepIndex % 2 === 1) {
        const padOsc = this.ctx.createOscillator();
        const padGain = this.ctx.createGain();
        padOsc.type = 'sine';
        padOsc.frequency.setValueAtTime(padFreq, now);
        padGain.gain.setValueAtTime(0.0001, now);
        padGain.gain.exponentialRampToValueAtTime(0.055, now + 0.08);
        padGain.gain.exponentialRampToValueAtTime(0.0001, now + (stepMs * 2) / 1000);
        padOsc.connect(padGain);
        padGain.connect(filter);
        padOsc.start(now);
        padOsc.stop(now + (stepMs * 2) / 1000 + 0.05);
      }
    };

    playNote();
    this.intervalId = window.setInterval(playNote, stepMs);
  }
}

export const vibeMusicPlayer = new VibeMusicPlayer();
