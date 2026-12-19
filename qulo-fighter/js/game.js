/* QULO FIGHTER '96 — Piazzale Qulo Edition
 * Architettura basata sulle skill della repo:
 * - game-feel: hit-stop a livelli, trauma camera shake in tempo reale, squash/stretch, spark & flash
 * - input-systems: codici fisici (event.code), action buffer in game-time, supporto gamepad con deadzone radiale
 * - Multiplayer 1v1 online: WebRTC P2P via PeerJS (host autorevole 60Hz + input stream dal guest)
 */
(function () {
  'use strict';

  const W = 960;
  const H = 540;
  const STAGE_W = 1280;
  const GROUND_Y = 478;
  const GRAVITY = 2150;
  const FIXED_DT = 1 / 60;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  // --- ASSETS ---
  const imgArena = new Image();
  if (window.QF && QF.ARENA_SRC) imgArena.src = QF.ARENA_SRC;
  const imgHeads = { verde: new Image(), rosso: new Image() };
  if (window.QF && QF.HEAD_SRC) {
    imgHeads.verde.src = QF.HEAD_SRC.verde;
    imgHeads.rosso.src = QF.HEAD_SRC.rosso;
  }

  // --- FIGHTER ROSTER (Prototipo: i due Capitani) ---
  const ROSTER = {
    verde: {
      id: 'verde',
      name: 'CAP. FAUNI',
      team: 'FAUNI FACETI',
      jersey: '#22b14c',
      jerseyDark: '#136b2c',
      accent: '#ffd43b',
      shorts: '#1c1f24',
      skin: '#e0a97e',
      specialName: 'ONDA DEL FAUNO',
      projColor: '#4cff7a',
      projCore: '#eaffb0',
      hasChain: true
    },
    rosso: {
      id: 'rosso',
      name: 'CAP. CALONNO',
      team: 'PADRE CALONNO',
      jersey: '#a81c2b',
      jerseyDark: '#630e17',
      accent: '#ffffff',
      shorts: '#1b1b22',
      skin: '#dfa67c',
      specialName: 'CROCE CALONNO',
      projColor: '#ffbf2e',
      projCore: '#fff7cc',
      hasChain: false
    }
  };

  // --- OPTIONS / ACCESSIBILITY (game-feel) ---
  const opts = { audio: true, crt: true, shake: true, touch: false };

  // --- WEB AUDIO 90s ARCADE SYNTH ---
  let audioCtx = null;
  function ensureAudio() {
    if (!opts.audio) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }
  function playSfx(type) {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;
    const g = ac.createGain();
    g.connect(ac.destination);

    if (type === 'punch' || type === 'kick' || type === 'ko') {
      const osc = ac.createOscillator();
      osc.type = type === 'ko' ? 'sawtooth' : 'triangle';
      const f0 = type === 'punch' ? 210 : type === 'kick' ? 145 : 110;
      const dur = type === 'ko' ? 0.36 : 0.12;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + dur);
      g.gain.setValueAtTime(type === 'ko' ? 0.32 : 0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      osc.start(now);
      osc.stop(now + dur);

      // Noise snap
      const buf = ac.createBuffer(1, ac.sampleRate * 0.08, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const noise = ac.createBufferSource();
      noise.buffer = buf;
      const ng = ac.createGain();
      ng.gain.setValueAtTime(type === 'ko' ? 0.28 : 0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      noise.connect(ng); ng.connect(ac.destination);
      noise.start(now);
    } else if (type === 'block') {
      const osc = ac.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.07);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(g); osc.start(now); osc.stop(now + 0.07);
    } else if (type === 'special') {
      const osc = ac.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.28);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g); osc.start(now); osc.stop(now + 0.28);
    } else if (type === 'jump') {
      const osc = ac.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.11);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g); osc.start(now); osc.stop(now + 0.11);
    } else if (type === 'fight' || type === 'round') {
      const notes = type === 'fight' ? [392, 523.25, 659.25] : [330, 440];
      notes.forEach((f, idx) => {
        const osc = ac.createOscillator();
        osc.type = 'square';
        const gn = ac.createGain();
        const t0 = now + idx * 0.07;
        osc.frequency.setValueAtTime(f, t0);
        gn.gain.setValueAtTime(0.12, t0);
        gn.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
        osc.connect(gn); gn.connect(ac.destination);
        osc.start(t0); osc.stop(t0 + 0.18);
      });
    }
  }

  // --- INPUT SYSTEM (physical codes + game-time action buffer + gamepad + touch) ---
  const keys = Object.create(null);
  const touchState = { left: false, right: false, up: false, down: false, punch: false, kick: false, special: false };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      if (document.activeElement.tagName !== 'INPUT') e.preventDefault();
    }
    keys[e.code] = true;
    ensureAudio();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  function readGamepad(index) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads[index];
    if (!gp) return null;
    const ax = gp.axes[0] || 0;
    const ay = gp.axes[1] || 0;
    const mag = Math.hypot(ax, ay);
    const dead = 0.22;
    const nx = mag > dead ? ax : 0;
    const ny = mag > dead ? ay : 0;
    return {
      left: nx < -0.35 || (gp.buttons[14] && gp.buttons[14].pressed),
      right: nx > 0.35 || (gp.buttons[15] && gp.buttons[15].pressed),
      up: ny < -0.45 || (gp.buttons[12] && gp.buttons[12].pressed),
      down: ny > 0.45 || (gp.buttons[13] && gp.buttons[13].pressed),
      punch: !!(gp.buttons[2] && gp.buttons[2].pressed) || !!(gp.buttons[0] && gp.buttons[0].pressed),
      kick: !!(gp.buttons[1] && gp.buttons[1].pressed) || !!(gp.buttons[3] && gp.buttons[3].pressed),
      special: !!(gp.buttons[5] && gp.buttons[5].pressed) || !!(gp.buttons[7] && gp.buttons[7].pressed)
    };
  }

  function readLocalInput(slot, sharedSinglePlayer) {
    const inp = { left: false, right: false, up: false, down: false, punch: false, kick: false, special: false };
    if (slot === 0 || sharedSinglePlayer) {
      inp.left = !!(keys.KeyA || touchState.left);
      inp.right = !!(keys.KeyD || touchState.right);
      inp.up = !!(keys.KeyW || touchState.up);
      inp.down = !!(keys.KeyS || touchState.down);
      inp.punch = !!(keys.KeyF || touchState.punch);
      inp.kick = !!(keys.KeyG || touchState.kick);
      inp.special = !!(keys.KeyH || touchState.special);
    }
    if (slot === 1 || sharedSinglePlayer) {
      inp.left = inp.left || !!keys.ArrowLeft;
      inp.right = inp.right || !!keys.ArrowRight;
      inp.up = inp.up || !!keys.ArrowUp;
      inp.down = inp.down || !!keys.ArrowDown;
      inp.punch = inp.punch || !!keys.KeyJ || !!keys.Numpad1;
      inp.kick = inp.kick || !!keys.KeyK || !!keys.Numpad2;
      inp.special = inp.special || !!keys.KeyL || !!keys.Numpad3;
    }
    const gp = readGamepad(sharedSinglePlayer ? 0 : slot);
    if (gp) {
      for (const k in inp) inp[k] = inp[k] || gp[k];
    }
    return inp;
  }

  function packInput(i) {
    return (i.left ? 1 : 0) | (i.right ? 2 : 0) | (i.up ? 4 : 0) | (i.down ? 8 : 0) |
           (i.punch ? 16 : 0) | (i.kick ? 32 : 0) | (i.special ? 64 : 0);
  }
  function unpackInput(m) {
    return {
      left: !!(m & 1), right: !!(m & 2), up: !!(m & 4), down: !!(m & 8),
      punch: !!(m & 16), kick: !!(m & 32), special: !!(m & 64)
    };
  }

  // --- MOVE DATA (Street Fighter '90s frame timings in seconds) ---
  const MOVES = {
    punch:    { startup: 0.07, active: 0.08, recovery: 0.14, dmg: 7,  chip: 0, reach: 82,  hitY: -102, kb: 210, stun: 0.22, tier: 'medium', meter: 10 },
    kick:     { startup: 0.13, active: 0.10, recovery: 0.22, dmg: 12, chip: 1, reach: 104, hitY: -78,  kb: 340, stun: 0.30, tier: 'medium', meter: 15 },
    uppercut: { startup: 0.08, active: 0.13, recovery: 0.28, dmg: 14, chip: 2, reach: 76,  hitY: -125, kb: 290, launch: -440, stun: 0.38, tier: 'large', meter: 16 },
    special:  { startup: 0.18, active: 0.06, recovery: 0.26, dmg: 15, chip: 3, cost: 30,   tier: 'large' }
  };

  // --- GAME STATE ---
  let mode = 'menu'; // 'menu' | 'cpu' | '2p' | 'net-host' | 'net-guest'
  let gameTime = 0;
  let roundNum = 1;
  let roundTimer = 99;
  let roundPhase = 'intro'; // 'intro' | 'fight' | 'ko' | 'over'
  let phaseTimer = 0;
  let bannerText = '';
  let bannerSub = '';
  let cameraX = (STAGE_W - W) / 2;

  // Game-feel: trauma shake & hit-stop (real-time decoupled)
  let hitStopUntil = 0;
  let trauma = 0;
  let shakeClock = 0;
  let lastRealMs = performance.now();

  let fighters = [];
  let projectiles = [];
  let particles = [];
  let popups = [];

  function createFighter(slot, rosterKey, x, facing) {
    return {
      slot,
      rosterKey,
      cfg: ROSTER[rosterKey],
      x, y: GROUND_Y,
      vx: 0, vy: 0,
      facing, // 1 right, -1 left
      hp: 100,
      trailHp: 100,
      meter: 50,
      rounds: 0,
      state: 'idle', // idle, walk, crouch, jump, attack, block, hitstun, ko, victory
      stateTime: 0,
      moveName: null,
      moveHitDone: false,
      flashTimer: 0,
      squashX: 1, squashY: 1,
      comboCount: 0,
      comboTimer: 0,
      prevInput: { left: false, right: false, up: false, down: false, punch: false, kick: false, special: false },
      buffer: {}, // action -> gameTime
      dirHistory: [], // for Hadouken motion
      aiTimer: 0,
      aiAction: null
    };
  }

  function resetMatch(newMode) {
    mode = newMode;
    roundNum = 1;
    fighters = [
      createFighter(0, 'verde', STAGE_W / 2 - 190, 1),
      createFighter(1, 'rosso', STAGE_W / 2 + 190, -1)
    ];
    startRound();
  }

  function startRound() {
    roundTimer = 99;
    roundPhase = 'intro';
    phaseTimer = 1.65;
    projectiles = [];
    particles = [];
    popups = [];
    hitStopUntil = 0;

    fighters.forEach((f, idx) => {
      f.x = STAGE_W / 2 + (idx === 0 ? -190 : 190);
      f.y = GROUND_Y;
      f.vx = 0; f.vy = 0;
      f.facing = idx === 0 ? 1 : -1;
      f.hp = 100; f.trailHp = 100;
      f.meter = Math.min(100, f.meter + 25);
      f.state = 'idle'; f.stateTime = 0;
      f.moveName = null; f.moveHitDone = false;
      f.flashTimer = 0; f.squashX = 1; f.squashY = 1;
      f.comboCount = 0; f.comboTimer = 0;
      f.buffer = {};
    });

    bannerText = 'ROUND ' + roundNum;
    bannerSub = 'STAGE: PIAZZALE QULO — CATANIA';
    playSfx('round');
    emitNetEvent('round', { roundNum });
  }

  // --- VFX & FEEDBACK HELPERS (game-feel skill) ---
  function addTrauma(amt) {
    if (!opts.shake) return;
    trauma = Math.min(1, trauma + amt);
  }
  function triggerHitStop(sec) {
    const now = performance.now();
    hitStopUntil = Math.max(hitStopUntil, now + sec * 1000);
  }
  function spawnSparks(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.85) * speed;
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        life: 0.22 + Math.random() * 0.18,
        maxLife: 0.4,
        size: 3 + Math.random() * 5,
        color
      });
    }
  }
  function spawnDust(x, y, count) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 34,
        y: y - 4,
        vx: (Math.random() - 0.5) * 90,
        vy: -20 - Math.random() * 65,
        life: 0.35, maxLife: 0.35,
        size: 6 + Math.random() * 6,
        color: 'rgba(215, 205, 185, 0.72)'
      });
    }
  }
  function spawnPopup(x, y, text, color) {
    popups.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
  }

  function applyHitFeedback(tier, x, y, blocked, isKo) {
    if (isKo) {
      addTrauma(0.95);
      triggerHitStop(0.22);
      spawnSparks(x, y, '#ffdd33', 28, 380);
      spawnSparks(x, y, '#ff4422', 16, 260);
      playSfx('ko');
      return;
    }
    if (blocked) {
      addTrauma(0.18);
      triggerHitStop(0.035);
      spawnSparks(x, y, '#55d8ff', 10, 210);
      playSfx('block');
    } else if (tier === 'large') {
      addTrauma(0.72);
      triggerHitStop(0.105);
      spawnSparks(x, y, '#ffe047', 20, 320);
      spawnSparks(x, y, '#ff5924', 10, 220);
      playSfx('kick');
    } else {
      addTrauma(0.36);
      triggerHitStop(0.05);
      spawnSparks(x, y, '#ffeb55', 11, 240);
      playSfx('punch');
    }
  }

  // --- SIMPLE SMART CPU AI (FSM) ---
  function computeCpuInput(ai, foe, dt) {
    const inp = { left: false, right: false, up: false, down: false, punch: false, kick: false, special: false };
    const dist = Math.abs(foe.x - ai.x);
    const towardLeft = foe.x < ai.x;

    // React to incoming projectile
    const incomingProj = projectiles.find(p => p.owner !== ai.slot && Math.abs(p.x - ai.x) < 170 && Math.sign(p.vx) === Math.sign(ai.x - p.x));
    if (incomingProj && ai.y >= GROUND_Y - 2) {
      if (Math.random() < 0.65) { inp.up = true; return inp; }
      if (towardLeft) inp.right = true; else inp.left = true;
      return inp;
    }

    // Block when foe attacks close
    if (foe.state === 'attack' && dist < 135 && Math.random() < 0.55) {
      if (towardLeft) inp.right = true; else inp.left = true;
      return inp;
    }

    ai.aiTimer -= dt;
    if (ai.aiTimer <= 0) {
      ai.aiTimer = 0.16 + Math.random() * 0.26;
      const r = Math.random();
      if (dist > 260) {
        if (ai.meter >= 30 && r < 0.34) ai.aiAction = 'special';
        else ai.aiAction = r < 0.85 ? 'approach' : 'jump_in';
      } else if (dist > 110) {
        if (r < 0.42) ai.aiAction = 'approach';
        else if (r < 0.68) ai.aiAction = 'kick';
        else if (r < 0.84) ai.aiAction = 'retreat';
        else ai.aiAction = 'special';
      } else {
        if (r < 0.42) ai.aiAction = 'punch';
        else if (r < 0.68) ai.aiAction = 'kick';
        else if (r < 0.82) ai.aiAction = 'uppercut';
        else ai.aiAction = 'retreat';
      }
    }

    if (ai.aiAction === 'approach') { if (towardLeft) inp.left = true; else inp.right = true; }
    else if (ai.aiAction === 'retreat') { if (towardLeft) inp.right = true; else inp.left = true; }
    else if (ai.aiAction === 'jump_in') { inp.up = true; if (towardLeft) inp.left = true; else inp.right = true; ai.aiAction = 'approach'; }
    else if (ai.aiAction === 'punch') { inp.punch = true; ai.aiAction = null; }
    else if (ai.aiAction === 'kick') { inp.kick = true; ai.aiAction = null; }
    else if (ai.aiAction === 'uppercut') { inp.down = true; inp.punch = true; ai.aiAction = null; }
    else if (ai.aiAction === 'special') { inp.special = true; ai.aiAction = null; }

    return inp;
  }

  // --- BUFFERING HELPERS ---
  const BUFFER_WINDOW = 0.14;
  function feedBuffer(f, inp) {
    for (const act of ['punch', 'kick', 'special', 'up']) {
      if (inp[act] && !f.prevInput[act]) {
        f.buffer[act] = gameTime;
      }
    }
    // Track quarter-circle forward (Down -> Forward + Punch = Special)
    const fwd = f.facing === 1 ? inp.right : inp.left;
    if (inp.down) f.dirHistory.push({ d: 'D', t: gameTime });
    else if (fwd) f.dirHistory.push({ d: 'F', t: gameTime });
    while (f.dirHistory.length > 0 && gameTime - f.dirHistory[0].t > 0.25) f.dirHistory.shift();

    if (inp.punch && !f.prevInput.punch) {
      const hasD = f.dirHistory.some(h => h.d === 'D');
      const hasF = f.dirHistory.some(h => h.d === 'F');
      if (hasD && hasF) {
        f.buffer.special = gameTime;
        f.dirHistory.length = 0;
      }
    }
    f.prevInput = { ...inp };
  }

  function consumeBuffer(f, act) {
    if (f.buffer[act] !== undefined && gameTime - f.buffer[act] <= BUFFER_WINDOW) {
      delete f.buffer[act];
      return true;
    }
    return false;
  }

  // --- FIGHTER UPDATE ---
  function updateFighter(f, foe, inp, dt) {
    f.stateTime += dt;
    if (f.flashTimer > 0) f.flashTimer = Math.max(0, f.flashTimer - dt);
    if (f.comboTimer > 0) {
      f.comboTimer -= dt;
      if (f.comboTimer <= 0) f.comboCount = 0;
    }
    // Health trail drain
    if (f.trailHp > f.hp) f.trailHp = Math.max(f.hp, f.trailHp - 32 * dt);
    // Squash & stretch recovery
    f.squashX += (1 - f.squashX) * Math.min(1, dt * 14);
    f.squashY += (1 - f.squashY) * Math.min(1, dt * 14);

    if (roundPhase !== 'fight') {
      applyPhysics(f, dt);
      return;
    }

    feedBuffer(f, inp);

    // Passive meter gain
    f.meter = Math.min(100, f.meter + 3.2 * dt);

    // Auto-face opponent when grounded & neutral
    const onGround = f.y >= GROUND_Y - 0.5;
    if (onGround && (f.state === 'idle' || f.state === 'walk' || f.state === 'crouch')) {
      f.facing = foe.x >= f.x ? 1 : -1;
    }

    if (f.state === 'ko' || f.state === 'victory') {
      applyPhysics(f, dt);
      return;
    }

    if (f.state === 'hitstun' || f.state === 'block') {
      f.vx *= Math.pow(0.06, dt);
      if (f.stateTime <= 0) {
        f.state = onGround ? 'idle' : 'jump';
      }
      applyPhysics(f, dt);
      return;
    }

    if (f.state === 'attack') {
      const m = MOVES[f.moveName];
      const total = m.startup + m.active + m.recovery;
      if (onGround) f.vx *= Math.pow(0.02, dt);

      // Projectile spawn on special
      if (f.moveName === 'special' && !f.moveHitDone && f.stateTime >= m.startup) {
        f.moveHitDone = true;
        projectiles.push({
          owner: f.slot,
          x: f.x + f.facing * 54,
          y: f.y - 98,
          vx: f.facing * 590,
          color: f.cfg.projColor,
          core: f.cfg.projCore,
          dmg: m.dmg,
          chip: m.chip,
          life: 2.2,
          isCross: f.rosterKey === 'rosso'
        });
        playSfx('special');
        emitNetEvent('special', { slot: f.slot });
      }
      // Melee hitbox check
      else if (f.moveName !== 'special' && !f.moveHitDone &&
               f.stateTime >= m.startup && f.stateTime <= m.startup + m.active) {
        const hitX = f.x + f.facing * (m.reach * 0.65);
        const hitY = f.y + m.hitY;
        const foeCenterY = foe.y - (foe.state === 'crouch' ? 58 : 88);
        if (Math.abs(hitX - foe.x) < m.reach * 0.55 + 26 && Math.abs(hitY - foeCenterY) < 62) {
          f.moveHitDone = true;
          resolveHit(f, foe, m, (hitX + foe.x) / 2, hitY);
        }
      }

      if (f.stateTime >= total) {
        f.state = onGround ? 'idle' : 'jump';
        f.moveName = null;
      }
      applyPhysics(f, dt);
      return;
    }

    // Neutral states: check buffered attacks first
    if (consumeBuffer(f, 'special') && f.meter >= MOVES.special.cost && onGround) {
      f.meter -= MOVES.special.cost;
      startAttack(f, 'special');
    } else if (consumeBuffer(f, 'punch')) {
      startAttack(f, inp.down && onGround ? 'uppercut' : 'punch');
    } else if (consumeBuffer(f, 'kick')) {
      startAttack(f, 'kick');
    } else if (onGround) {
      if (consumeBuffer(f, 'up')) {
        f.vy = -790;
        f.vx = (inp.right ? 1 : inp.left ? -1 : 0) * 285;
        f.state = 'jump';
        f.stateTime = 0;
        f.squashX = 0.82; f.squashY = 1.24;
        spawnDust(f.x, GROUND_Y, 6);
        playSfx('jump');
      } else if (inp.down) {
        f.state = 'crouch';
        f.vx = 0;
      } else if (inp.left !== inp.right) {
        const dir = inp.right ? 1 : -1;
        const walkingBack = dir !== f.facing;
        f.vx = dir * (walkingBack ? 245 : 310);
        f.state = 'walk';
      } else {
        f.vx = 0;
        f.state = 'idle';
      }
    }

    applyPhysics(f, dt);
  }

  function startAttack(f, moveName) {
    f.state = 'attack';
    f.stateTime = 0;
    f.moveName = moveName;
    f.moveHitDone = false;
    if (moveName === 'uppercut') {
      f.vy = -440;
      f.vx = f.facing * 120;
    }
  }

  function applyPhysics(f, dt) {
    const wasAir = f.y < GROUND_Y - 0.5;
    f.vy += GRAVITY * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;

    if (f.y >= GROUND_Y) {
      f.y = GROUND_Y;
      f.vy = 0;
      if (wasAir) {
        f.squashX = 1.22; f.squashY = 0.82;
        spawnDust(f.x, GROUND_Y, 7);
        if (f.state === 'jump') f.state = 'idle';
      }
    }
    // Stage & camera bounds
    f.x = Math.max(70, Math.min(STAGE_W - 70, f.x));
  }

  function isBlocking(defender, attackerX) {
    if (defender.state === 'attack' || defender.state === 'hitstun' || defender.state === 'ko' || defender.y < GROUND_Y - 2) {
      return false;
    }
    const holdingBack = (attackerX > defender.x && defender.prevInput.left) ||
                        (attackerX < defender.x && defender.prevInput.right);
    return holdingBack;
  }

  function resolveHit(attacker, defender, move, hx, hy) {
    const blocked = isBlocking(defender, attacker.x);
    const dmg = blocked ? (move.chip || 0) : move.dmg;
    defender.hp = Math.max(0, defender.hp - dmg);
    attacker.meter = Math.min(100, attacker.meter + (blocked ? 5 : (move.meter || 10)));
    defender.meter = Math.min(100, defender.meter + (blocked ? 4 : 8));

    const pushDir = defender.x >= attacker.x ? 1 : -1;
    defender.vx = pushDir * (blocked ? (move.kb || 200) * 0.55 : (move.kb || 240));

    if (defender.hp <= 0) {
      defender.state = 'ko';
      defender.vy = -420;
      defender.vx = pushDir * 320;
      defender.flashTimer = 0.25;
      applyHitFeedback('large', hx, hy, false, true);
      emitNetEvent('hit', { tier: 'large', hx, hy, blocked: false, isKo: true });
      endRound(attacker.slot);
      return;
    }

    if (blocked) {
      defender.state = 'block';
      defender.stateTime = -0.16;
      spawnPopup(hx, hy - 22, 'PARATA!', '#66e0ff');
      applyHitFeedback(move.tier, hx, hy, true, false);
      emitNetEvent('hit', { tier: move.tier, hx, hy, blocked: true, isKo: false });
    } else {
      defender.state = 'hitstun';
      defender.stateTime = -(move.stun || 0.25);
      defender.flashTimer = 0.14;
      if (move.launch) defender.vy = move.launch;
      attacker.comboCount += 1;
      attacker.comboTimer = 1.1;
      if (attacker.comboCount >= 2) {
        spawnPopup(attacker.x, attacker.y - 165, attacker.comboCount + ' HITS!', '#ffcc00');
      }
      applyHitFeedback(move.tier, hx, hy, false, false);
      emitNetEvent('hit', { tier: move.tier, hx, hy, blocked: false, isKo: false });
    }
  }

  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.x += p.vx * dt;
      p.life -= dt;

      // Trail particle
      if (Math.random() < 0.65) {
        particles.push({
          x: p.x, y: p.y + (Math.random() - 0.5) * 14,
          vx: -p.vx * 0.15, vy: (Math.random() - 0.5) * 30,
          life: 0.18, maxLife: 0.18, size: 5, color: p.color
        });
      }

      // Projectile clash
      let removed = false;
      for (let j = i - 1; j >= 0; j--) {
        const q = projectiles[j];
        if (q.owner !== p.owner && Math.abs(p.x - q.x) < 34 && Math.abs(p.y - q.y) < 34) {
          spawnSparks((p.x + q.x) / 2, p.y, '#ffffff', 16, 260);
          playSfx('block');
          projectiles.splice(i, 1);
          projectiles.splice(j, 1);
          i--;
          removed = true;
          break;
        }
      }
      if (removed) continue;

      // Hit opponent
      const foe = fighters[1 - p.owner];
      const foeCenterY = foe.y - (foe.state === 'crouch' ? 56 : 88);
      if (roundPhase === 'fight' && Math.abs(p.x - foe.x) < 38 && Math.abs(p.y - foeCenterY) < 58) {
        resolveHit(fighters[p.owner], foe, { dmg: p.dmg, chip: p.chip, kb: 320, stun: 0.3, tier: 'large', meter: 6 }, p.x, p.y);
        projectiles.splice(i, 1);
        continue;
      }

      if (p.life <= 0 || p.x < 0 || p.x > STAGE_W) projectiles.splice(i, 1);
    }
  }

  function endRound(winnerSlot) {
    roundPhase = 'ko';
    phaseTimer = 2.6;
    if (winnerSlot >= 0) {
      fighters[winnerSlot].rounds += 1;
      fighters[winnerSlot].state = 'victory';
      bannerText = 'K.O.!';
      bannerSub = fighters[winnerSlot].cfg.name + ' VINCE IL ROUND!';
    } else {
      bannerText = 'TIME OVER!';
      bannerSub = 'PAREGGIO!';
    }
  }

  // --- SIMULATION STEP (Host / Local) ---
  let remoteGuestMask = 0;

  function stepSimulation(dt) {
    gameTime += dt;

    // Update particles & popups
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.y -= 36 * dt; p.life -= dt;
      if (p.life <= 0) popups.splice(i, 1);
    }

    if (mode === 'menu' || fighters.length < 2) return;

    // Round phase timer
    if (roundPhase === 'intro') {
      phaseTimer -= dt;
      if (phaseTimer <= 0.45 && bannerText !== 'FIGHT!') {
        bannerText = 'FIGHT!';
        bannerSub = '';
        playSfx('fight');
      }
      if (phaseTimer <= 0) {
        roundPhase = 'fight';
        bannerText = '';
      }
    } else if (roundPhase === 'fight') {
      roundTimer = Math.max(0, roundTimer - dt);
      if (roundTimer <= 0) {
        const w = fighters[0].hp > fighters[1].hp ? 0 : fighters[1].hp > fighters[0].hp ? 1 : -1;
        endRound(w);
      }
    } else if (roundPhase === 'ko') {
      phaseTimer -= dt;
      if (phaseTimer <= 0) {
        if (fighters[0].rounds >= 2 || fighters[1].rounds >= 2) {
          roundPhase = 'over';
          showEndScreen();
        } else {
          roundNum += 1;
          startRound();
        }
      }
    }

    // Read inputs per mode
    let in0, in1;
    if (mode === 'cpu') {
      in0 = readLocalInput(0, true);
      in1 = computeCpuInput(fighters[1], fighters[0], dt);
    } else if (mode === '2p') {
      in0 = readLocalInput(0, false);
      in1 = readLocalInput(1, false);
    } else if (mode === 'net-host') {
      in0 = readLocalInput(0, true);
      in1 = unpackInput(remoteGuestMask);
    }

    updateFighter(fighters[0], fighters[1], in0, dt);
    updateFighter(fighters[1], fighters[0], in1, dt);
    updateProjectiles(dt);

    // Pushbox separation (no overlapping fighters)
    const dx = fighters[1].x - fighters[0].x;
    const minSep = 62;
    if (Math.abs(dx) < minSep && Math.abs(fighters[1].y - fighters[0].y) < 90) {
      const push = (minSep - Math.abs(dx)) * 0.5;
      const sign = dx >= 0 ? 1 : -1;
      fighters[0].x = Math.max(70, Math.min(STAGE_W - 70, fighters[0].x - sign * push));
      fighters[1].x = Math.max(70, Math.min(STAGE_W - 70, fighters[1].x + sign * push));
    }

    // Keep fighters within max camera span (SF2 leash)
    const maxSpan = W - 150;
    if (Math.abs(fighters[1].x - fighters[0].x) > maxSpan) {
      const mid = (fighters[0].x + fighters[1].x) / 2;
      const sign = fighters[1].x >= fighters[0].x ? 1 : -1;
      fighters[0].x = mid - sign * (maxSpan / 2);
      fighters[1].x = mid + sign * (maxSpan / 2);
    }

    // Smooth camera tracking
    const targetCam = Math.max(0, Math.min(STAGE_W - W, (fighters[0].x + fighters[1].x) / 2 - W / 2));
    cameraX += (targetCam - cameraX) * Math.min(1, dt * 8);
  }

  // --- DRAWING ---
  function drawArena() {
    if (imgArena.complete && imgArena.naturalWidth > 0) {
      // Subtle parallax stretch across STAGE_W
      ctx.drawImage(imgArena, -cameraX * 0.85, 0, W + (STAGE_W - W) * 0.85, H);
    } else {
      ctx.fillStyle = '#334';
      ctx.fillRect(0, 0, W, H);
    }
    // Warm Sicilian sun top tint & subtle asphalt contrast strip
    const grad = ctx.createLinearGradient(0, GROUND_Y - 40, 0, H);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, GROUND_Y - 40, W, H - (GROUND_Y - 40));
  }

  function drawFighter(f) {
    const sx = f.x - cameraX;
    const sy = f.y;
    const c = f.cfg;
    const dir = f.facing;
    const t = f.stateTime;

    // Ground shadow
    const airRatio = Math.max(0.35, 1 - (GROUND_Y - f.y) / 260);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(sx, GROUND_Y + 6, 38 * airRatio, 10 * airRatio, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(dir * f.squashX, f.squashY);

    // Pose parameters
    let crouchOff = f.state === 'crouch' ? 32 : 0;
    let bodyLean = 0;
    let bob = f.state === 'idle' ? Math.sin(gameTime * 7 + f.slot) * 3.5 :
              f.state === 'walk' ? Math.abs(Math.sin(gameTime * 14)) * -6 : 0;
    let stride = f.state === 'walk' ? Math.sin(gameTime * 14) * 18 : 0;
    let punchExt = 0, kickExt = 0, upperExt = 0, blockPose = f.state === 'block';

    if (f.state === 'attack') {
      const m = MOVES[f.moveName];
      const inActive = t >= m.startup && t <= m.startup + m.active;
      const p = inActive ? 1 : t < m.startup ? t / m.startup * 0.4 : Math.max(0, 1 - (t - m.startup - m.active) / m.recovery);
      if (f.moveName === 'punch') { punchExt = p * 46; bodyLean = p * 0.16; }
      else if (f.moveName === 'kick') { kickExt = p * 60; bodyLean = -p * 0.18; }
      else if (f.moveName === 'uppercut') { upperExt = p * 48; bodyLean = -p * 0.12; }
      else if (f.moveName === 'special') { punchExt = p * 38; bodyLean = p * 0.22; }
    } else if (f.state === 'hitstun') {
      bodyLean = -0.28;
    } else if (f.state === 'ko') {
      ctx.translate(0, -18);
      ctx.rotate(-Math.PI / 2 * Math.min(1, t * 3.5));
      ctx.translate(0, 18);
    } else if (f.state === 'victory') {
      bob = Math.abs(Math.sin(gameTime * 9)) * -12;
      upperExt = 28;
    }

    ctx.rotate(bodyLean);

    // Outline helper (90s Street Fighter comic look)
    const drawLimb = (x1, y1, x2, y2, w, color) => {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = w + 5;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    };

    const hipY = -54 + crouchOff + bob;
    const shY = -108 + crouchOff + bob;

    // Back leg
    drawLimb(-10, hipY, -16 - stride, -6, 15, c.shorts);
    drawLimb(-16 - stride, -12, -20 - stride, -4, 14, '#eee'); // sneaker

    // Front leg (kicks!)
    if (kickExt > 5) {
      drawLimb(10, hipY, 26 + kickExt, hipY - 18, 16, c.shorts);
      drawLimb(24 + kickExt, hipY - 18, 34 + kickExt, hipY - 22, 15, '#fff');
    } else {
      drawLimb(10, hipY, 16 + stride, -6, 15, c.shorts);
      drawLimb(16 + stride, -12, 22 + stride, -4, 14, '#eee');
    }

    // Back arm
    if (blockPose) {
      drawLimb(-8, shY + 6, 22, shY - 6, 13, c.skin);
    } else {
      drawLimb(-12, shY + 6, -22, shY + 34, 13, c.skin);
    }

    // Torso (Team Jersey)
    ctx.fillStyle = c.jersey;
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-24, shY - 4, 48, hipY - shY + 12, 10);
    ctx.fill();
    ctx.stroke();

    // Jersey stripe / detail
    ctx.fillStyle = c.jerseyDark;
    ctx.fillRect(-22, shY + 12, 44, 10);
    ctx.fillStyle = c.accent;
    ctx.fillRect(-10, shY + 26, 20, 5);

    // Gold chain for Capitano Fauni
    if (c.hasChain) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, shY + 2, 11, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }

    // Front arm (punch / uppercut / special / block)
    if (blockPose) {
      drawLimb(10, shY + 8, 28, shY - 12, 14, c.skin);
      ctx.fillStyle = c.accent;
      ctx.beginPath(); ctx.arc(28, shY - 14, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (upperExt > 4) {
      drawLimb(12, shY + 6, 24, shY - 14 - upperExt, 14, c.skin);
      ctx.fillStyle = c.accent;
      ctx.beginPath(); ctx.arc(24, shY - 16 - upperExt, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (punchExt > 4) {
      drawLimb(12, shY + 8, 28 + punchExt, shY + 6, 14, c.skin);
      ctx.fillStyle = c.accent;
      ctx.beginPath(); ctx.arc(32 + punchExt, shY + 6, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      drawLimb(12, shY + 8, 28, shY + 22, 13, c.skin);
      ctx.fillStyle = c.skin;
      ctx.beginPath(); ctx.arc(30, shY + 20, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // --- CAPTAIN HEAD (cropped from Qulo Cup poster, clipped cleanly into oval + comic outline) ---
    const headImg = imgHeads[f.rosterKey];
    const headY = shY - 34;
    const rx = 25, ry = 31;

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(2, headY, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    if (headImg && headImg.complete && headImg.naturalWidth > 0) {
      // Draw head centered inside oval; flip slightly if needed so head faces opponent naturally
      ctx.drawImage(headImg, 2 - rx * 1.15, headY - ry * 1.12, rx * 2.3, ry * 2.28);
    } else {
      ctx.fillStyle = c.skin;
      ctx.fillRect(-rx, headY - ry, rx * 2, ry * 2);
    }
    if (f.flashTimer > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.fillRect(-rx - 5, headY - ry - 5, rx * 2 + 10, ry * 2 + 10);
    }
    ctx.restore();

    // Thick comic outline around head
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(2, headY, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Hit flash tint on body
    if (f.flashTimer > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.roundRect(-24, shY - 4, 48, hipY - shY + 12, 10);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawProjectiles() {
    for (const p of projectiles) {
      const sx = p.x - cameraX;
      ctx.save();
      ctx.translate(sx, p.y);
      const pulse = 1 + Math.sin(gameTime * 35) * 0.14;
      ctx.scale(pulse, pulse);

      // Outer energy glow
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
      grad.addColorStop(0, p.core);
      grad.addColorStop(0.5, p.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.fill();

      // Core symbol (cross for Calonno, glowing orb for Fauni)
      ctx.fillStyle = p.core;
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2;
      if (p.isCross) {
        ctx.fillRect(-4, -14, 8, 28);
        ctx.fillRect(-11, -6, 22, 7);
      } else {
        ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawHUD() {
    if (fighters.length < 2) return;
    const f0 = fighters[0], f1 = fighters[1];
    const barW = 365, barH = 24, topY = 22;

    // P1 Health bar (fills from center outwards like SF2)
    drawBar(48, topY, barW, barH, f0.hp, f0.trailHp, true, f0.cfg);
    // P2 Health bar
    drawBar(W - 48 - barW, topY, barW, barH, f1.hp, f1.trailHp, false, f1.cfg);

    // Timer box
    ctx.fillStyle = '#12101e';
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(W / 2 - 34, topY - 6, 68, 42, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = roundTimer <= 15 ? '#ff4444' : '#ffcc00';
    ctx.font = '900 28px Impact, Arial Black, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.ceil(roundTimer)).padStart(2, '0'), W / 2, topY + 26);

    // Special meters
    drawMeter(48, topY + 30, 200, 9, f0.meter, true, f0.cfg.projColor);
    drawMeter(W - 48 - 200, topY + 30, 200, 9, f1.meter, false, f1.cfg.projColor);

    // Round win dots
    for (let r = 0; r < 2; r++) {
      ctx.fillStyle = r < f0.rounds ? '#ffcc00' : 'rgba(255,255,255,0.2)';
      ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(48 + barW - 14 - r * 20, topY + 35, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = r < f1.rounds ? '#ffcc00' : 'rgba(255,255,255,0.2)';
      ctx.beginPath(); ctx.arc(W - 48 - barW + 14 + r * 20, topY + 35, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // Names
    ctx.font = '900 16px Impact, Arial Black, sans-serif';
    ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
    ctx.textAlign = 'left';
    ctx.strokeText(f0.cfg.name, 50, topY + 56);
    ctx.fillStyle = '#6bff8f';
    ctx.fillText(f0.cfg.name, 50, topY + 56);

    ctx.textAlign = 'right';
    ctx.strokeText(f1.cfg.name, W - 50, topY + 56);
    ctx.fillStyle = '#ff7b88';
    ctx.fillText(f1.cfg.name, W - 50, topY + 56);

    // Center arcade banner (ROUND 1 / FIGHT! / K.O.!)
    if (bannerText) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '900 72px Impact, Arial Black, sans-serif';
      ctx.strokeStyle = '#240500'; ctx.lineWidth = 10;
      ctx.strokeText(bannerText, W / 2, H / 2 - 12);
      const grad = ctx.createLinearGradient(0, H / 2 - 70, 0, H / 2);
      grad.addColorStop(0, '#fff7a8');
      grad.addColorStop(0.5, '#ffcc00');
      grad.addColorStop(1, '#ff4800');
      ctx.fillStyle = grad;
      ctx.fillText(bannerText, W / 2, H / 2 - 12);

      if (bannerSub) {
        ctx.font = '800 18px system-ui, sans-serif';
        ctx.strokeStyle = '#000'; ctx.lineWidth = 5;
        ctx.strokeText(bannerSub, W / 2, H / 2 + 26);
        ctx.fillStyle = '#fff';
        ctx.fillText(bannerSub, W / 2, H / 2 + 26);
      }
      ctx.restore();
    }
  }

  function drawBar(x, y, w, h, hp, trailHp, alignRight, cfg) {
    ctx.fillStyle = '#5a0c12';
    ctx.fillRect(x, y, w, h);

    // Red delayed damage trail
    const tw = (trailHp / 100) * w;
    ctx.fillStyle = '#ff3b30';
    ctx.fillRect(alignRight ? x + (w - tw) : x, y, tw, h);

    // SF2 bright yellow HP bar
    const hw = (hp / 100) * w;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#fff36b');
    g.addColorStop(1, '#f5a600');
    ctx.fillStyle = g;
    ctx.fillRect(alignRight ? x + (w - hw) : x, y, hw, h);

    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
  }

  function drawMeter(x, y, w, h, val, leftAlign, color) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(x, y, w, h);
    const mw = (val / 100) * w;
    ctx.fillStyle = val >= MOVES.special.cost ? color : '#777';
    ctx.fillRect(leftAlign ? x : x + (w - mw), y, mw, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
  }

  function drawParticlesAndPopups() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - cameraX - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    for (const pop of popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = '900 22px Impact, Arial Black, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#000'; ctx.lineWidth = 5;
      ctx.strokeText(pop.text, pop.x - cameraX, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x - cameraX, pop.y);
      ctx.restore();
    }
  }

  // --- MAIN RENDER & LOOP ---
  let accum = 0;
  function frame(now) {
    const realDt = Math.min(0.05, (now - lastRealMs) / 1000);
    lastRealMs = now;

    // Trauma decay always runs in real time (game-feel skill)
    if (trauma > 0) {
      trauma = Math.max(0, trauma - 1.65 * realDt);
      shakeClock += realDt * 34;
    }

    const inHitStop = now < hitStopUntil;
    if (!inHitStop && mode !== 'menu' && mode !== 'net-guest') {
      accum += realDt;
      while (accum >= FIXED_DT) {
        stepSimulation(FIXED_DT);
        accum -= FIXED_DT;
      }
      if (mode === 'net-host') sendHostSnapshot();
    } else if (mode === 'net-guest') {
      sendGuestInput();
      // Local particle animation on guest
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * realDt; p.y += p.vy * realDt; p.vy += 420 * realDt;
        p.life -= realDt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].y -= 36 * realDt; popups[i].life -= realDt;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }
    }

    // Render
    ctx.save();
    if (trauma > 0 && opts.shake) {
      const sh = trauma * trauma;
      ctx.translate(Math.sin(shakeClock * 1.7) * 14 * sh, Math.sin(shakeClock * 2.3) * 9 * sh);
    }
    drawArena();
    if (fighters.length === 2) {
      drawFighter(fighters[0]);
      drawFighter(fighters[1]);
      drawProjectiles();
      drawParticlesAndPopups();
      drawHUD();
    }
    ctx.restore();

    requestAnimationFrame(frame);
  }

  // --- ONLINE MULTIPLAYER (PeerJS WebRTC P2P) ---
  let peer = null;
  let conn = null;
  let netEventsQueue = [];
  let lastNetSend = 0;

  function emitNetEvent(type, data) {
    if (mode === 'net-host') netEventsQueue.push({ type, data });
  }

  function closeNet() {
    if (conn) { try { conn.close(); } catch (_) {} conn = null; }
    if (peer) { try { peer.destroy(); } catch (_) {} peer = null; }
  }

  function setNetStatus(msg) {
    document.getElementById('net-status').textContent = msg;
  }

  function genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  function startHost() {
    if (typeof Peer === 'undefined') {
      setNetStatus('PeerJS non caricato: controlla la connessione Internet.');
      return;
    }
    closeNet();
    const code = genCode();
    document.getElementById('lobby-choice').classList.add('hidden');
    document.getElementById('lobby-waiting').classList.remove('hidden');
    document.getElementById('room-code-display').textContent = code;
    setNetStatus('Creazione stanza in corso...');

    peer = new Peer('qulocup-' + code);
    peer.on('open', () => {
      setNetStatus('Stanza pronta! In attesa dello sfidante...');
    });
    peer.on('connection', (c) => {
      conn = c;
      conn.on('open', () => {
        setNetStatus('Sfidante connesso! Avvio match...');
        document.getElementById('lobby-overlay').classList.add('hidden');
        document.getElementById('end-overlay').classList.add('hidden');
        resetMatch('net-host');
      });
      conn.on('data', (msg) => {
        if (msg && msg.t === 'in') remoteGuestMask = msg.m | 0;
        else if (msg && msg.t === 'rematch' && roundPhase === 'over') {
          document.getElementById('end-overlay').classList.add('hidden');
          resetMatch('net-host');
        }
      });
      conn.on('close', () => {
        alert('Avversario disconnesso.');
        backToMenu();
      });
    });
    peer.on('error', (err) => setNetStatus('Errore connessione: ' + err.type));
  }

  function joinRoom(rawCode) {
    const code = (rawCode || '').trim().toUpperCase();
    if (code.length !== 4) { setNetStatus('Inserisci un codice di 4 caratteri.'); return; }
    if (typeof Peer === 'undefined') {
      setNetStatus('PeerJS non caricato: controlla la connessione Internet.');
      return;
    }
    closeNet();
    setNetStatus('Connessione alla stanza ' + code + '...');
    peer = new Peer();
    peer.on('open', () => {
      conn = peer.connect('qulocup-' + code, { reliable: false });
      conn.on('open', () => {
        setNetStatus('Connesso! Inizio partita...');
        document.getElementById('lobby-overlay').classList.add('hidden');
        document.getElementById('end-overlay').classList.add('hidden');
        fighters = [
          createFighter(0, 'verde', STAGE_W / 2 - 190, 1),
          createFighter(1, 'rosso', STAGE_W / 2 + 190, -1)
        ];
        mode = 'net-guest';
      });
      conn.on('data', (msg) => {
        if (msg && msg.t === 'st') applyGuestSnapshot(msg);
      });
      conn.on('close', () => {
        alert('Host disconnesso.');
        backToMenu();
      });
    });
    peer.on('error', (err) => setNetStatus('Stanza non trovata o errore: ' + err.type));
  }

  function sendGuestInput() {
    if (!conn || !conn.open) return;
    const now = performance.now();
    if (now - lastNetSend < 16) return;
    lastNetSend = now;
    const inp = readLocalInput(0, true);
    conn.send({ t: 'in', m: packInput(inp) });
  }

  function sendHostSnapshot() {
    if (!conn || !conn.open) return;
    const now = performance.now();
    if (now - lastNetSend < 18) return;
    lastNetSend = now;
    conn.send({
      t: 'st',
      rt: Math.ceil(roundTimer),
      rp: roundPhase,
      rn: roundNum,
      bt: bannerText,
      bs: bannerSub,
      cx: Math.round(cameraX),
      f: fighters.map(f => ({
        x: Math.round(f.x), y: Math.round(f.y), fc: f.facing,
        hp: Math.round(f.hp), thp: Math.round(f.trailHp), mt: Math.round(f.meter),
        r: f.rounds, s: f.state, st: +f.stateTime.toFixed(3), mn: f.moveName,
        fl: +f.flashTimer.toFixed(2)
      })),
      pr: projectiles.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), c: p.color, cr: p.core, x2: p.isCross })),
      ev: netEventsQueue
    });
    netEventsQueue = [];
  }

  function applyGuestSnapshot(s) {
    roundTimer = s.rt;
    const prevPhase = roundPhase;
    roundPhase = s.rp;
    roundNum = s.rn;
    bannerText = s.bt;
    bannerSub = s.bs;
    cameraX = s.cx;

    s.f.forEach((d, idx) => {
      const f = fighters[idx];
      f.x = d.x; f.y = d.y; f.facing = d.fc;
      f.hp = d.hp; f.trailHp = d.thp; f.meter = d.mt;
      f.rounds = d.r; f.state = d.s; f.stateTime = d.st; f.moveName = d.mn;
      f.flashTimer = d.fl;
    });
    projectiles = s.pr.map(p => ({ x: p.x, y: p.y, color: p.c, core: p.cr, isCross: p.x2 }));

    if (s.ev && s.ev.length) {
      for (const e of s.ev) {
        if (e.type === 'hit') applyHitFeedback(e.data.tier, e.data.hx, e.data.hy, e.data.blocked, e.data.isKo);
        else if (e.type === 'special') playSfx('special');
        else if (e.type === 'round') playSfx('round');
      }
    }
    if (roundPhase === 'over' && prevPhase !== 'over') showEndScreen();
    if (roundPhase !== 'over') document.getElementById('end-overlay').classList.add('hidden');
  }

  // --- UI WIRING ---
  function showEndScreen() {
    const w = fighters[0].rounds >= 2 ? fighters[0] : fighters[1];
    document.getElementById('end-title').textContent = w.cfg.name + ' VINCE!';
    document.getElementById('end-score').textContent =
      fighters[0].cfg.name + ' ' + fighters[0].rounds + ' — ' + fighters[1].rounds + ' ' + fighters[1].cfg.name;
    document.getElementById('end-overlay').classList.remove('hidden');
  }

  function backToMenu() {
    closeNet();
    mode = 'menu';
    document.getElementById('lobby-overlay').classList.add('hidden');
    document.getElementById('end-overlay').classList.add('hidden');
    document.getElementById('menu-overlay').classList.remove('hidden');
    document.getElementById('lobby-choice').classList.remove('hidden');
    document.getElementById('lobby-waiting').classList.add('hidden');
    setNetStatus('');
  }

  document.getElementById('play-cpu').onclick = () => {
    ensureAudio();
    document.getElementById('menu-overlay').classList.add('hidden');
    resetMatch('cpu');
  };
  document.getElementById('play-2p').onclick = () => {
    ensureAudio();
    document.getElementById('menu-overlay').classList.add('hidden');
    resetMatch('2p');
  };
  document.getElementById('play-net').onclick = () => {
    ensureAudio();
    document.getElementById('menu-overlay').classList.add('hidden');
    document.getElementById('lobby-overlay').classList.remove('hidden');
  };
  document.getElementById('net-host').onclick = startHost;
  document.getElementById('net-join').onclick = () => joinRoom(document.getElementById('net-code-in').value);
  document.getElementById('lobby-back').onclick = backToMenu;
  document.getElementById('btn-menu-top').onclick = backToMenu;
  document.getElementById('btn-end-menu').onclick = backToMenu;
  document.getElementById('btn-rematch').onclick = () => {
    document.getElementById('end-overlay').classList.add('hidden');
    if (mode === 'net-guest' && conn && conn.open) {
      conn.send({ t: 'rematch' });
    } else {
      resetMatch(mode);
    }
  };

  document.getElementById('copy-link-btn').onclick = () => {
    const code = document.getElementById('room-code-display').textContent;
    const url = location.origin + location.pathname + '?room=' + code;
    navigator.clipboard.writeText(url).then(() => setNetStatus('Link copiato! Invialo su WhatsApp.'))
      .catch(() => setNetStatus('Link: ' + url));
  };

  // Topbar toggles
  document.getElementById('btn-audio').onclick = (e) => {
    opts.audio = !opts.audio;
    e.target.textContent = opts.audio ? 'AUDIO ON' : 'AUDIO OFF';
    e.target.classList.toggle('active', opts.audio);
  };
  document.getElementById('btn-crt').onclick = (e) => {
    opts.crt = !opts.crt;
    document.getElementById('shell').classList.toggle('crt', opts.crt);
    e.target.textContent = opts.crt ? 'CRT ON' : 'CRT OFF';
    e.target.classList.toggle('active', opts.crt);
  };
  document.getElementById('btn-shake').onclick = (e) => {
    opts.shake = !opts.shake;
    e.target.textContent = opts.shake ? 'SHAKE ON' : 'SHAKE OFF';
    e.target.classList.toggle('active', opts.shake);
  };
  document.getElementById('btn-touch').onclick = (e) => {
    opts.touch = !opts.touch;
    document.getElementById('touch-ui').classList.toggle('visible', opts.touch);
    e.target.classList.toggle('active', opts.touch);
  };

  // Auto-enable touch controls on touch devices
  if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
    opts.touch = true;
    document.getElementById('touch-ui').classList.add('visible');
    document.getElementById('btn-touch').classList.add('active');
  }

  document.querySelectorAll('.tbtn').forEach(btn => {
    const act = btn.dataset.act;
    const set = (v) => (ev) => { ev.preventDefault(); touchState[act] = v; ensureAudio(); };
    btn.addEventListener('pointerdown', set(true));
    btn.addEventListener('pointerup', set(false));
    btn.addEventListener('pointerleave', set(false));
    btn.addEventListener('pointercancel', set(false));
  });

  // Auto-join if ?room=XXXX is in URL
  const urlRoom = new URLSearchParams(location.search).get('room');
  if (urlRoom && urlRoom.length === 4) {
    document.getElementById('menu-overlay').classList.add('hidden');
    document.getElementById('lobby-overlay').classList.remove('hidden');
    document.getElementById('net-code-in').value = urlRoom.toUpperCase();
    joinRoom(urlRoom);
  }

  requestAnimationFrame(frame);
})();
