/** A short, asset-free chime for the receptionist's new-booking alert. */

const NOTES = [
  { frequency: 880, start: 0, gain: 0.14, length: 0.45 },
  { frequency: 1174.66, start: 0.16, gain: 0.11, length: 0.5 },
] as const;

let context: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Ctor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      context = new Ctor();
    } catch {
      return null;
    }
  }
  return context;
}

/** Call from the first pointer or key press so the browser allows sound later. */
export function unlockAudio(): void {
  const ctx = audioContext();
  if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => {});
}

function playNotes(ctx: AudioContext): void {
  const now = ctx.currentTime;
  for (const note of NOTES) {
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    const start = now + note.start;

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(note.frequency, start);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(note.gain, start + 0.02);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + note.length);

    oscillator.connect(envelope);
    envelope.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + note.length + 0.02);
  }
}

/**
 * Returns whether the chime actually played. A browser that has not allowed
 * audio yet stays suspended, and the caller offers "Enable sound" instead.
 */
export async function playChime(): Promise<boolean> {
  const ctx = audioContext();
  if (!ctx) return false;
  if (ctx.state !== "running") {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  if (ctx.state !== "running") return false;
  playNotes(ctx);
  return true;
}
