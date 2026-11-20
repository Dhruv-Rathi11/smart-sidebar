// Offscreen audio handler for Pomodoro and notification sounds
const audioEl = document.getElementById('a') as HTMLAudioElement | null;

chrome.runtime.onMessage.addListener((message) => {
  if (!message || typeof message !== 'object') return;

  if (message.type === 'PLAY_SOUND' || message.type === 'PLAY_CHIME') {
    playDing();
  }
});

function playDing() {
  if (audioEl) {
    audioEl.currentTime = 0;
    audioEl.play().catch((err) => {
      console.warn('[SlimBar Offscreen] audio.play() failed, falling back to Web Audio:', err);
      synthesizeFallbackChime();
    });
  } else {
    synthesizeFallbackChime();
  }
}

function synthesizeFallbackChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Harmonic bell chime: 587.33Hz (D5) -> 880Hz (A5)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.1);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 1.2);
  } catch (err) {
    console.error('[SlimBar Offscreen] Synthesize chime error:', err);
  }
}

export { };
