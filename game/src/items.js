// Aurora Drift — item boxes and the five pickups: Turbo Star (boost),
// Aurora Peel (slippery trap), Bubble Shield, Comet (invincible + fast)
// and Seeker Orb (homing shot at the kart ahead). Effects are applied via
// hooks the race module provides: spin(racer), boost(racer, secs, power).
window.AD = window.AD || {};

AD.items = (function () {
  var TYPES = {
    turbo:  { icon: '🚀', label: 'TURBO STAR' },
    peel:   { icon: '🍌', label: 'AURORA PEEL' },
    shield: { icon: '🫧', label: 'BUBBLE SHIELD' },
    comet:  { icon: '⭐', label: 'COMET STAR' },
    seeker: { icon: '🔮', label: 'SEEKER ORB' }
  };
  var boxes = [];        // {mesh, pos, timer}
  var peels = [];        // {mesh, pos, owner, age}
  var orbs = [];         // {mesh, target, owner, vel, age}
  var sceneRef = null, hooks = null;

  function boxTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    var grad = g.createLinearGradient(0, 0, 128, 128);
    grad.addColorStop(0, '#22d3ee'); grad.addColorStop(0.55, '#818cf8');
    grad.addColorStop(1, '#e879f9');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 7;
    g.strokeRect(7, 7, 114, 114);
    g.fillStyle = '#ffffff';
    g.font = '900 82px Trebuchet MS, Verdana, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 6; g.shadowOffsetY = 4;
    g.fillText('?', 64, 70);
    return new THREE.CanvasTexture(c);
  }

  function build(scene, raceHooks) {
    sceneRef = scene;
    hooks = raceHooks;
    var tex = boxTexture();
    AD.track.itemSpots.forEach(function (pos) {
      var mesh = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.9, 1.9),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.96 }));
      mesh.position.copy(pos).setY(1.55);
      scene.add(mesh);
      var glow = new THREE.Mesh(new THREE.SphereGeometry(1.9, 14, 10),
        new THREE.MeshBasicMaterial({
          color: 0x67e8f9, transparent: true, opacity: 0.16, depthWrite: false
        }));
      glow.position.copy(mesh.position);
      scene.add(glow);
      boxes.push({ mesh: mesh, glow: glow, pos: pos.clone(), timer: 0, phase: Math.random() * 6 });
    });
  }

  // Comeback weighting: leaders mostly get defence, trailers get speed.
  function rollItem(place) {
    var r = Math.random();
    if (place <= 2) return r < 0.34 ? 'peel' : r < 0.62 ? 'shield' : r < 0.86 ? 'turbo' : 'seeker';
    if (place <= 5) return r < 0.3 ? 'turbo' : r < 0.52 ? 'seeker' : r < 0.72 ? 'shield'
      : r < 0.88 ? 'peel' : 'comet';
    return r < 0.34 ? 'turbo' : r < 0.58 ? 'comet' : r < 0.8 ? 'seeker' : 'shield';
  }

  function peelMesh() {
    var g = new THREE.Group();
    var yellow = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
    for (var i = 0; i < 4; i++) {
      var seg = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.15, 8), yellow);
      var a = i / 4 * Math.PI * 2;
      seg.position.set(Math.cos(a) * 0.42, 0.42, Math.sin(a) * 0.42);
      seg.rotation.z = Math.cos(a) * 0.85;
      seg.rotation.x = -Math.sin(a) * 0.85;
      seg.castShadow = true;
      g.add(seg);
    }
    var core = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8),
      new THREE.MeshLambertMaterial({ color: 0xfde68a }));
    core.position.y = 0.3;
    g.add(core);
    return g;
  }

  function dropPeel(racer) {
    var back = new THREE.Vector3(Math.sin(racer.heading), 0, Math.cos(racer.heading));
    var pos = racer.pos.clone().addScaledVector(back, -3.4);
    var mesh = peelMesh();
    mesh.position.copy(pos);
    sceneRef.add(mesh);
    peels.push({ mesh: mesh, pos: pos, owner: racer, age: 0 });
    if (peels.length > 14) {
      var old = peels.shift();
      sceneRef.remove(old.mesh);
    }
  }

  function launchSeeker(racer, racers) {
    var ahead = null, bestGap = 1e9;
    racers.forEach(function (other) {
      if (other === racer || other.finished) return;
      var gap = other.totalProgress - racer.totalProgress;
      if (gap > 2 && gap < bestGap) { bestGap = gap; ahead = other; }
    });
    var mesh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xe879f9 }));
    var halo = new THREE.Mesh(new THREE.SphereGeometry(1.0, 14, 10),
      new THREE.MeshBasicMaterial({
        color: 0xf0abfc, transparent: true, opacity: 0.35, depthWrite: false
      }));
    mesh.add(halo);
    var fwd = new THREE.Vector3(Math.sin(racer.heading), 0, Math.cos(racer.heading));
    mesh.position.copy(racer.pos).addScaledVector(fwd, 3).setY(1.1);
    sceneRef.add(mesh);
    orbs.push({
      mesh: mesh, target: ahead, owner: racer,
      vel: fwd.multiplyScalar(34), age: 0
    });
  }

  // Fire the racer's held item. Returns the type used, or null.
  function useItem(racer, racers) {
    var type = racer.item;
    if (!type) return null;
    racer.item = null;
    if (type === 'turbo') hooks.boost(racer, 2.1, 15);
    else if (type === 'peel') dropPeel(racer);
    else if (type === 'shield') racer.shieldTime = 9;
    else if (type === 'comet') { racer.starTime = 6.5; hooks.boost(racer, 6.5, 9); }
    else if (type === 'seeker') launchSeeker(racer, racers);
    return type;
  }

  function hitRacer(victim, source) {
    if (victim.starTime > 0) return false;
    if (victim.shieldTime > 0) {
      victim.shieldTime = 0;
      hooks.shieldPop(victim);
      return false;
    }
    hooks.spin(victim, source);
    return true;
  }

  function update(dt, time, racers) {
    boxes.forEach(function (box) {
      if (box.timer > 0) {
        box.timer -= dt;
        box.mesh.visible = box.glow.visible = box.timer <= 0;
        return;
      }
      box.mesh.rotation.y = time * 2.2 + box.phase;
      box.mesh.rotation.x = Math.sin(time * 1.7 + box.phase) * 0.35;
      box.mesh.position.y = 1.55 + Math.sin(time * 2.6 + box.phase) * 0.28;
      box.glow.position.y = box.mesh.position.y;
      racers.forEach(function (racer) {
        if (racer.item || racer.finished) return;
        if (racer.pos.distanceTo(box.pos) < 2.5) {
          racer.item = rollItem(racer.place);
          box.timer = 5;
          box.mesh.visible = box.glow.visible = false;
          hooks.pickedUp(racer);
        }
      });
    });

    for (var i = peels.length - 1; i >= 0; i--) {
      var peel = peels[i];
      peel.age += dt;
      peel.mesh.rotation.y += dt * 1.4;
      var consumed = false;
      racers.forEach(function (racer) {
        if (consumed || racer.finished) return;
        if (racer === peel.owner && peel.age < 1.2) return;
        if (racer.pos.distanceTo(peel.pos) < 1.9) {
          consumed = true;
          hitRacer(racer, 'peel');
        }
      });
      if (consumed || peel.age > 45) {
        sceneRef.remove(peel.mesh);
        peels.splice(i, 1);
      }
    }

    for (var j = orbs.length - 1; j >= 0; j--) {
      var orb = orbs[j];
      orb.age += dt;
      var dead = orb.age > 9;
      if (orb.target && !orb.target.finished) {
        var want = orb.target.pos.clone().setY(1.1).sub(orb.mesh.position);
        var dist = want.length();
        want.normalize().multiplyScalar(40);
        orb.vel.lerp(want, Math.min(1, dt * 3.2));
        if (dist < 2.3) {
          hitRacer(orb.target, 'seeker');
          dead = true;
        }
      }
      orb.mesh.position.addScaledVector(orb.vel, dt);
      orb.mesh.position.y = 1.1 + Math.sin(time * 9 + j) * 0.15;
      var s = 1 + Math.sin(time * 14) * 0.16;
      orb.mesh.scale.setScalar(s);
      if (dead) {
        sceneRef.remove(orb.mesh);
        orbs.splice(j, 1);
      }
    }
  }

  function reset() {
    peels.forEach(function (p) { sceneRef.remove(p.mesh); });
    orbs.forEach(function (o) { sceneRef.remove(o.mesh); });
    peels = []; orbs = [];
    boxes.forEach(function (b) {
      b.timer = 0; b.mesh.visible = b.glow.visible = true;
    });
  }

  return {
    build: build, update: update, useItem: useItem, reset: reset,
    hitRacer: hitRacer, TYPES: TYPES,
    get boxes() { return boxes; }
  };
})();
