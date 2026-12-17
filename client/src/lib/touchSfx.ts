let touchSoundEnabled = true;
let clickSoundUrl = "";
let uploadedAudio: HTMLAudioElement | null = null;
let audioContext: AudioContext | null = null;

export function setTouchSoundEnabled(enabled: boolean) {
  touchSoundEnabled = enabled;
}

export function setTouchSoundUrl(url: string) {
  if (url === clickSoundUrl) return;
  clickSoundUrl = url;
  uploadedAudio = null;
  if (typeof window !== "undefined" && url) {
    uploadedAudio = new window.Audio(url);
    uploadedAudio.preload = "auto";
    uploadedAudio.volume = 0.16;
  }
}

export function playTouchSfx() {
  if (typeof window === "undefined" || !touchSoundEnabled) return;

  if (uploadedAudio) {
    try {
      const instance = uploadedAudio.cloneNode(true) as HTMLAudioElement;
      instance.volume = 0.16;
      void instance.play().catch(() => undefined);
      return;
    } catch {
      // Fall back to the built-in sound if a configured media asset cannot play.
    }
  }

  try {
    audioContext ??= new window.AudioContext();
    if (audioContext.state === "suspended") void audioContext.resume();

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(1180, now);
    oscillator.frequency.exponentialRampToValueAtTime(720, now + 0.045);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.06);
  } catch {
    // Audio is optional; browsers may block it until a user gesture is available.
  }
}
