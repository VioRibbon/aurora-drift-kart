// Aurora Drift — boot, renderer, chase camera, title orbit and the
// deterministic ?shot=grid|drift|items|finish poses used for screenshots.
(function () {
  var canvas = document.getElementById('gl');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;

  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0d2148, 190, 640);
  var camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1400);

  var hemi = new THREE.HemisphereLight(0x93c5fd, 0x14532d, 0.85);
  scene.add(hemi);
  var moonLight = new THREE.DirectionalLight(0xdbeafe, 1.05);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.left = -70;
  moonLight.shadow.camera.right = 70;
  moonLight.shadow.camera.top = 70;
  moonLight.shadow.camera.bottom = -70;
  moonLight.shadow.camera.far = 320;
  moonLight.shadow.bias = -0.0006;
  scene.add(moonLight);
  scene.add(moonLight.target);
  var auroraGlow = new THREE.DirectionalLight(0x34d399, 0.35);
  auroraGlow.position.set(-80, 140, -160);
  scene.add(auroraGlow);

  AD.track.build(scene);
  AD.input.init();
  AD.race.init(scene);
  AD.hud.init();

  var params = new URLSearchParams(window.location.search);
  var shot = params.get('shot');
  var shotCamPos = null, shotCamLook = null, shotFrozen = false;

  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  document.getElementById('startBtn').addEventListener('click', function () {
    AD.audio.init();
    AD.race.startRace();
  });
  document.getElementById('againBtn').addEventListener('click', function () {
    AD.audio.init();
    AD.race.startRace();
  });
  window.addEventListener('pointerdown', function () { AD.audio.init(); }, { once: true });

  // ---------- screenshot poses ----------
  function place(r, progress, lateral, headingTwist) {
    var N = AD.track.N;
    var at = AD.track.pointAt(progress, lateral);
    r.pos.copy(at.pos).setY(0);
    r.heading = at.heading + (headingTwist || 0);
    r.kart.group.rotation.y = r.heading;
    r.totalProgress = progress;
    r.lastRaw = progress;
    r.lastIdx = ((Math.floor(progress) % N) + N) % N;
    r.lap = Math.min(3, Math.max(1, Math.floor(progress / N) + 1));
    r.vel.set(0, 0, 0);
  }

  function shotCamera(progress, lateral, height, lookProgress, lookLateral) {
    var at = AD.track.pointAt(progress, lateral);
    shotCamPos = at.pos.clone().setY(height);
    var look = AD.track.pointAt(lookProgress, lookLateral);
    shotCamLook = look.pos.clone().setY(1.4);
  }

  function setupShot(name) {
    var N = AD.track.N;
    var racers = AD.race.racers;
    var player = AD.race.player;
    shotFrozen = true;
    AD.hud.showTitle(false);
    AD.race.setPhase('racing');

    if (name === 'grid') {
      var slots = [2, 0, 1, 3, 4, 5, 6, 7];   // player on the second row
      racers.forEach(function (r, i) {
        var pose = AD.track.gridPose(slots[i]);
        r.pos.copy(pose.pos).setY(0);
        r.heading = pose.heading;
        r.kart.group.rotation.y = r.heading;
        r.totalProgress = pose.progress;
        r.lastRaw = pose.progress;
        r.lastIdx = ((pose.progress % N) + N) % N;
        r.lap = 1; r.speed = 0;
      });
      player.item = null;
      AD.race.setRaceTime(0);
      AD.hud.centre('GO!');
      shotCamera(-27, 19, 13, 4, 0);
    } else if (name === 'drift') {
      var corner = Math.floor(N * 0.155);
      place(player, N + corner, 2.4, 0.58);
      player.speed = 28;
      player.drifting = true;
      player.driftDir = 1;
      player.driftCharge = 2;
      player.steerVis = 1;
      player.item = 'turbo';
      player.bestLap = 35.24;
      var gaps = [0, 11, -8, -16, -24, -34, -45, -59];
      racers.forEach(function (r, i) {
        if (i === 0) return;
        place(r, N + corner + gaps[i], (i % 3 - 1) * 3.4, i === 2 ? 0.4 : 0);
        r.speed = 27;
        if (i === 2) { r.drifting = true; r.driftDir = 1; r.driftCharge = 1.4; }
      });
      AD.race.setRaceTime(44.36);
      AD.hud.toast('MAX DRIFT — RELEASE FOR BOOST!', 60000);
      shotCamera(N + corner + 10, 13.5, 5.6, N + corner - 2, 0);
    } else if (name === 'items') {
      var row = Math.floor(N * 0.36);
      place(player, N + row - 9, 0.4, 0);
      player.speed = 26;
      player.item = 'seeker';
      player.shieldTime = 8;
      player.kart.shieldMesh.visible = true;
      player.bestLap = 34.91;
      var offs = [0, 15, 7, -6, -15, -26, -38, -50];
      racers.forEach(function (r, i) {
        if (i === 0) return;
        place(r, N + row - 9 + offs[i], (i % 3 - 1) * 3.8, 0);
        r.speed = 25;
      });
      racers[3].starTime = 5;
      racers[3].kart.auraMesh.visible = true;
      racers[2].item = 'peel';
      AD.items.useItem(racers[2], racers);
      AD.race.setRaceTime(79.52);
      AD.hud.toast('🔮 SEEKER ORB — press E!', 60000);
      shotCamera(N + row - 20, 4.5, 8.5, N + row + 4, 0);
    } else if (name === 'finish') {
      place(player, 3 * N - 3, -1.2, 0);
      player.speed = 31;
      player.boostTime = 1;
      player.finished = true;
      player.finishTime = 106.42;
      player.bestLap = 33.83;
      var back = [0, -10, -18, -27, -38, -50, -64, -78];
      racers.forEach(function (r, i) {
        if (i === 0) return;
        place(r, 3 * N + back[i], (i % 3 - 1) * 3.6, 0);
        r.speed = 28;
        r.finishTime = 106.42 + i * 1.47;
        r.projected = true;
      });
      AD.race.setPhase('finished');
      AD.race.setRaceTime(106.42);
      AD.hud.centre('');
      AD.hud.showFinish(AD.race.updateStandings(), 1);
      shotCamera(3 * N + 11, -18, 8, 3 * N - 7, 2);
    }
    AD.race.updateStandings();
    camera.position.copy(shotCamPos);
    camera.lookAt(shotCamLook);
  }

  if (shot) setupShot(shot);

  // ---------- cameras ----------
  var camPos = new THREE.Vector3(0, 30, -140);
  var camHeading = 0;
  var fov = 62;

  function updateCamera(dt, time) {
    var player = AD.race.player;
    if (shotFrozen) {
      camera.position.copy(shotCamPos);
      camera.lookAt(shotCamLook);
      return;
    }
    if (AD.race.phase === 'title') {
      var a = time * 0.07;
      var focus = AD.track.pointAt(-14, 0).pos;
      camera.position.set(
        focus.x + Math.cos(a) * 46, 19 + Math.sin(time * 0.23) * 4,
        focus.z + Math.sin(a) * 46);
      camera.lookAt(focus.x, 2, focus.z);
      camPos.copy(camera.position);
      camHeading = player.heading;
      return;
    }
    // Chase camera with smoothed heading and boost FOV kick.
    var diff = player.heading - camHeading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    camHeading += diff * Math.min(1, dt * 4.2);
    var back = new THREE.Vector3(Math.sin(camHeading), 0, Math.cos(camHeading));
    var dist = 13.5 + Math.abs(player.speed) * 0.05;
    var want = player.pos.clone().addScaledVector(back, -dist);
    want.y = 6.4 + Math.abs(player.speed) * 0.012;
    camPos.lerp(want, Math.min(1, dt * 7));
    camera.position.copy(camPos);
    if (AD.race.shake > 0) {
      camera.position.x += (Math.random() - 0.5) * AD.race.shake;
      camera.position.y += (Math.random() - 0.5) * AD.race.shake * 0.7;
    }
    var look = player.pos.clone().addScaledVector(back, 11);
    look.y = 1.6;
    camera.lookAt(look);
    var targetFov = player.boostTime > 0 ? 71 : 62;
    fov += (targetFov - fov) * Math.min(1, dt * 5);
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  // ---------- main loop: fixed-step simulation ----------
  var last = performance.now();
  var accumulator = 0;
  var STEP = 1 / 60;

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    var time = now / 1000;

    if (!shotFrozen) {
      if ((AD.race.phase === 'title' || AD.race.phase === 'finished') &&
          AD.input.take('start')) {
        AD.audio.init();
        AD.race.startRace();
      }
      accumulator += dt;
      var steps = 0;
      while (accumulator >= STEP && steps < 5) {
        AD.race.update(STEP, time);
        accumulator -= STEP;
        steps++;
      }
      if (steps === 5) accumulator = 0;
    } else {
      // Frozen pose: keep sparks/confetti alive for the screenshot.
      var player = AD.race.player;
      if (shot === 'drift') {
        AD.race.spawn(player.pos.clone().setY(0.4), 0xf97316, 7, 6, 3.4, 0.55, 7);
        AD.race.spawn(AD.race.racers[2].pos.clone().setY(0.4), 0x38bdf8, 4, 6, 3.4, 0.55, 7);
      }
      if (shot === 'finish') {
        var cols = [0x22d3ee, 0xf472b6, 0xfde047, 0x34d399];
        AD.race.spawn(player.pos.clone().setY(4.5),
          cols[Math.floor(time * 3) % 4], 2, 9, 5, 1.4, 7);
      }
      AD.race.updateParticles(dt);
      AD.karts.animate(player.kart, player.speed, player.steerVis,
        player.drifting ? -0.5 : 0, player.boostTime > 0, time);
    }

    AD.track.animate(time);
    updateCamera(dt, time);
    var focus = AD.race.player.pos;
    moonLight.position.set(focus.x - 60, 110, focus.z - 80);
    moonLight.target.position.copy(focus);
    AD.hud.update({
      player: AD.race.player,
      racers: AD.race.racers,
      standings: AD.race.updateStandings(),
      raceTime: AD.race.raceTime
    });
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
})();
