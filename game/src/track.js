// Aurora Drift — the Neon Coast circuit: a closed Catmull-Rom loop turned
// into ribbon geometry (asphalt, neon edges, red-white kerbs), plus the
// lagoon shortcut causeway, boost pads, scenery and the aurora sky.
// The race logic reads samples[] for progress, AI lines and off-road tests.
window.AD = window.AD || {};

AD.track = (function () {
  var N = 480;                 // centreline samples around the loop
  var HALF = 7.5;              // half road width
  var samples = [];            // {p:Vector3, tan:Vector3, nor:Vector3, curve}
  var curve = null, length = 0;
  var shortcut = { pts: [], entry: 0, exit: 0 };
  var boostPads = [];          // {pos:Vector3, heading}
  var itemSpots = [];          // Vector3 positions for item boxes
  var auroraMats = [], starMat = null, waterMat = null, bannerMats = [];

  var CONTROL = [
    [0, -158], [69, -152], [122, -116], [142, -56], [109, -7], [129, 56],
    [89, 116], [23, 145], [-50, 132], [-96, 79], [-76, 17], [-119, -30],
    [-122, -96], [-69, -142]
  ];

  function buildSamples() {
    var pts = CONTROL.map(function (c) { return new THREE.Vector3(c[0], 0, c[1]); });
    curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.55);
    length = curve.getLength();
    for (var i = 0; i < N; i++) {
      var u = i / N;
      var p = curve.getPointAt(u);
      var tan = curve.getTangentAt(u); tan.y = 0; tan.normalize();
      var nor = new THREE.Vector3(-tan.z, 0, tan.x);
      samples.push({ p: p, tan: tan, nor: nor, curve: 0 });
    }
    for (var j = 0; j < N; j++) {
      var a = samples[(j + N - 6) % N].tan, b = samples[(j + 6) % N].tan;
      samples[j].curve = 1 - a.dot(b);   // 0 straight, grows in corners
    }
    buildShortcutSamples();
  }

  // The shortcut: a sandy causeway cutting across the lagoon from 30% of the
  // lap to 54%. Shorter than the road it skips, surfaced with boost pads.
  function buildShortcutSamples() {
    shortcut.entry = Math.floor(N * 0.30);
    shortcut.exit = Math.floor(N * 0.54);
    var a = samples[shortcut.entry].p.clone();
    var b = samples[shortcut.exit].p.clone();
    var mid = a.clone().add(b).multiplyScalar(0.5);
    mid.x *= 0.25; mid.z *= 0.25;              // bow toward the lagoon centre
    var bez = new THREE.QuadraticBezierCurve3(a, mid, b);
    shortcut.pts = bez.getPoints(60);
    shortcut.curve = bez;
  }

  function canvasTexture(w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  // Ribbon of quads following the centreline between two lateral offsets.
  function ribbon(latA, latB, y, material, vScale) {
    var pos = [], uv = [], idx = [];
    for (var i = 0; i <= N; i++) {
      var s = samples[i % N];
      var pa = s.p.clone().addScaledVector(s.nor, latA);
      var pb = s.p.clone().addScaledVector(s.nor, latB);
      pos.push(pa.x, y, pa.z, pb.x, y, pb.z);
      uv.push(0, i / N * (vScale || 60), 1, i / N * (vScale || 60));
      if (i < N) {
        var k = i * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  function asphaltTexture() {
    return canvasTexture(256, 256, function (g, w, h) {
      g.fillStyle = '#232a3d'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 2600; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.16)';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      g.fillStyle = 'rgba(148,197,255,.5)';
      g.fillRect(w / 2 - 3, 10, 6, 92);           // centre dash
      g.fillStyle = 'rgba(255,255,255,.10)';
      g.fillRect(18, 0, 3, h); g.fillRect(w - 21, 0, 3, h);
    });
  }

  function kerbTexture() {
    var tex = canvasTexture(64, 64, function (g, w, h) {
      g.fillStyle = '#e11d48'; g.fillRect(0, 0, w, h / 2);
      g.fillStyle = '#f8fafc'; g.fillRect(0, h / 2, w, h / 2);
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function buildRoad(scene) {
    var asphalt = asphaltTexture();
    asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
    scene.add(ribbon(-HALF, HALF, 0.02,
      new THREE.MeshLambertMaterial({ map: asphalt }), 90));
    var kerb = kerbTexture();
    scene.add(ribbon(-HALF - 1.1, -HALF, 0.03,
      new THREE.MeshLambertMaterial({ map: kerb }), 240));
    scene.add(ribbon(HALF, HALF + 1.1, 0.03,
      new THREE.MeshLambertMaterial({ map: kerb }), 240));
    // Neon edge lines: cyan inside, magenta outside.
    scene.add(ribbon(-HALF - 0.28, -HALF, 0.06,
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }), 1));
    scene.add(ribbon(HALF, HALF + 0.28, 0.06,
      new THREE.MeshBasicMaterial({ color: 0xf472b6 }), 1));
    buildStartLine(scene);
    buildShortcutMesh(scene);
    buildBoostPads(scene);
  }

  function flatQuad(w, d, material) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    return m;
  }

  function headingOf(tan) { return Math.atan2(tan.x, tan.z); }

  function buildStartLine(scene) {
    var s = samples[0];
    var tex = canvasTexture(256, 64, function (g, w, h) {
      for (var y = 0; y < 4; y++) for (var x = 0; x < 16; x++) {
        g.fillStyle = (x + y) % 2 ? '#0b1020' : '#f8fafc';
        g.fillRect(x * w / 16, y * h / 4, w / 16, h / 4);
      }
    });
    var line = flatQuad(HALF * 2, 3.2, new THREE.MeshBasicMaterial({ map: tex }));
    line.position.copy(s.p).setY(0.07);
    line.rotation.z = -headingOf(s.tan);
    scene.add(line);
    // Eight grid slots behind the line, two columns.
    var slotMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.75 });
    for (var i = 0; i < 8; i++) {
      var pose = gridPose(i);
      var slot = flatQuad(2.6, 4.4, slotMat);
      slot.position.copy(pose.pos).setY(0.055);
      slot.rotation.z = -pose.heading;
      scene.add(slot);
      var inner = flatQuad(2.1, 3.9,
        new THREE.MeshBasicMaterial({ color: 0x232a3d }));
      inner.position.copy(pose.pos).setY(0.06);
      inner.rotation.z = -pose.heading;
      scene.add(inner);
    }
  }

  // Grid slot i: 0 is pole. Slots sit behind the start line (negative u).
  function gridPose(i) {
    var row = Math.floor(i / 2), col = i % 2;
    var back = 7 + row * 6.5;
    var idx = ((N - Math.round(back / length * N)) % N + N) % N;
    var s = samples[idx];
    var lat = col === 0 ? -3.4 : 3.4;
    return {
      pos: s.p.clone().addScaledVector(s.nor, lat),
      heading: headingOf(s.tan),
      progress: idx - N    // negative: not yet across the line
    };
  }

  function buildShortcutMesh(scene) {
    var pts = shortcut.pts, pos = [], idx = [], uv = [];
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      var q = pts[Math.min(i + 1, pts.length - 1)];
      var r = pts[Math.max(i - 1, 0)];
      var tan = q.clone().sub(r); tan.y = 0; tan.normalize();
      var nor = new THREE.Vector3(-tan.z, 0, tan.x);
      var a = p.clone().addScaledVector(nor, -4.6);
      var b = p.clone().addScaledVector(nor, 4.6);
      pos.push(a.x, 0.045, a.z, b.x, 0.045, b.z);
      uv.push(0, i / 4, 1, i / 4);
      if (i < pts.length - 1) { var k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    var sand = canvasTexture(128, 128, function (g, w, h) {
      g.fillStyle = '#c9a86a'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 900; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(255,240,200,.25)' : 'rgba(120,85,40,.25)';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    });
    sand.wrapS = sand.wrapT = THREE.RepeatWrapping;
    var mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: sand }));
    mesh.receiveShadow = true;
    scene.add(mesh);
    // Wooden posts marking the causeway mouths.
    var postMat = new THREE.MeshLambertMaterial({ color: 0x8a5a33 });
    [0.02, 0.98].forEach(function (t) {
      var p = shortcut.curve.getPoint(t);
      var tan = shortcut.curve.getTangent(t);
      var nor = new THREE.Vector3(-tan.z, 0, tan.x);
      [-5.2, 5.2].forEach(function (lat) {
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.4, 8), postMat);
        post.position.copy(p).addScaledVector(nor, lat).setY(1.7);
        post.castShadow = true;
        scene.add(post);
        var lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10),
          new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
        lamp.position.copy(post.position).setY(3.6);
        scene.add(lamp);
      });
    });
  }

  function buildBoostPads(scene) {
    var tex = canvasTexture(128, 128, function (g, w, h) {
      g.fillStyle = '#0b3b4d'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#22d3ee';
      for (var i = 0; i < 3; i++) {
        var y = 18 + i * 38;
        g.beginPath();
        g.moveTo(18, y + 26); g.lineTo(w / 2, y); g.lineTo(w - 18, y + 26);
        g.lineTo(w - 18, y + 40); g.lineTo(w / 2, y + 14); g.lineTo(18, y + 40);
        g.closePath(); g.fill();
      }
    });
    var mat = new THREE.MeshBasicMaterial({ map: tex });
    function addPad(pos, heading) {
      var pad = flatQuad(4.6, 5.4, mat);
      pad.position.copy(pos).setY(0.08);
      pad.rotation.z = -heading;
      scene.add(pad);
      boostPads.push({ pos: pos.clone(), heading: heading });
    }
    [0.10, 0.44, 0.66, 0.88].forEach(function (f) {
      var s = samples[Math.floor(N * f)];
      addPad(s.p.clone(), headingOf(s.tan));
    });
    [0.3, 0.62].forEach(function (t) {   // two pads reward the shortcut
      var p = shortcut.curve.getPoint(t);
      addPad(p, headingOf(shortcut.curve.getTangent(t)));
    });
  }

  function buildSky(scene) {
    var skyGeo = new THREE.SphereGeometry(620, 24, 16);
    var skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {},
      vertexShader: 'varying vec3 vP; void main(){ vP = position;' +
        ' gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vP; void main(){ float h = normalize(vP).y;' +
        ' vec3 top = vec3(0.012,0.03,0.14); vec3 mid = vec3(0.05,0.13,0.34);' +
        ' vec3 low = vec3(0.16,0.30,0.48);' +
        ' vec3 c = h > 0.25 ? mix(mid, top, smoothstep(0.25,0.85,h))' +
        ' : mix(low, mid, smoothstep(-0.08,0.25,h));' +
        ' gl_FragColor = vec4(c,1.0); }'
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Stars.
    var starPos = [];
    for (var i = 0; i < 900; i++) {
      var th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.92);
      var r = 580;
      starPos.push(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) + 8,
        r * Math.sin(ph) * Math.sin(th));
    }
    var starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    starMat = new THREE.PointsMaterial({ color: 0xdbeafe, size: 2.2, sizeAttenuation: false, fog: false });
    scene.add(new THREE.Points(starGeo, starMat));

    // Moon.
    var moon = new THREE.Mesh(new THREE.CircleGeometry(26, 32),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3, fog: false }));
    moon.position.set(-330, 300, -430); moon.lookAt(0, 40, 0);
    scene.add(moon);
    var halo = new THREE.Mesh(new THREE.CircleGeometry(44, 32),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.16, fog: false }));
    halo.position.copy(moon.position).multiplyScalar(0.99); halo.lookAt(0, 40, 0);
    scene.add(halo);

    // Aurora curtains: three waving translucent ribbons high in the sky.
    var auroraCols = [0x34d399, 0x22d3ee, 0xa78bfa];
    for (var a = 0; a < 3; a++) {
      var mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
        uniforms: { uTime: { value: a * 7.3 }, uColor: { value: new THREE.Color(auroraCols[a]) } },
        vertexShader: 'uniform float uTime; varying vec2 vUv;' +
          ' void main(){ vUv = uv; vec3 p = position;' +
          ' p.z += sin(uv.x*14.0 + uTime*0.7) * 16.0;' +
          ' p.y += sin(uv.x*9.0 - uTime*0.5) * 9.0;' +
          ' gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }',
        fragmentShader: 'uniform vec3 uColor; varying vec2 vUv;' +
          ' void main(){ float band = sin(vUv.x*40.0)*0.5+0.5;' +
          ' float a = smoothstep(0.0,0.35,vUv.y)*smoothstep(1.0,0.45,vUv.y);' +
          ' a *= 0.30 + 0.44*band;' +
          ' gl_FragColor = vec4(uColor, a); }'
      });
      auroraMats.push(mat);
      // Curtains ring the circuit so the aurora shows from every camera.
      for (var side = 0; side < 4; side++) {
        var ang = side * Math.PI / 2 + a * 0.35;
        var ribbonMesh = new THREE.Mesh(new THREE.PlaneGeometry(980, 150 + a * 40, 96, 1), mat);
        ribbonMesh.position.set(Math.sin(ang) * 470, 212 + a * 48, Math.cos(ang) * 470);
        ribbonMesh.lookAt(0, 150, 0);
        scene.add(ribbonMesh);
      }
    }
  }

  function buildGround(scene) {
    var grass = canvasTexture(256, 256, function (g, w, h) {
      g.fillStyle = '#0e3d2c'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 3200; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(52,211,153,.12)' : 'rgba(0,0,0,.26)';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 3);
      }
    });
    grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
    grass.repeat.set(46, 46);
    var ground = new THREE.Mesh(new THREE.CircleGeometry(440, 48),
      new THREE.MeshLambertMaterial({ map: grass }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    // Lagoon in the infield (the shortcut crosses it) and the outer sea.
    waterMat = new THREE.MeshLambertMaterial({ color: 0x0e5a7a, transparent: true, opacity: 0.92 });
    var lagoon = new THREE.Mesh(new THREE.CircleGeometry(88, 40), waterMat);
    lagoon.rotation.x = -Math.PI / 2;
    lagoon.position.set(-2, 0.015, 2);
    lagoon.scale.set(1.25, 0.95, 1);
    scene.add(lagoon);
    var sea = new THREE.Mesh(new THREE.CircleGeometry(900, 40),
      new THREE.MeshLambertMaterial({ color: 0x0a3d5c }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.6;
    scene.add(sea);
  }

  function pineTree(scale) {
    var g = new THREE.Group();
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 1.8, 7),
      new THREE.MeshLambertMaterial({ color: 0x6b4423 }));
    trunk.position.y = 0.9; trunk.castShadow = true; g.add(trunk);
    var greens = [0x166534, 0x15803d, 0x14532d];
    for (var i = 0; i < 3; i++) {
      var cone = new THREE.Mesh(new THREE.ConeGeometry(2.3 - i * 0.55, 3.4, 9),
        new THREE.MeshLambertMaterial({ color: greens[i % 3] }));
      cone.position.y = 3 + i * 1.9; cone.castShadow = true; g.add(cone);
    }
    g.scale.setScalar(scale);
    return g;
  }

  function seededRand(seed) {
    var s = seed;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  function distToRoad(x, z) {
    var best = 1e9;
    for (var i = 0; i < N; i += 4) {
      var dx = samples[i].p.x - x, dz = samples[i].p.z - z;
      var d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  function buildScenery(scene) {
    var rand = seededRand(20261223);
    // Pines scattered clear of the road and the lagoon.
    var placed = 0, guard = 0;
    while (placed < 130 && guard++ < 900) {
      var x = (rand() - 0.5) * 700, z = (rand() - 0.5) * 700;
      if (Math.hypot(x, z) > 410) continue;
      if (distToRoad(x, z) < 15) continue;
      if (Math.hypot(x + 2, z - 2) < 98) continue;
      var tree = pineTree(0.8 + rand() * 1.1);
      tree.position.set(x, 0, z);
      tree.rotation.y = rand() * Math.PI * 2;
      scene.add(tree);
      placed++;
    }
    // Snowy mountains on the horizon.
    for (var m = 0; m < 11; m++) {
      var ang = m / 11 * Math.PI * 2 + rand() * 0.3;
      var dist = 430 + rand() * 130, hgt = 58 + rand() * 66;
      var radius = 78 + rand() * 52;
      var rock = new THREE.Mesh(new THREE.ConeGeometry(radius, hgt, 7),
        new THREE.MeshLambertMaterial({ color: 0x3d4e73 }));
      rock.position.set(Math.cos(ang) * dist, hgt / 2 - 4, Math.sin(ang) * dist);
      scene.add(rock);
      var capH = hgt * 0.34;
      var cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.36, capH, 7),
        new THREE.MeshLambertMaterial({ color: 0xe8eefc }));
      cap.position.set(rock.position.x, hgt - capH / 2 - 3.6, rock.position.z);
      scene.add(cap);
    }
    buildLamps(scene);
    buildGantry(scene);
    buildGrandstand(scene);
    buildBillboards(scene);
    buildTyreWalls(scene);
  }

  function buildLamps(scene) {
    var poleMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    var bulbMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    for (var i = 0; i < N; i += 24) {
      var s = samples[i];
      var side = (i / 24) % 2 === 0 ? 1 : -1;
      var base = s.p.clone().addScaledVector(s.nor, side * (HALF + 2.6));
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 7.5, 7), poleMat);
      pole.position.copy(base).setY(3.75);
      scene.add(pole);
      var arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 2.6), poleMat);
      arm.position.copy(base).addScaledVector(s.nor, -side * 1.2).setY(7.4);
      arm.rotation.y = headingOf(s.tan);
      scene.add(arm);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bulbMat);
      bulb.position.copy(base).addScaledVector(s.nor, -side * 2.3).setY(7.25);
      scene.add(bulb);
    }
  }

  function bannerTexture(lines, bg, fg) {
    return canvasTexture(1024, 192, function (g, w, h) {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 84px Trebuchet MS, Verdana, sans-serif';
      g.fillText(lines[0], w / 2, lines[1] ? h / 2 - 42 : h / 2);
      if (lines[1]) {
        g.font = '800 44px Trebuchet MS, Verdana, sans-serif';
        g.fillText(lines[1], w / 2, h / 2 + 52);
      }
    });
  }

  function buildGantry(scene) {
    var s = samples[2];
    var group = new THREE.Group();
    var trussMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    [-1, 1].forEach(function (side) {
      var leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 10.5, 0.9), trussMat);
      leg.position.copy(s.p).addScaledVector(s.nor, side * (HALF + 1.6)).setY(5.25);
      leg.castShadow = true;
      group.add(leg);
    });
    var beam = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 4.4, 0.8, 0.8), trussMat);
    beam.position.copy(s.p).setY(10.6);
    beam.rotation.y = headingOf(s.tan) + Math.PI / 2;
    group.add(beam);
    var banner = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 3.4, 3.1),
      new THREE.MeshBasicMaterial({
        map: bannerTexture(['AURORA DRIFT', 'NEON KART GP'], '#0b1e4b', '#5eead4'),
        side: THREE.DoubleSide
      }));
    banner.position.copy(s.p).setY(8.7);
    banner.rotation.y = headingOf(s.tan) + Math.PI;
    group.add(banner);
    // A second face so the banner reads correctly from both directions.
    var bannerBack = banner.clone();
    bannerBack.rotation.y = headingOf(s.tan);
    bannerBack.position.copy(s.p).addScaledVector(s.tan, 0.06).setY(8.7);
    group.add(bannerBack);
    // Start lights hanging under the beam.
    for (var i = 0; i < 3; i++) {
      var lamp = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 12),
        new THREE.MeshBasicMaterial({ color: 0x334155 }));
      lamp.position.copy(s.p).addScaledVector(s.nor, (i - 1) * 2.2).setY(6.7);
      lamp.name = 'startLight' + i;
      group.add(lamp);
    }
    scene.add(group);
    AD.track.startLights = group.children.filter(function (c) {
      return c.name.indexOf('startLight') === 0;
    });
  }

  function buildGrandstand(scene) {
    var s = samples[Math.floor(N * 0.965)];
    var group = new THREE.Group();
    var base = s.p.clone().addScaledVector(s.nor, -(HALF + 13));
    group.position.copy(base);
    group.rotation.y = headingOf(s.tan) + Math.PI / 2;
    var stepCols = [0x2563eb, 0x7c3aed, 0xdb2777, 0xea580c];
    for (var r = 0; r < 4; r++) {
      var step = new THREE.Mesh(new THREE.BoxGeometry(34, 1.6, 3.4),
        new THREE.MeshLambertMaterial({ color: 0x334155 }));
      step.position.set(0, 1 + r * 1.7, -r * 3.2);
      step.castShadow = true;
      group.add(step);
      for (var c = 0; c < 22; c++) {
        var fan = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 7),
          new THREE.MeshLambertMaterial({ color: stepCols[(c + r) % 4] }));
        fan.position.set(-15.5 + c * 1.48, 2.3 + r * 1.7, -r * 3.2);
        group.add(fan);
      }
    }
    var roof = new THREE.Mesh(new THREE.BoxGeometry(36, 0.5, 15),
      new THREE.MeshLambertMaterial({ color: 0x0ea5e9 }));
    roof.position.set(0, 10.5, -5);
    roof.rotation.x = 0.16;
    group.add(roof);
    [-16, 16].forEach(function (x) {
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 10.5, 8),
        new THREE.MeshLambertMaterial({ color: 0x475569 }));
      post.position.set(x, 5.25, -1);
      group.add(post);
    });
    scene.add(group);
  }

  function buildBillboards(scene) {
    var ads = [
      ['DRIFT!', 'hold SPACE, release for boost', '#4a044e', '#f0abfc', 0.16],
      ['LAGOON SHORTCUT', 'sandy causeway, big reward', '#052e2b', '#5eead4', 0.27],
      ['ITEM BOXES', 'turbo · peel · shield · comet', '#3b0764', '#c4b5fd', 0.58],
      ['AURORA GP', '3 laps under the lights', '#0b1e4b', '#93c5fd', 0.78]
    ];
    ads.forEach(function (ad) {
      var s = samples[Math.floor(N * ad[4])];
      var side = ad[4] < 0.5 ? 1 : -1;
      var pos = s.p.clone().addScaledVector(s.nor, side * (HALF + 6.5));
      var board = new THREE.Mesh(new THREE.PlaneGeometry(15, 3.6),
        new THREE.MeshBasicMaterial({ map: bannerTexture([ad[0], ad[1]], ad[2], ad[3]) }));
      board.position.copy(pos).setY(4.6);
      board.lookAt(s.p.x, 4.6, s.p.z);
      scene.add(board);
      [-5.5, 5.5].forEach(function (off) {
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.4, 8),
          new THREE.MeshLambertMaterial({ color: 0x475569 }));
        var pp = pos.clone().addScaledVector(s.tan, off);
        post.position.set(pp.x, 1.7, pp.z);
        scene.add(post);
      });
    });
  }

  function buildTyreWalls(scene) {
    var cols = [0xe11d48, 0xf8fafc, 0x2563eb];
    for (var i = 0; i < N; i += 8) {
      var s = samples[i];
      if (s.curve < 0.012) continue;      // only guard the real corners
      var side = 1;
      var outer = s.p.clone().addScaledVector(s.nor, side * (HALF + 3.4));
      var inner = s.p.clone().addScaledVector(s.nor, -side * (HALF + 3.4));
      var pos = distToRoad(outer.x, outer.z) > distToRoad(inner.x, inner.z) ? outer : inner;
      for (var t = 0; t < 3; t++) {
        var tyre = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.3, 8, 16),
          new THREE.MeshLambertMaterial({ color: cols[(i / 8 + t) % 3] }));
        tyre.rotation.x = Math.PI / 2;
        tyre.position.set(pos.x, 0.32 + t * 0.58, pos.z);
        tyre.castShadow = true;
        scene.add(tyre);
      }
    }
  }

  // Item box rows across the road at four places, plus a pair on the shortcut.
  function planItemSpots() {
    itemSpots = [];
    [0.07, 0.36, 0.62, 0.84].forEach(function (f) {
      var s = samples[Math.floor(N * f)];
      [-4.2, 0, 4.2].forEach(function (lat) {
        itemSpots.push(s.p.clone().addScaledVector(s.nor, lat));
      });
    });
    [0.45].forEach(function (t) {
      itemSpots.push(shortcut.curve.getPoint(t));
    });
  }

  // Nearest centreline sample to a position, searching around a hint index
  // so karts cannot teleport their progress across the infield.
  function nearest(pos, hint) {
    var best = -1, bestD = 1e18;
    for (var k = -36; k <= 46; k++) {
      var i = ((hint + k) % N + N) % N;
      var dx = samples[i].p.x - pos.x, dz = samples[i].p.z - pos.z;
      var d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = i; }
    }
    var s = samples[best];
    var rel = pos.clone().sub(s.p);
    return {
      idx: best,
      lateral: rel.dot(s.nor),
      along: rel.dot(s.tan),
      dist: Math.sqrt(bestD)
    };
  }

  // Distance to the shortcut causeway and the fraction along it.
  function shortcutInfo(pos) {
    var best = 1e18, bestI = 0;
    for (var i = 0; i < shortcut.pts.length; i++) {
      var dx = shortcut.pts[i].x - pos.x, dz = shortcut.pts[i].z - pos.z;
      var d = dx * dx + dz * dz;
      if (d < best) { best = d; bestI = i; }
    }
    return { dist: Math.sqrt(best), t: bestI / (shortcut.pts.length - 1) };
  }

  function pointAt(progress, lateral) {
    var idx = ((Math.floor(progress) % N) + N) % N;
    var s = samples[idx];
    return {
      pos: s.p.clone().addScaledVector(s.nor, lateral || 0),
      heading: headingOf(s.tan),
      sample: s
    };
  }

  function animate(time) {
    auroraMats.forEach(function (m) { m.uniforms.uTime.value = time; });
    if (starMat) starMat.opacity = 0.85 + Math.sin(time * 2.1) * 0.15;
    if (waterMat) waterMat.color.setHSL(0.54, 0.78, 0.26 + Math.sin(time * 0.8) * 0.03);
  }

  function build(scene) {
    buildSamples();
    buildSky(scene);
    buildGround(scene);
    buildRoad(scene);
    buildScenery(scene);
    planItemSpots();
  }

  return {
    build: build,
    animate: animate,
    nearest: nearest,
    shortcutInfo: shortcutInfo,
    pointAt: pointAt,
    gridPose: gridPose,
    headingOf: headingOf,
    get N() { return N; },
    get HALF() { return HALF; },
    get samples() { return samples; },
    get length() { return length; },
    get shortcut() { return shortcut; },
    get boostPads() { return boostPads; },
    get itemSpots() { return itemSpots; },
    startLights: []
  };
})();
