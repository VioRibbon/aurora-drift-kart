// Aurora Drift — race simulation: arcade kart physics with drift-boost,
// AI rivals that steer along the racing line (one loves the shortcut),
// lap/progress tracking, collisions, particles and the start countdown.
window.AD = window.AD || {};

AD.race = (function () {
  var TOTAL_LAPS = 3;
  var racers = [], player = null;
  var phase = 'title';            // title | countdown | racing | finished
  var countdown = 0, lastCountShown = 9, goTimer = 0;
  var raceTime = 0, paused = false;
  var sceneRef = null;
  var particles = null;
  var shake = 0;

  // ---------- particles (drift sparks, boost trail, confetti) ----------
  function buildParticles(scene) {
    var MAX = 900;
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    var mat = new THREE.PointsMaterial({
      size: 0.85, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false
    });
    var points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);
    particles = {
      max: MAX, head: 0, geo: geo,
      vel: new Float32Array(MAX * 3), life: new Float32Array(MAX),
      grav: new Float32Array(MAX)
    };
    for (var i = 0; i < MAX; i++) geo.attributes.position.setY(i, -50);
  }

  function spawn(pos, colorHex, count, spread, up, life, grav) {
    if (!particles) return;
    var c = new THREE.Color(colorHex);
    var posAttr = particles.geo.attributes.position;
    var colAttr = particles.geo.attributes.color;
    for (var n = 0; n < count; n++) {
      var i = particles.head;
      particles.head = (particles.head + 1) % particles.max;
      posAttr.setXYZ(i, pos.x, pos.y, pos.z);
      colAttr.setXYZ(i, c.r, c.g, c.b);
      particles.vel[i * 3] = (Math.random() - 0.5) * spread;
      particles.vel[i * 3 + 1] = Math.random() * up;
      particles.vel[i * 3 + 2] = (Math.random() - 0.5) * spread;
      particles.life[i] = life * (0.6 + Math.random() * 0.7);
      particles.grav[i] = grav || 0;
    }
  }

  function updateParticles(dt) {
    if (!particles) return;
    var posAttr = particles.geo.attributes.position;
    for (var i = 0; i < particles.max; i++) {
      if (particles.life[i] <= 0) continue;
      particles.life[i] -= dt;
      if (particles.life[i] <= 0) { posAttr.setY(i, -50); continue; }
      particles.vel[i * 3 + 1] -= particles.grav[i] * dt;
      posAttr.setXYZ(i,
        posAttr.getX(i) + particles.vel[i * 3] * dt,
        Math.max(0.12, posAttr.getY(i) + particles.vel[i * 3 + 1] * dt),
        posAttr.getZ(i) + particles.vel[i * 3 + 2] * dt);
    }
    posAttr.needsUpdate = true;
    particles.geo.attributes.color.needsUpdate = true;
  }

  // ---------- racers ----------
  function makeRacer(index) {
    var kart = AD.karts.create(index);
    sceneRef.add(kart.group);
    return {
      index: index, kart: kart, isPlayer: index === 0,
      pos: kart.group.position, vel: new THREE.Vector3(),
      heading: 0, speed: 0, steer: 0, steerVis: 0,
      drifting: false, driftDir: 0, driftCharge: 0, driftTime: 0,
      boostTime: 0, boostPower: 0, shieldTime: 0, starTime: 0,
      spinTime: 0, spinDir: 1, item: null, aiItemTimer: 0,
      place: index + 1, lap: 1, totalProgress: 0, lastRaw: 0, lastIdx: 0,
      lateral: 0, offroad: false, onShortcut: false, padCooldown: 0,
      lapStart: 0, bestLap: null, finished: false, finishTime: null,
      aiSkill: 0.93 + (index % 5) * 0.018,
      aiOffset: (index - 3.5) * 0.72,
      stuckTime: 0,
      aiPhase: index * 1.7,
      shortcutFan: index === 3,
      wrongWayTimer: 0
    };
  }

  function placeOnGrid() {
    racers.forEach(function (r, i) {
      var slot = r.isPlayer ? 5 : (i < 5 ? i : i + 1);  // player starts 6th
      var pose = AD.track.gridPose(slot);
      r.pos.copy(pose.pos).setY(0);
      r.heading = pose.heading;
      r.vel.set(0, 0, 0);
      r.speed = 0; r.steer = 0; r.steerVis = 0;
      r.drifting = false; r.driftCharge = 0;
      r.boostTime = 0; r.shieldTime = 0; r.starTime = 0; r.spinTime = 0;
      r.item = null;
      r.totalProgress = pose.progress - slot * 0.01;   // grid order breaks ties
      r.lastRaw = r.totalProgress;
      r.lastIdx = ((pose.progress % AD.track.N) + AD.track.N) % AD.track.N;
      r.lap = 1; r.lapStart = 0; r.bestLap = null;
      r.finished = false; r.finishTime = null;
      r.kart.group.rotation.y = r.heading;
      r.kart.shieldMesh.visible = false;
      r.kart.auraMesh.visible = false;
    });
    updateStandings();
  }

  function init(scene) {
    sceneRef = scene;
    buildParticles(scene);
    for (var i = 0; i < 8; i++) racers.push(makeRacer(i));
    player = racers[0];
    AD.items.build(scene, {
      boost: function (r, secs, power) { giveBoost(r, secs, power); },
      spin: function (r, source) { spinRacer(r, source); },
      shieldPop: function (r) {
        spawn(r.pos.clone().setY(1.2), 0x38bdf8, 26, 7, 4, 0.6, 3);
        if (r.isPlayer) { AD.hud.toast('SHIELD POPPED!'); AD.audio.hit(); }
      },
      pickedUp: function (r) {
        r.aiItemTimer = 1 + Math.random() * 3;
        if (r.isPlayer) {
          AD.audio.pickup();
          AD.hud.toast(AD.items.TYPES[r.item].icon + ' ' + AD.items.TYPES[r.item].label);
        }
      }
    });
    placeOnGrid();
  }

  function giveBoost(r, secs, power) {
    r.boostTime = Math.max(r.boostTime, secs);
    r.boostPower = Math.max(r.boostPower, power);
    if (r.isPlayer) AD.audio.boost();
  }

  function spinRacer(r, source) {
    if (r.spinTime > 0 || r.finished) return;
    r.spinTime = 1.15;
    r.spinDir = Math.random() < 0.5 ? -1 : 1;
    r.drifting = false; r.driftCharge = 0;
    spawn(r.pos.clone().setY(1.6), 0xfde047, 22, 6, 5, 0.8, 6);
    if (r.isPlayer) {
      AD.audio.spin(); AD.audio.hit();
      AD.hud.toast(source === 'peel' ? 'SLIPPED ON A PEEL!' : 'HIT!');
      shake = Math.max(shake, 0.5);
    }
  }

  function startRace() {
    AD.items.reset();
    placeOnGrid();
    raceTime = 0;
    phase = 'countdown';
    countdown = 3.6;
    lastCountShown = 9;
    goTimer = 0;
    paused = false;
    AD.hud.hideFinish();
    AD.hud.showTitle(false);
    AD.hud.setPaused(false);
    setStartLights(0);
  }

  function setStartLights(lit) {
    AD.track.startLights.forEach(function (lamp, i) {
      lamp.material.color.setHex(i < lit ? 0xef4444 : (lit >= 4 ? 0x22c55e : 0x334155));
    });
  }

  function angleWrap(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // ---------- AI ----------
  function aiInput(r, time) {
    var N = AD.track.N;
    var frac = ((r.totalProgress % N) + N) % N;
    var targetPos;
    var sc = AD.track.shortcut;
    var nearShortcut = r.shortcutFan && frac > sc.entry - 28 && frac < sc.exit - 4;
    if (nearShortcut) {
      var info = AD.track.shortcutInfo(r.pos);
      var t = Math.min(1, Math.max(0.04, info.t + 0.1));
      if (frac < sc.entry) t = 0.05;
      targetPos = sc.curve.getPoint(t);
    } else {
      var look = (15 + Math.abs(r.speed) * 0.52) / (AD.track.length / N);
      var wobble = Math.sin(time * 0.45 + r.aiPhase) * 1.0;
      targetPos = AD.track.pointAt(r.totalProgress + look, r.aiOffset + wobble).pos;
    }
    var dx = targetPos.x - r.pos.x, dz = targetPos.z - r.pos.z;
    var desired = Math.atan2(dx, dz);
    var diff = angleWrap(desired - r.heading);
    var steer = Math.max(-1, Math.min(1, -diff * 2.4));
    var ahead = AD.track.samples[((Math.floor(r.totalProgress + 14) % N) + N) % N];
    var corner = Math.min(0.55, ahead.curve * 3.4);
    var rubber = 1 + Math.max(-0.055, Math.min(0.085,
      (player.totalProgress - r.totalProgress) / 450));
    var targetSpeed = 31.5 * r.aiSkill * rubber * (1 - corner * 0.66);
    if (r.onShortcut) targetSpeed = Math.max(targetSpeed, 27);
    var throttle = r.speed < targetSpeed ? 1 : (r.speed > targetSpeed + 5 ? -0.4 : 0.25);
    // Stuck recovery: reverse out if barely moving while racing.
    if (phase === 'racing' && Math.abs(r.speed) < 3.5 && r.spinTime <= 0) {
      r.stuckTime += 1 / 60;
    } else r.stuckTime = 0;
    if (r.stuckTime > 1.1) {
      return { throttle: -1, steer: -steer, drift: false };
    }
    var wantDrift = ahead.curve > 0.04 && r.speed > 20 && Math.abs(steer) > 0.55;
    if (r.item && phase === 'racing') {
      r.aiItemTimer -= 1 / 60;
      if (r.aiItemTimer <= 0) {
        AD.items.useItem(r, racers);
        if (r.pos.distanceTo(player.pos) < 42) AD.audio.useItem();
      }
    }
    return { throttle: throttle, steer: steer, drift: wantDrift };
  }

  function playerInput() {
    var s = AD.input.state;
    return {
      throttle: (s.up ? 1 : 0) + (s.down ? -1 : 0),
      steer: (s.right ? 1 : 0) + (s.left ? -1 : 0),
      drift: s.drift
    };
  }

  // ---------- physics ----------
  function stepRacer(r, input, dt, time) {
    var fwd = new THREE.Vector3(Math.sin(r.heading), 0, Math.cos(r.heading));
    var right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    var vf = r.vel.dot(fwd);
    var vr = r.vel.dot(right);
    r.steerVis += (input.steer - r.steerVis) * Math.min(1, dt * 10);
    r.steer = input.steer;

    if (r.spinTime > 0) {
      r.spinTime -= dt;
      r.heading += r.spinDir * 8.5 * dt;
      vf *= Math.exp(-2.4 * dt);
      vr *= Math.exp(-2.4 * dt);
    } else {
      // Steering: right (+1) turns the heading down (see track.js axes).
      var speedFactor = Math.max(-1, Math.min(1, vf / 11));
      var turnRate = r.drifting ? 2.12 : 1.78;
      r.heading -= input.steer * turnRate * speedFactor * dt;

      // Drift state: hold drift while steering at speed to charge.
      var canDrift = input.drift && Math.abs(input.steer) > 0.25 && vf > 13;
      if (canDrift && !r.drifting) {
        r.drifting = true;
        r.driftDir = input.steer;
        r.driftTime = 0;
      }
      if (r.drifting) {
        if (!input.drift || vf < 8) {
          if (r.driftCharge >= 2) giveBoost(r, 1.7, 14);
          else if (r.driftCharge >= 1) giveBoost(r, 1.0, 10);
          r.drifting = false;
          r.driftCharge = 0;
        } else {
          r.driftTime += dt;
          r.driftCharge = Math.min(2, r.driftTime / 0.85);
          var sparkCol = r.driftCharge >= 2 ? 0xf97316
            : r.driftCharge >= 1 ? 0x38bdf8 : 0xe2e8f0;
          var back = r.pos.clone().addScaledVector(fwd, -1.6).setY(0.35);
          spawn(back, sparkCol, 2, 4.5, 2.6, 0.45, 7);
        }
      }

      var maxSpeed = 32;
      if (r.offroad) maxSpeed = 15.5;
      else if (r.onShortcut) maxSpeed = 27;
      if (r.boostTime > 0) maxSpeed += r.boostPower;
      if (r.starTime > 0) maxSpeed = Math.max(maxSpeed, 41);

      if (input.throttle > 0) {
        var accel = r.boostTime > 0 ? 30 : 21;
        vf += accel * input.throttle * dt * (vf < 0 ? 1.8 : 1);
      } else if (input.throttle < 0) {
        vf += (vf > 1 ? -34 : -13) * dt;   // brake, then reverse
      }
      if (vf > maxSpeed) vf = Math.max(maxSpeed, vf - 26 * dt);
      if (vf < -11) vf = -11;
      vf *= Math.exp(-(input.throttle === 0 ? 0.55 : 0.12) * dt);
      if (r.offroad && vf > 0) vf *= Math.exp(-0.5 * dt);
    }

    // Lateral grip: low while drifting so the kart slides sideways.
    var grip = r.drifting ? 2.9 : 8.5;
    vr *= Math.exp(-grip * dt);

    fwd.set(Math.sin(r.heading), 0, Math.cos(r.heading));
    right.set(-fwd.z, 0, fwd.x);
    r.vel.copy(fwd).multiplyScalar(vf).addScaledVector(right, vr);
    r.pos.addScaledVector(r.vel, dt);
    r.pos.y = 0;
    r.speed = vf;

    if (r.boostTime > 0) {
      r.boostTime -= dt;
      if (r.boostTime <= 0) r.boostPower = 0;
      var tail = r.pos.clone().addScaledVector(fwd, -2.4).setY(0.55);
      spawn(tail, r.starTime > 0 ? 0xfde047 : 0x38bdf8, 2, 2.2, 1.2, 0.4, 0);
    }
    if (r.shieldTime > 0) r.shieldTime -= dt;
    if (r.starTime > 0) {
      r.starTime -= dt;
      spawn(r.pos.clone().setY(0.8), 0xfde047, 1, 3.5, 3, 0.5, 2);
    }
    if (r.padCooldown > 0) r.padCooldown -= dt;
    r.kart.shieldMesh.visible = r.shieldTime > 0;
    r.kart.auraMesh.visible = r.starTime > 0;
    r.kart.group.rotation.y = r.heading;
    var driftVis = r.drifting ? -r.driftDir * 0.5 : 0;
    AD.karts.animate(r.kart, vf, r.steerVis, driftVis, r.boostTime > 0, time);
  }

  function updateProgress(r) {
    var N = AD.track.N;
    var scInfo = AD.track.shortcutInfo(r.pos);
    var lapBase = Math.floor(r.totalProgress / N) * N;
    var scProgress = lapBase + AD.track.shortcut.entry +
      scInfo.t * (AD.track.shortcut.exit - AD.track.shortcut.entry);
    var wasShortcut = r.onShortcut;
    r.onShortcut = scInfo.dist < 5.4 &&
      Math.abs(scProgress - r.totalProgress) < 115 &&
      scInfo.t > 0.015 && scInfo.t < 0.995;
    if (r.onShortcut) {
      r.totalProgress = Math.max(r.totalProgress - 2, scProgress);
      r.lastRaw = r.totalProgress;
      r.lateral = 0;
      r.offroad = false;
    } else {
      var near = AD.track.nearest(r.pos, r.lastIdx);
      r.lastIdx = near.idx;
      r.lateral = near.lateral;
      var raw = near.idx + near.along / (AD.track.length / N);
      var delta = raw - (((r.lastRaw % N) + N) % N);
      if (delta > N / 2) delta -= N;
      if (delta < -N / 2) delta += N;
      if (Math.abs(delta) < 70) r.totalProgress += delta;
      r.lastRaw = r.totalProgress;
      r.offroad = Math.abs(near.lateral) > AD.track.HALF + 1.2 && scInfo.dist >= 5.4;
      // Soft barrier at the grass edge so nobody gets lost in the infield.
      if (Math.abs(near.lateral) > AD.track.HALF + 7.5 && scInfo.dist >= 7) {
        var s = AD.track.samples[near.idx];
        var excess = Math.abs(near.lateral) - (AD.track.HALF + 7.5);
        r.pos.addScaledVector(s.nor, -Math.sign(near.lateral) * excess);
        r.vel.multiplyScalar(0.55);
        if (r.isPlayer) shake = Math.max(shake, 0.28);
      }
    }
    if (wasShortcut && !r.onShortcut) {
      var near2 = AD.track.nearest(r.pos, r.lastIdx);
      r.lastIdx = near2.idx;
    }
    // Lap bookkeeping.
    var lapsDone = Math.floor(r.totalProgress / N);
    var newLap = Math.min(TOTAL_LAPS, Math.max(1, lapsDone + 1));
    if (newLap > r.lap && phase === 'racing') {
      var lapTime = raceTime - r.lapStart;
      if (r.lapStart > 0 && (r.bestLap === null || lapTime < r.bestLap)) {
        r.bestLap = lapTime;
      }
      r.lapStart = raceTime;
      if (r.isPlayer) {
        AD.audio.lap();
        AD.hud.toast(newLap === TOTAL_LAPS ? 'FINAL LAP!' : 'LAP ' + newLap);
      }
    }
    r.lap = newLap;
    if (!r.finished && r.totalProgress >= TOTAL_LAPS * N && phase === 'racing') {
      r.finished = true;
      r.finishTime = raceTime;
      if (r.isPlayer) finishRace();
      else if (r.place === 1) AD.hud.toast(r.kart.spec.name + ' FINISHED FIRST!');
    }
  }

  function checkBoostPads(r) {
    if (r.padCooldown > 0 || r.finished) return;
    AD.track.boostPads.forEach(function (pad) {
      if (r.pos.distanceTo(pad.pos) < 3.4) {
        r.padCooldown = 1.6;
        giveBoost(r, 1.25, 13);
        spawn(r.pos.clone().setY(0.6), 0x22d3ee, 16, 5, 4, 0.6, 4);
      }
    });
  }

  function collideKarts() {
    for (var i = 0; i < racers.length; i++) {
      for (var j = i + 1; j < racers.length; j++) {
        var a = racers[i], b = racers[j];
        var dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        var d2 = dx * dx + dz * dz;
        if (d2 > 2.7 * 2.7 || d2 < 0.0001) continue;
        var d = Math.sqrt(d2);
        var push = (2.7 - d) / 2;
        var nx = dx / d, nz = dz / d;
        a.pos.x -= nx * push; a.pos.z -= nz * push;
        b.pos.x += nx * push; b.pos.z += nz * push;
        var rel = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
        if (rel < 0) {
          a.vel.x += nx * rel * 0.42; a.vel.z += nz * rel * 0.42;
          b.vel.x -= nx * rel * 0.42; b.vel.z -= nz * rel * 0.42;
          if (a.starTime > 0) AD.items.hitRacer(b, 'comet');
          else if (b.starTime > 0) AD.items.hitRacer(a, 'comet');
          if ((a.isPlayer || b.isPlayer) && Math.abs(rel) > 6) {
            AD.audio.hit();
            shake = Math.max(shake, 0.32);
          }
          spawn(a.pos.clone().add(b.pos).multiplyScalar(0.5).setY(1),
            0xfde68a, 8, 5, 3.5, 0.5, 6);
        }
      }
    }
  }

  function updateStandings() {
    var sorted = racers.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    sorted.forEach(function (r, i) { r.place = i + 1; });
    return sorted;
  }

  function finishRace() {
    phase = 'finished';
    var standings = updateStandings();
    standings.forEach(function (r) {
      if (!r.finished) {
        var remaining = (TOTAL_LAPS * AD.track.N - r.totalProgress) *
          (AD.track.length / AD.track.N);
        r.finishTime = raceTime + Math.max(1.5, remaining / 27);
        r.projected = true;
      }
    });
    AD.audio.fanfare();
    AD.hud.centre(player.place === 1 ? '🏆 1st!' : AD.hud.ordinal(player.place) + '!');
    var cols = [0x22d3ee, 0xf472b6, 0xfde047, 0x34d399, 0xa78bfa];
    for (var i = 0; i < 5; i++) {
      spawn(player.pos.clone().setY(3 + i), cols[i], 42, 11, 8, 1.6, 7);
    }
    setTimeout(function () {
      if (phase === 'finished') {
        AD.hud.centre('');
        AD.hud.showFinish(updateStandings(), player.place);
      }
    }, 1400);
  }

  // ---------- main update ----------
  function update(dt, time) {
    updateParticles(dt);
    if (shake > 0) shake = Math.max(0, shake - dt * 1.6);

    if (AD.input.take('mute')) {
      AD.hud.toast(AD.audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON', 1200);
    }
    if (phase === 'title') {
      racers.forEach(function (r) {
        AD.karts.animate(r.kart, 0, Math.sin(time * 0.8 + r.index) * 0.3, 0, false, time);
      });
      return;
    }
    if (AD.input.take('pause') && (phase === 'racing' || phase === 'countdown')) {
      paused = !paused;
      AD.hud.setPaused(paused);
    }
    if (paused) return;
    if (AD.input.take('restart') && phase !== 'title') { startRace(); return; }

    if (phase === 'countdown') {
      countdown -= dt;
      var shown = Math.ceil(countdown);
      if (shown !== lastCountShown && shown >= 1 && shown <= 3) {
        lastCountShown = shown;
        AD.hud.centre(String(shown));
        AD.audio.countBeep(false);
        setStartLights(4 - shown);
      }
      racers.forEach(function (r) {
        var rev = r.isPlayer && AD.input.state.up ? 6 : 0;
        AD.karts.animate(r.kart, rev, 0, 0, false, time);
      });
      if (countdown <= 0) {
        phase = 'racing';
        raceTime = 0;
        racers.forEach(function (r) { r.lapStart = 0; });
        AD.hud.centre('GO!');
        AD.audio.countBeep(true);
        setStartLights(4);
        goTimer = 0.9;
        // A held throttle at GO earns a small launch boost.
        if (AD.input.state.up) giveBoost(player, 0.9, 8);
      }
      return;
    }

    if (phase === 'racing') raceTime += dt;
    if (goTimer > 0) {
      goTimer -= dt;
      if (goTimer <= 0 && phase === 'racing') AD.hud.centre('');
    }

    if (AD.input.take('item') && phase === 'racing') {
      var used = AD.items.useItem(player, racers);
      if (used) AD.audio.useItem();
    }

    racers.forEach(function (r) {
      var input;
      if (r.isPlayer && phase === 'racing') input = playerInput();
      else if (r.finished || phase === 'finished') {
        input = aiInput(r, time);
        input.throttle = Math.min(input.throttle, 0.55);
      } else input = aiInput(r, time);
      stepRacer(r, input, dt, time);
      updateProgress(r);
      checkBoostPads(r);
    });
    collideKarts();
    AD.items.update(dt, time, racers);
    updateStandings();

    // Wrong-way nudge for the player.
    var near = AD.track.nearest(player.pos, player.lastIdx);
    var fwd = new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading));
    if (phase === 'racing' && player.speed > 7 &&
        fwd.dot(AD.track.samples[near.idx].tan) < -0.45 && !player.onShortcut) {
      player.wrongWayTimer += dt;
      if (player.wrongWayTimer > 0.7) AD.hud.toast('⚠ WRONG WAY!', 900);
    } else player.wrongWayTimer = 0;

    AD.audio.engine(player.speed / 40, player.drifting, phase === 'racing');
  }

  return {
    init: init,
    startRace: startRace,
    update: update,
    updateParticles: updateParticles,
    spawn: spawn,
    updateStandings: updateStandings,
    get racers() { return racers; },
    get player() { return player; },
    get phase() { return phase; },
    get raceTime() { return raceTime; },
    get shake() { return shake; },
    get paused() { return paused; },
    setPhase: function (p) { phase = p; },
    setRaceTime: function (t) { raceTime = t; }
  };
})();
