/**
 * Tirumba alert for death notifications (a death reported by a member, or a Tirumba
 * sent by an officer). The Tirumba is the traditional horn blown to announce a death.
 *
 * - If a real recording exists at /sounds/tirumba.mp3 (apps/web/public/sounds), it is played.
 * - Otherwise a horn-like Tirumba call is generated with the Web Audio API: three long,
 *   low brass blasts, the last one held longest.
 *
 * Browsers only allow sound after the user has interacted with the page, so audio is
 * unlocked on the first click or key press; until then the alert waits for the next check.
 */

/** Notification types that sound the Tirumba. */
export const SOUND_EVENT_TYPES = new Set(["EDIR_TIRUMBA_REPORTED", "EDIR_DEATH_REPORTED_BY_MEMBER"]);

/** Optional real recording; drop an MP3 here to use it instead of the generated horn. */
const RECORDING_URL = "/sounds/tirumba.mp3";

const MUTED_KEY = "biquedir-notification-sound-muted";
const PLAYED_KEY = "biquedir-notification-sound-played";
/** Only notifications this recent sound the alert, so old unread ones stay quiet. */
const RECENT_MS = 24 * 3_600_000;

let context: AudioContext | null = null;
/** null = not checked yet; true/false = whether the recording could be played. */
let recordingAvailable: boolean | null = null;

function audioContext() {
  if (typeof window === "undefined") return null;
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  context ??= new Context();
  return context;
}

/** Call once on mount: unlocks audio on the user's first interaction with the page. */
export function unlockNotificationSoundOnInteraction() {
  if (typeof window === "undefined") return () => undefined;
  const unlock = () => { void audioContext()?.resume().catch(() => undefined); };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
  return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
}

export function isNotificationSoundMuted() {
  try { return window.localStorage.getItem(MUTED_KEY) === "1"; } catch { return false; }
}

export function setNotificationSoundMuted(muted: boolean) {
  try { window.localStorage.setItem(MUTED_KEY, muted ? "1" : "0"); } catch { /* storage unavailable */ }
}

/** Plays the real recording if one is installed. Resolves true when it started playing. */
async function playRecording() {
  if (recordingAvailable === false) return false;
  try {
    const audio = new Audio(RECORDING_URL);
    audio.volume = 1;
    await audio.play();
    recordingAvailable = true;
    return true;
  } catch (error) {
    // NotAllowedError = audio still locked (try again later); anything else = no usable file.
    if (!(error instanceof DOMException && error.name === "NotAllowedError")) recordingAvailable = false;
    return false;
  }
}

/** One horn blast: a brassy tone that swells, bends up into pitch, wavers slightly and fades. */
function hornBlast(audio: AudioContext, start: number, duration: number, frequency: number, output: AudioNode) {
  const tone = audio.createGain();
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 1.2;
  // The horn brightens as the player blows harder, then mellows as the breath runs out.
  filter.frequency.setValueAtTime(500, start);
  filter.frequency.linearRampToValueAtTime(1800, start + 0.25);
  filter.frequency.linearRampToValueAtTime(1100, start + duration);

  // A gentle vibrato, as a breath-blown horn never holds perfectly still.
  const vibrato = audio.createOscillator();
  const vibratoDepth = audio.createGain();
  vibrato.frequency.value = 5;
  vibratoDepth.gain.value = frequency * 0.008;
  vibrato.connect(vibratoDepth);

  // Brass body: a sawtooth with a quieter square an octave below.
  for (const [type, ratio, level] of [["sawtooth", 1, 0.55], ["square", 0.5, 0.25]] as const) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    // Each blast starts slightly flat and bends up into the note.
    oscillator.frequency.setValueAtTime(frequency * ratio * 0.9, start);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * ratio, start + 0.18);
    vibratoDepth.connect(oscillator.frequency);
    gain.gain.value = level;
    oscillator.connect(gain).connect(filter);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }
  vibrato.start(start);
  vibrato.stop(start + duration + 0.05);

  tone.gain.setValueAtTime(0.0001, start);
  tone.gain.exponentialRampToValueAtTime(1, start + 0.12);
  tone.gain.setValueAtTime(1, start + duration - 0.3);
  tone.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  filter.connect(tone).connect(output);
}

/** Generated Tirumba call: three low blasts (short, short, long), about four seconds. */
function playGeneratedTirumba() {
  const audio = audioContext();
  if (!audio || audio.state !== "running") return false;
  const master = audio.createGain();
  master.gain.value = 0.42;
  master.connect(audio.destination);
  const start = audio.currentTime + 0.05;
  const base = 196; // G3: low and mournful
  hornBlast(audio, start, 1.0, base, master);
  hornBlast(audio, start + 1.35, 1.0, base, master);
  hornBlast(audio, start + 2.7, 1.6, base * 0.89, master); // the last blast falls slightly, held longest
  return true;
}

/** Sounds the Tirumba: the real recording if installed, otherwise the generated horn. */
export async function playTirumba() {
  if (await playRecording()) return true;
  return playGeneratedTirumba();
}

function playedIds(): string[] {
  try { return JSON.parse(window.localStorage.getItem(PLAYED_KEY) ?? "[]") as string[]; } catch { return []; }
}

/**
 * Sounds the Tirumba once for any new, unread, recent death notification. Played ids
 * are remembered on this browser so the same notification never sounds twice, even
 * across page loads.
 */
export async function soundForNewNotifications(items: { notificationId: string; eventType: string; createdAt: string; readAt: string | null }[]) {
  if (typeof window === "undefined" || isNotificationSoundMuted()) return;
  const played = new Set(playedIds());
  const fresh = items.filter((item) => SOUND_EVENT_TYPES.has(item.eventType)
    && !item.readAt
    && !played.has(item.notificationId)
    && Date.now() - new Date(item.createdAt).getTime() < RECENT_MS);
  if (!fresh.length) return;
  // Only remember them once the sound actually played (audio may still be locked).
  if (!(await playTirumba())) return;
  const next = [...fresh.map((item) => item.notificationId), ...played].slice(0, 100);
  try { window.localStorage.setItem(PLAYED_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
}
