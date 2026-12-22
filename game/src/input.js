// Aurora Drift — keyboard, mouse and touch input. Held keys land in
// AD.input.state; one-shot actions (item, pause, restart, mute) are queued
// as flags the race loop consumes once.
window.AD = window.AD || {};

AD.input = (function () {
  var state = { up: false, down: false, left: false, right: false, drift: false };
  var queued = { item: false, pause: false, restart: false, mute: false, start: false };
  var KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    Space: 'drift', ShiftLeft: 'drift', ShiftRight: 'drift'
  };

  function onKey(down) {
    return function (e) {
      if (KEYMAP[e.code]) { state[KEYMAP[e.code]] = down; e.preventDefault(); }
      if (!down || e.repeat) return;
      if (e.code === 'KeyE' || e.code === 'Enter') queued.item = true;
      if (e.code === 'KeyP' || e.code === 'Escape') queued.pause = true;
      if (e.code === 'KeyR') queued.restart = true;
      if (e.code === 'KeyM') queued.mute = true;
      if (e.code === 'Space' || e.code === 'Enter') queued.start = true;
    };
  }

  function bindTouch() {
    var btns = document.querySelectorAll('.tbtn');
    btns.forEach(function (btn) {
      var key = btn.getAttribute('data-key');
      function press(e) {
        e.preventDefault();
        btn.classList.add('on');
        if (key === 'item') queued.item = true;
        else state[key] = true;
      }
      function release(e) {
        e.preventDefault();
        btn.classList.remove('on');
        if (key !== 'item') state[key] = false;
      }
      btn.addEventListener('touchstart', press, { passive: false });
      btn.addEventListener('touchend', release, { passive: false });
      btn.addEventListener('touchcancel', release, { passive: false });
      btn.addEventListener('mousedown', press);
      btn.addEventListener('mouseup', release);
      btn.addEventListener('mouseleave', release);
    });
  }

  function init() {
    window.addEventListener('keydown', onKey(true));
    window.addEventListener('keyup', onKey(false));
    window.addEventListener('blur', function () {
      state.up = state.down = state.left = state.right = state.drift = false;
    });
    // Clicking the track view also fires the held item, for mouse players.
    document.getElementById('gl').addEventListener('mousedown', function () {
      queued.item = true;
    });
    bindTouch();
  }

  function take(name) {
    var v = queued[name];
    queued[name] = false;
    return v;
  }

  return { state: state, init: init, take: take };
})();
