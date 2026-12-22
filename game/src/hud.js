// Aurora Drift — HUD: position, lap, timers, speed, drift meter, item slot,
// standings list and the canvas minimap. Pure DOM, updated from race state.
window.AD = window.AD || {};

AD.hud = (function () {
  var el = {};
  var toastUntil = 0;
  var mapPath = null, mapBounds = null;

  function $(id) { return document.getElementById(id); }

  function init() {
    ['posBig', 'lapLine', 'timeLine', 'bestLine', 'speed', 'driftBar',
     'driftLabel', 'itemIcon', 'itemName', 'itemHint', 'centre', 'toast',
     'standings', 'minimap', 'titleScreen', 'finishScreen', 'finishTitle',
     'finishTable', 'pausedTag'].forEach(function (id) { el[id] = $(id); });
    buildMinimapPath();
  }

  function fmtTime(sec) {
    if (!isFinite(sec) || sec === null || sec === undefined) return '--:--.--';
    var m = Math.floor(sec / 60);
    var s = sec - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
  }

  function ordinal(n) {
    return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || n + 'th';
  }

  function buildMinimapPath() {
    var samples = AD.track.samples;
    var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    samples.forEach(function (s) {
      minX = Math.min(minX, s.p.x); maxX = Math.max(maxX, s.p.x);
      minZ = Math.min(minZ, s.p.z); maxZ = Math.max(maxZ, s.p.z);
    });
    mapBounds = { minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ };
    mapPath = samples;
  }

  function mapXY(x, z, w, h) {
    var pad = 16;
    var sx = (w - pad * 2) / (mapBounds.maxX - mapBounds.minX);
    var sz = (h - pad * 2) / (mapBounds.maxZ - mapBounds.minZ);
    var s = Math.min(sx, sz);
    var ox = (w - (mapBounds.maxX - mapBounds.minX) * s) / 2;
    var oz = (h - (mapBounds.maxZ - mapBounds.minZ) * s) / 2;
    return [ox + (x - mapBounds.minX) * s, oz + (z - mapBounds.minZ) * s];
  }

  function drawMinimap(racers) {
    var canvas = el.minimap;
    var g = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    g.clearRect(0, 0, w, h);
    // Shortcut causeway first, sandy dashed.
    var sc = AD.track.shortcut.pts;
    g.beginPath();
    sc.forEach(function (p, i) {
      var xy = mapXY(p.x, p.z, w, h);
      if (i === 0) g.moveTo(xy[0], xy[1]); else g.lineTo(xy[0], xy[1]);
    });
    g.strokeStyle = 'rgba(217,180,110,.95)';
    g.lineWidth = 7; g.setLineDash([10, 7]); g.stroke();
    g.setLineDash([]);
    // Main loop: dark casing then bright core.
    [ ['rgba(10,18,44,.95)', 17], ['#e2e8f0', 10] ].forEach(function (pass) {
      g.beginPath();
      mapPath.forEach(function (s, i) {
        var xy = mapXY(s.p.x, s.p.z, w, h);
        if (i === 0) g.moveTo(xy[0], xy[1]); else g.lineTo(xy[0], xy[1]);
      });
      g.closePath();
      g.strokeStyle = pass[0]; g.lineWidth = pass[1];
      g.lineJoin = 'round'; g.stroke();
    });
    // Start tick.
    var st = mapXY(mapPath[0].p.x, mapPath[0].p.z, w, h);
    g.fillStyle = '#f59e0b';
    g.fillRect(st[0] - 7, st[1] - 3, 14, 6);
    // Kart dots, player last and ringed.
    var ordered = racers.slice().sort(function (a, b) {
      return (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0);
    });
    ordered.forEach(function (r) {
      var xy = mapXY(r.pos.x, r.pos.z, w, h);
      g.beginPath();
      g.arc(xy[0], xy[1], r.isPlayer ? 11 : 8, 0, Math.PI * 2);
      g.fillStyle = '#' + r.kart.spec.body.toString(16).padStart(6, '0');
      g.fill();
      g.lineWidth = r.isPlayer ? 5 : 3;
      g.strokeStyle = r.isPlayer ? '#fde047' : 'rgba(255,255,255,.9)';
      g.stroke();
    });
  }

  function update(state) {
    var p = state.player;
    el.posBig.innerHTML = p.place + '<small>/8</small>';
    var lap = Math.min(3, Math.max(1, p.lap));
    el.lapLine.textContent = 'LAP ' + lap + '/3';
    el.timeLine.textContent = fmtTime(state.raceTime);
    el.bestLine.textContent = 'BEST ' + fmtTime(p.bestLap);
    el.speed.innerHTML = Math.round(Math.abs(p.speed) * 3.6) + '<small> km/h</small>';
    var charge = p.driftCharge;   // 0..2, tier at 1 and 2
    el.driftBar.style.width = Math.min(100, charge / 2 * 100) + '%';
    el.driftBar.style.background = charge >= 2 ? '#f97316'
      : charge >= 1 ? '#38bdf8' : '#64748b';
    el.driftLabel.textContent = charge >= 2 ? 'MAX BOOST READY!'
      : charge >= 1 ? 'BOOST READY — RELEASE!' : 'DRIFT BOOST';
    el.driftLabel.style.color = charge >= 2 ? '#fdba74' : '#a5f3fc';
    if (p.item) {
      var t = AD.items.TYPES[p.item];
      el.itemIcon.textContent = t.icon;
      el.itemName.textContent = t.label;
      el.itemHint.textContent = 'press E / tap ★';
    } else if (p.shieldTime > 0) {
      el.itemIcon.textContent = '🫧';
      el.itemName.textContent = 'SHIELDED';
      el.itemHint.textContent = Math.ceil(p.shieldTime) + 's left';
    } else if (p.starTime > 0) {
      el.itemIcon.textContent = '⭐';
      el.itemName.textContent = 'COMET!';
      el.itemHint.textContent = Math.ceil(p.starTime) + 's left';
    } else {
      el.itemIcon.textContent = '·';
      el.itemName.textContent = 'NO ITEM';
      el.itemHint.textContent = 'grab a ? box';
    }
    var rows = state.standings.map(function (r, i) {
      var css = '#' + r.kart.spec.body.toString(16).padStart(6, '0');
      return '<div class="' + (r.isPlayer ? 'me' : '') + '">' +
        (i + 1) + '. <span class="dot" style="background:' + css + '"></span>' +
        r.kart.spec.name + (r.finished ? ' 🏁' : '') + '</div>';
    });
    el.standings.innerHTML = rows.join('');
    drawMinimap(state.racers);
    if (performance.now() > toastUntil) el.toast.textContent = '';
  }

  function centre(text) { el.centre.textContent = text; }

  function toast(text, ms) {
    el.toast.textContent = text;
    toastUntil = performance.now() + (ms || 2200);
  }

  function showTitle(show) {
    el.titleScreen.classList.toggle('hidden', !show);
  }

  function showFinish(rows, playerPlace) {
    el.finishTitle.textContent =
      playerPlace === 1 ? '🏆 YOU WIN!' : 'FINISH — ' + ordinal(playerPlace);
    el.finishTable.innerHTML = rows.map(function (r, i) {
      var css = '#' + r.kart.spec.body.toString(16).padStart(6, '0');
      var time = r.finishTime ? fmtTime(r.finishTime) : 'DNF';
      return '<div class="' + (r.isPlayer ? 'me' : '') + '">' + (i + 1) + '. ' +
        '<span style="color:' + css + '">●</span> ' + r.kart.spec.name +
        ' &nbsp; ' + time + '</div>';
    }).join('');
    el.finishScreen.classList.remove('hidden');
  }

  function hideFinish() { el.finishScreen.classList.add('hidden'); }
  function setPaused(paused) { el.pausedTag.classList.toggle('hidden', !paused); }

  return {
    init: init, update: update, centre: centre, toast: toast,
    showTitle: showTitle, showFinish: showFinish, hideFinish: hideFinish,
    setPaused: setPaused, fmtTime: fmtTime, ordinal: ordinal
  };
})();
