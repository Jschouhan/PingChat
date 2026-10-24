// Browser-notification and sound helpers for incoming chat activity.

let audioCtx: AudioContext | null = null;

/** Short "pop" synthesized with WebAudio — no audio asset needed. */
export function playMessageSound() {
  try {
    audioCtx ??= new (
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    )();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(587, now + 0.1);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch {
    // Audio not available (autoplay policy, etc.) — stay silent.
  }
}

/**
 * Looping phone-style ring. Returns a stop function; call it when the call is
 * answered, declined or ends. Silent when audio is blocked by the browser.
 */
export function startRingtone(kind: "incoming" | "outgoing" = "incoming") {
  let stopped = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  try {
    audioCtx ??= new (
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    )();
    const ctx = audioCtx;
    if (ctx.state === "suspended") void ctx.resume();

    const burst = () => {
      if (stopped) return;
      const now = ctx.currentTime;
      const pattern =
        kind === "incoming"
          ? [
              [0, 0.4],
              [0.5, 0.4],
            ]
          : [[0, 0.9]];
      for (const [offset, length] of pattern) {
        const at = now + (offset as number);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(kind === "incoming" ? 480 : 440, at);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(kind === "incoming" ? 0.14 : 0.07, at + 0.05);
        gain.gain.setValueAtTime(kind === "incoming" ? 0.14 : 0.07, at + (length as number) - 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + (length as number));
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(at);
        osc.stop(at + (length as number) + 0.02);
      }
    };

    burst();
    timer = setInterval(burst, kind === "incoming" ? 2400 : 3000);
  } catch {
    // Audio unavailable — the visual ring UI still shows.
  }
  return () => {
    stopped = true;
    if (timer) clearInterval(timer);
  };
}

/** Ask for browser-notification permission once; resolves true when granted. */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (typeof Notification === "undefined") return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  try {
    return (await Notification.requestPermission()) === "granted";
  } catch {
    return false;
  }
}

/** Show an OS-level notification, but only when the tab is not visible. */
export function showBrowserNotification(title: string, body: string, onClick?: () => void) {
  if (typeof Notification === "undefined") return;
  if (Notification.permission !== "granted") return;
  if (!document.hidden) return;
  try {
    const n = new Notification(title, {
      body,
      icon: "/ping-chat-icon.svg",
      tag: "ping-message",
    });
    if (onClick) {
      n.onclick = () => {
        window.focus();
        onClick();
        n.close();
      };
    }
  } catch {
    // Some platforms require a service worker for Notification — ignore.
  }
}
