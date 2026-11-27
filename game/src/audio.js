// Sound, synthesised live with WebAudio — no audio files, so the game loads
// nothing over the network. The engine is two oscillators whose pitch follows
// the throttle, the wind is filtered noise that grows with speed, and the
// events are short blips. Everything is created on the first user gesture
// (browsers block audio before one) and every call is guarded, so a headless
// screenshot run simply stays silent.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineSub = null;
  let engineGain = null;
  let windSource = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;
  let ready = false;

  function ensure() {
    if (ready) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineSub = ctx.createOscillator();
      engineSub.type = 'sine';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineOsc.connect(engineFilter);
      engineSub.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineSub.start();

      const noiseLength = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
      windSource = ctx.createBufferSource();
      windSource.buffer = buffer;
      windSource.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 700;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ctx.destination);
      windSource.start();
      ready = true;
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, at, dur, type, vol) {
    if (!ready || muted) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime + at);
      gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + dur + 0.05);
    } catch {
      // A blip that cannot play is not worth crashing the game over.
    }
  }

  return {
    /** Call from any user gesture; safe to call any number of times. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
      if (ready && engineGain) engineGain.gain.value = 0;
      if (ready && windGain) windGain.gain.value = 0;
    },
    isMuted() {
      return muted;
    },
    /** Continuous engine and wind, following the plane. */
    update(plane, flying) {
      if (!ready || muted) return;
      try {
        const rpm = 42 + plane.throttle * 66 + plane.speed * 0.35;
        engineOsc.frequency.value = rpm;
        engineSub.frequency.value = rpm / 2;
        engineGain.gain.value = flying ? 0.02 + plane.throttle * 0.05 : 0.012;
        windFilter.frequency.value = 500 + plane.speed * 9;
        windGain.gain.value = flying ? Math.min(0.09, plane.speed * 0.0011) : 0;
      } catch {
        // Keep flying even if the audio graph complains.
      }
    },
    ring() {
      blip(880, 0, 0.28, 'sine', 0.16);
      blip(1318, 0.09, 0.34, 'sine', 0.14);
    },
    land() {
      blip(523, 0, 0.18, 'sine', 0.14);
      blip(784, 0.14, 0.3, 'sine', 0.14);
    },
    mission() {
      blip(523, 0, 0.2, 'sine', 0.15);
      blip(659, 0.12, 0.2, 'sine', 0.15);
      blip(784, 0.24, 0.2, 'sine', 0.15);
      blip(1046, 0.36, 0.5, 'sine', 0.16);
    },
    crash() {
      if (!ready || muted) return;
      try {
        const noiseLength = ctx.sampleRate * 0.5;
        const buffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < noiseLength; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / noiseLength);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        const gain = ctx.createGain();
        gain.gain.value = 0.5;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        source.start();
        blip(70, 0, 0.5, 'sine', 0.4);
      } catch {
        // Silence is better than a crash in the crash sound.
      }
    },
  };
}
