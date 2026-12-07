// Synthesised sounds, WebAudio only, no audio files: a boot thump, a referee's whistle, a
// crowd swell for goals and a soft click for menus. The context is created on the first user
// gesture (browsers block audio before one); screenshot mode never creates one at all.

export function createAudio() {
  let context = null;
  let master = null;
  let crowdGain = null;
  let crowdNodes = null;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    } catch {
      return false;
    }
    return true;
  }

  /** Call from a user gesture so the browser lets audio start. */
  function unlock() {
    if (ensure() && context.state === 'suspended') void context.resume();
  }

  function tone(frequency, duration, type, volume, slideTo) {
    if (!ensure() || !context || !master) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  function noise(duration, volume, filterFrequency) {
    if (!ensure() || !context || !master) return;
    const length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFrequency;
    filter.Q.value = 0.7;
    const gain = context.createGain();
    const now = context.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
    source.stop(now + duration);
  }

  return {
    unlock,
    /** Short boot thump for a kick or a pass. */
    kick(power = 1) {
      tone(150, 0.09, 'sine', 0.5 * power, 55);
      noise(0.06, 0.25 * power, 900);
    },
    /** A soft click for menus. */
    click() {
      tone(660, 0.06, 'triangle', 0.25, 520);
    },
    /** Referee's whistle: two blasts, the second longer. */
    whistle(long = false) {
      tone(2350, 0.16, 'square', 0.12);
      setTimeout(() => tone(2350, long ? 0.7 : 0.3, 'square', 0.12), 190);
      if (long) setTimeout(() => tone(2350, 0.5, 'square', 0.12), 950);
    },
    /** Crowd roar that swells and fades over a few seconds. */
    cheer() {
      if (!ensure() || !context || !master) return;
      const length = Math.floor(context.sampleRate * 3.2);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 700;
      filter.Q.value = 0.4;
      const gain = context.createGain();
      const now = context.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.55, now + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 3.2);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(now);
      source.stop(now + 3.2);
    },
    /** Low crowd bed under play; call once, it loops quietly until stopped. */
    startCrowdBed() {
      if (!ensure() || !context || !master || crowdNodes) return;
      const length = context.sampleRate * 2;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 500;
      filter.Q.value = 0.3;
      crowdGain = context.createGain();
      crowdGain.gain.value = 0.035;
      source.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(master);
      source.start();
      crowdNodes = { source };
    },
    stopCrowdBed() {
      if (!crowdNodes) return;
      try {
        crowdNodes.source.stop();
      } catch {
        /* already stopped */
      }
      crowdNodes = null;
    },
  };
}
