// Aurora Drift — synthesized sound: engine, drift hiss, item jingles and a
// small looping bass/arp tune. Everything is WebAudio oscillators and noise,
// started on the first user gesture so browsers allow it.
window.AD = window.AD || {};

AD.audio = (function () {
  var ctx = null, master = null, muted = false;
  var engineOsc = null, engineSub = null, engineGain = null, engineFilter = null;
  var driftSrc = null, driftGain = null;
  var musicTimer = null, musicStep = 0, nextNoteAt = 0;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    startEngine();
    startDriftNoise();
    startMusic();
    return true;
  }

  function noiseBuffer() {
    var len = ctx.sampleRate;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function startEngine() {
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    engineSub = ctx.createOscillator(); engineSub.type = 'square';
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 700; engineFilter.Q.value = 2;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(engineFilter); engineSub.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); engineSub.start();
  }

  function startDriftNoise() {
    driftSrc = ctx.createBufferSource();
    driftSrc.buffer = noiseBuffer(); driftSrc.loop = true;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.8;
    driftGain = ctx.createGain(); driftGain.gain.value = 0;
    driftSrc.connect(bp); bp.connect(driftGain); driftGain.connect(master);
    driftSrc.start();
  }

  // Called every frame with the player's speed fraction and drift state.
  function engine(speedFrac, drifting, racing) {
    if (!ctx) return;
    var t = ctx.currentTime;
    var rpm = 55 + Math.abs(speedFrac) * 190;
    engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
    engineSub.frequency.setTargetAtTime(rpm * 0.5 + 2, t, 0.05);
    engineFilter.frequency.setTargetAtTime(500 + Math.abs(speedFrac) * 1600, t, 0.08);
    engineGain.gain.setTargetAtTime(racing ? 0.045 + Math.abs(speedFrac) * 0.05 : 0.0, t, 0.1);
    driftGain.gain.setTargetAtTime(drifting ? 0.06 : 0.0, t, 0.06);
  }

  function tone(freq, dur, type, vol, when, slideTo) {
    if (!ctx) return;
    var t = ctx.currentTime + (when || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.18, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ctx) return;
    var src = ctx.createBufferSource(); src.buffer = noiseBuffer();
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 900;
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(); src.stop(ctx.currentTime + dur + 0.05);
  }

  // A minor-ish night-drive loop: bass pulse + sparse sparkle arp.
  var BASS = [110, 0, 110, 0, 130.8, 0, 110, 0, 98, 0, 98, 0, 146.8, 0, 164.8, 0];
  var ARP = [440, 523.3, 659.3, 880, 659.3, 523.3, 587.3, 739.99,
             440, 523.3, 659.3, 1046.5, 880, 659.3, 587.3, 523.3];
  function startMusic() {
    nextNoteAt = ctx.currentTime + 0.1;
    musicTimer = setInterval(function () {
      if (!ctx || muted) return;
      while (nextNoteAt < ctx.currentTime + 0.25) {
        var when = nextNoteAt - ctx.currentTime;
        var b = BASS[musicStep % 16];
        if (b) tone(b, 0.22, 'triangle', 0.11, when);
        if (musicStep % 2 === 0) tone(ARP[(musicStep / 2) % 16], 0.3, 'sine', 0.045, when);
        musicStep++;
        nextNoteAt += 0.21;
      }
    }, 90);
  }

  return {
    init: ensure,
    engine: engine,
    countBeep: function (final) {
      if (!ensure()) return;
      if (final) { tone(880, 0.55, 'square', 0.16); tone(1320, 0.55, 'sine', 0.12); }
      else tone(440, 0.22, 'square', 0.14);
    },
    pickup: function () {
      if (!ctx) return;
      tone(659.3, 0.12, 'sine', 0.16); tone(880, 0.12, 'sine', 0.16, 0.07);
      tone(1318.5, 0.22, 'sine', 0.16, 0.14);
    },
    useItem: function () { if (ctx) tone(523.3, 0.18, 'triangle', 0.18, 0, 1046.5); },
    boost: function () {
      if (!ctx) return;
      noiseBurst(0.5, 0.16, 2400); tone(220, 0.45, 'sawtooth', 0.07, 0, 660);
    },
    hit: function () {
      if (!ctx) return;
      noiseBurst(0.25, 0.3, 500); tone(90, 0.3, 'sine', 0.3, 0, 45);
    },
    spin: function () { if (ctx) tone(700, 0.6, 'sine', 0.16, 0, 140); },
    shieldUp: function () {
      if (!ctx) return;
      tone(392, 0.3, 'sine', 0.14); tone(587.3, 0.35, 'sine', 0.12, 0.08);
    },
    lap: function () {
      if (!ctx) return;
      tone(783.99, 0.16, 'square', 0.1); tone(1046.5, 0.3, 'square', 0.1, 0.12);
    },
    fanfare: function () {
      if (!ctx) return;
      var notes = [523.3, 659.3, 783.99, 1046.5, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) tone(notes[i], 0.42, 'triangle', 0.2, i * 0.16);
    },
    toggleMute: function () {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    isMuted: function () { return muted; }
  };
})();
