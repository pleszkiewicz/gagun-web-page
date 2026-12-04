(function () {
  "use strict";
  const notes = {
    fire: [260, 120, 0.13], hit: [390, 270, 0.08], destroy: [720, 180, 0.25],
    elimination: [170, 65, 0.4], turn: [440, 554, 0.12], countdown: [660, 660, 0.09],
    start: [523, 1047, 0.26], "round-over": [523, 784, 0.35], "match-over": [659, 1318, 0.5],
  };

  function createAudio(muted = false) {
    let context;
    let master;
    let disposed = false;
    const sources = new Set();

    function unlock() {
      if (disposed || muted) return;
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      if (!context) {
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = 0.16;
        master.connect(context.destination);
      }
      if (context.state === "suspended") context.resume().catch(() => {});
    }

    function play(name) {
      if (disposed || muted || !context || context.state !== "running" || !notes[name]) return;
      const [from, to, duration] = notes[name];
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = name === "elimination" ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(from, context.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(to, context.currentTime + duration);
      gain.gain.setValueAtTime(0.001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.35, context.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(master);
      sources.add(oscillator);
      oscillator.onended = () => { sources.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
      oscillator.start();
      oscillator.stop(context.currentTime + duration + 0.02);
    }

    return {
      unlock, play,
      setMuted(value) {
        muted = value;
        if (master) master.gain.setTargetAtTime(muted ? 0 : 0.16, context.currentTime, 0.02);
      },
      dispose() {
        disposed = true;
        for (const source of sources) source.stop();
        sources.clear();
        if (context) context.close().catch(() => {});
      },
    };
  }

  window.gagunOrbital.createAudio = createAudio;
}());
