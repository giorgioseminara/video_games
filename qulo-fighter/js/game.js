/* PIAZZALE QULO FIGHTER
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
  const imgHeads = Object.create(null);
  if (window.QF && QF.HEAD_SRC) {
    for (const key of Object.keys(QF.HEAD_SRC)) {
      const img = new Image();
      img.src = QF.HEAD_SRC[key];
      imgHeads[key] = img;
    }
  }

  // --- TEAMS & FIGHTER ROSTER (data-driven) ---
  const TEAMS = {
    fauni: {
      team: 'FAUNI FACETI',
      jersey: '#22b14c',
      jerseyDark: '#136b2c',
      accent: '#ffd43b',
      shorts: '#1c1f24',
      skin: '#e0a97e'
    },
    calonno: {
      team: 'PADRE CALONNO',
      jersey: '#a81c2b',
      jerseyDark: '#630e17',
      accent: '#ffffff',
      shorts: '#1b1b22',
      skin: '#dfa67c'
    },
    equlizer: {
      team: 'EQULIZER',
      jersey: '#eb5ca8',
      jerseyDark: '#a62d70',
      accent: '#ffd43b',
      shorts: '#1c1b26',
      skin: '#e0a97e'
    }
  };

  function makeRosterEntry(id, teamKey, overrides) {
    return Object.assign({ id, teamKey, torsoStyle: 'tshirt', accessories: [] }, TEAMS[teamKey], overrides);
  }

  const ROSTER = {
    verde: makeRosterEntry('verde', 'fauni', {
      name: 'CAPELLONI',
      specialName: 'BLATTA VOLANTE',
      projKind: 'blatta',
      projColor: '#7acc3d',
      projCore: '#d8ff99',
      kitNumber: 11,
      accessories: ['chain', 'armband'],
      headFacing: 1,
      // Allineamento del viso nel PNG (coordinate dell'immagine originale, non specchiata):
      // headAxisDeg = inclinazione dell'asse fronte-mento (+ = cima verso destra), misurata su occhi e mento;
      // chinU/chinV = posizione del mento in frazione di larghezza/altezza dell'immagine.
      // Viso di 3/4 già quasi verticale nel poster: niente rotazione. L'aggancio orizzontale
      // non è sul mento (0.56), che in 3/4 sta più avanti: 0.42 porta l'asse collo-cranio
      // sull'asse del busto (regolato a occhio in gioco; 0.49 lasciava la testa ~3 px indietro).
      headAxisDeg: 5,
      chinU: 0.35,
      chinV: 0.773
    }),
    rosso: makeRosterEntry('rosso', 'calonno', {
      name: 'CAPIE',
      specialName: 'BANANA VOLANTE',
      projKind: 'banana',
      projColor: '#ffe135',
      projCore: '#fff7b2',
      kitNumber: 3,
      accessories: ['armband'],
      headFacing: -1,
      headAxisDeg: -14.5,
      chinU: 0.65,
      chinV: 0.779
    }),
    calonno_3: makeRosterEntry('calonno_3', 'calonno', {
      name: 'MAC',
      specialName: 'CAVALLINO',
      projKind: 'cavallino',
      projColor: '#f5b041',
      projCore: '#fff0c2',
      torsoStyle: 'layered_tee',
      kitNumber: 4,
      accessories: ['chain'],
      headFacing: -1,
      headAxisDeg: 0,
      portraitScale: 1.04,
      chinU: 0.60,
      chinV: 0.771
    }),
    fauni_4: makeRosterEntry('fauni_4', 'fauni', {
      name: 'SS TIGER',
      specialName: 'VIRUS',
      projKind: 'virus',
      projColor: '#39e65c',
      projCore: '#d9ff66',
      torsoStyle: 'hoodie',
      headFacing: 1,
      headAxisDeg: 6,
      chinU: 0.38,
      chinV: 0.715,
      portraitScale: 1.12
    }),
    calonno_2: makeRosterEntry('calonno_2', 'calonno', {
      name: 'PANTERA',
      specialName: 'IMPRONTA FELINA',
      projKind: 'impronta',
      projColor: '#b366ff',
      projCore: '#ffe6ff',
      torsoStyle: 'trackjacket',
      headFacing: 1,
      headAxisDeg: 6,
      chinU: 0.45,
      chinV: 0.73
    }),
    fauni_3: makeRosterEntry('fauni_3', 'fauni', {
      name: 'PRAFFÈ',
      specialName: 'RANA VOLANTE',
      projKind: 'rana',
      projColor: '#58d64a',
      projCore: '#d4ff9c',
      torsoStyle: 'chevron_kit',
      kitNumber: 0,
      accessories: ['chain'],
      headFacing: -1,
      headAxisDeg: -5,
      headScale: 1.10,
      chinU: 0.60,
      chinV: 0.71,
      portraitScale: 1.14
    }),
    calonno_4: makeRosterEntry('calonno_4', 'calonno', {
      name: 'FOBICO',
      specialName: 'GRANITA',
      projKind: 'granita',
      projColor: '#7be0ff',
      projCore: '#ffffff',
      kitNumber: 8,
      wideCollar: true,
      headFacing: 1,
      headAxisDeg: 12,
      chinU: 0.46,
      chinV: 0.69,
      portraitScale: 1.18
    }),
    fauni_5: makeRosterEntry('fauni_5', 'fauni', {
      name: 'CIONDOLO',
      specialName: 'PATATINE',
      projKind: 'patatine',
      projColor: '#ffcb2e',
      projCore: '#fff3a6',
      kitNumber: 23,
      jumpSfx: 'jump_molla',
      headFacing: -1,
      headAxisDeg: -5,
      chinU: 0.61,
      chinV: 0.71,
      portraitScale: 1.20
    }),
    fauni_2: makeRosterEntry('fauni_2', 'fauni', {
      name: 'EL PRESY',
      specialName: 'PARRUCCA',
      projKind: 'parrucca',
      projColor: '#e6b85c',
      projCore: '#fff3c4',
      torsoStyle: 'polo_kit',
      kitNumber: 5,
      headFacing: 1,
      headAxisDeg: 6,
      chinU: 0.42,
      chinV: 0.76
    }),
    calonno_5: makeRosterEntry('calonno_5', 'calonno', {
      name: 'KAPPA',
      specialName: 'SCARPA ROTTA',
      projKind: 'scarpa',
      projColor: '#ff7847',
      projCore: '#ffe0c2',
      torsoStyle: 'hoodie',
      headFacing: -1,
      headScale: 1.30,
      portraitScale: 1.20,
      portraitOffsetY: +0.03, // + = giù, - = su (frazione del riquadro)
      headAxisDeg: 0,
      chinU: 0.55,
      chinV: 0.72
    }),
    carlos: makeRosterEntry('carlos', 'calonno', {
      name: 'CARLOOOS',
      specialName: 'SPERMINI',
      projKind: 'schizzo',
      projColor: '#fff6e0',
      projCore: '#ffffff',
      torsoStyle: 'hoodie',
      headFacing: 1,
      headScale: 1.65,
      portraitScale: 1.35,
      portraitOffsetY: -0.06, // + = giù, - = su (frazione del riquadro)
      headAxisDeg: 0,
      chinU: 0.49,
      chinV: 0.84
    }),
    frankie_23: makeRosterEntry('frankie_23', 'equlizer', {
      name: 'FRANKIE 23',
      specialName: 'PENE VOLANTE',
      projKind: 'gomma',
      projColor: '#ff7ec3',
      projCore: '#ffe0f0',
      torsoStyle: 'hoodie',
      accessories: ['chain'],
      headFacing: -1,
      headScale: 1.04,
      portraitScale: 1.00,
      portraitOffsetY: 0, // + = giù, - = su (frazione del riquadro)
      headAxisDeg: 0,
      chinU: 0.56,
      chinV: 0.80
    })
  };
  const ROSTER_KEYS = Object.keys(ROSTER);
  const DEFAULT_ROSTER = [ROSTER_KEYS[0], ROSTER_KEYS[1] || ROSTER_KEYS[0]];

  // --- OPTIONS / ACCESSIBILITY (game-feel) ---
  const opts = { audio: true, crt: true, shake: true, touch: false }; // shake sempre attivo (scelta di design, niente pulsante)

  // --- WEB AUDIO 90s ARCADE SYNTH ---
  let audioCtx = null;
  let audioUnlocked = false;
  // iPhone/iPad (Safari 16.4+): l'audio web segue l'interruttore silenzioso.
  // AUTO = 'ambient' (in silenzioso non suona), ON = 'playback' (suona sempre). Altrove solo ON/OFF.
  const HAS_AUDIO_SESSION = !!(navigator.audioSession && 'type' in navigator.audioSession);
  let audioForce = false;
  function applyAudioSession() {
    if (!HAS_AUDIO_SESSION) return;
    try { navigator.audioSession.type = audioForce ? 'playback' : 'ambient'; } catch (_) {}
  }
  applyAudioSession();
  function ensureAudio() {
    if (!opts.audio) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    // 'interrupted' su iOS dopo una chiamata o un cambio di app
    if (audioCtx && (audioCtx.state === 'suspended' || audioCtx.state === 'interrupted')) {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }
  // Sample audio reali (CC0) caricati in AudioBuffer per zero latenza anche su iOS/Android
  const sfxBuffers = Object.create(null);
  const sfxLoading = Object.create(null);
  function preloadSfxSample(key, url) {
    if (sfxBuffers[key] || sfxLoading[key]) return;
    const ac = ensureAudio();
    if (!ac) return;
    sfxLoading[key] = true;
    fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((ab) => ac.decodeAudioData(ab))
      .then((buf) => { sfxBuffers[key] = buf; })
      .catch(() => { sfxLoading[key] = false; });
  }
  // Sblocco per Safari: va fatto alla fine del gesto (dito che si stacca, clic, tasto),
  // suonando un buffer muto la prima volta.
  function unlockAudio() {
    const ac = ensureAudio();
    if (!ac) return;
    if (!audioUnlocked) {
      try {
        const src = ac.createBufferSource();
        src.buffer = ac.createBuffer(1, 1, 22050);
        src.connect(ac.destination);
        src.start(0);
        audioUnlocked = true;
      } catch (_) {}
    }
    preloadSfxSample('jump_molla', 'assets/sfx/boing_ciondolo.mp3');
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
    } else if (type === 'special_banana') {
      // Cartoon spinning banana slide-whistle + boomerang whoosh ("zwoooip!")
      const osc = ac.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.11);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.21);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.29);
      g.gain.setValueAtTime(0.20, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      osc.connect(g); osc.start(now); osc.stop(now + 0.30);

      // Subtle playful sine harmonic for classic slip-whistle feel
      const osc2 = ac.createOscillator();
      const g2 = ac.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(680, now);
      osc2.frequency.exponentialRampToValueAtTime(1750, now + 0.12);
      osc2.frequency.exponentialRampToValueAtTime(620, now + 0.26);
      g2.gain.setValueAtTime(0.09, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
      osc2.connect(g2); g2.connect(ac.destination);
      osc2.start(now); osc2.stop(now + 0.27);
    } else if (type === 'special_gomma') {
      // Sospiro femminile morbido ("aaahhh...") con formanti vocali + soffio d'aria
      const dur = 0.48;
      // 1) Soffio d'aria filtrato su formante vocale "a"
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        const env = Math.pow(Math.sin(t * Math.PI), 0.75) * (1 - t * 0.35);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const breathSrc = ac.createBufferSource();
      breathSrc.buffer = buf;
      const bpAir = ac.createBiquadFilter();
      bpAir.type = 'bandpass';
      bpAir.Q.setValueAtTime(3.2, now);
      bpAir.frequency.setValueAtTime(1450, now);
      bpAir.frequency.exponentialRampToValueAtTime(980, now + dur);
      const airG = ac.createGain();
      airG.gain.setValueAtTime(0.001, now);
      airG.gain.linearRampToValueAtTime(0.24, now + 0.08);
      airG.gain.exponentialRampToValueAtTime(0.001, now + dur);
      breathSrc.connect(bpAir); bpAir.connect(airG); airG.connect(ac.destination);
      breathSrc.start(now);

      // 2) Voce morbida nel registro femminile (F4 -> Bb3) con doppio filtro formante "a"
      const voice = ac.createOscillator();
      voice.type = 'sawtooth';
      voice.frequency.setValueAtTime(360, now);
      voice.frequency.exponentialRampToValueAtTime(335, now + 0.12);
      voice.frequency.exponentialRampToValueAtTime(230, now + dur);
      const f1 = ac.createBiquadFilter();
      f1.type = 'bandpass';
      f1.Q.setValueAtTime(4.5, now);
      f1.frequency.setValueAtTime(840, now);
      f1.frequency.exponentialRampToValueAtTime(660, now + dur);
      const f2 = ac.createBiquadFilter();
      f2.type = 'bandpass';
      f2.Q.setValueAtTime(5.0, now);
      f2.frequency.setValueAtTime(1480, now);
      f2.frequency.exponentialRampToValueAtTime(1180, now + dur);
      const vg = ac.createGain();
      vg.gain.setValueAtTime(0.001, now);
      vg.gain.linearRampToValueAtTime(0.22, now + 0.07);
      vg.gain.exponentialRampToValueAtTime(0.001, now + dur);
      voice.connect(f1); f1.connect(vg);
      voice.connect(f2); f2.connect(vg);
      vg.connect(ac.destination);
      voice.start(now); voice.stop(now + dur);
    } else if (type === 'special_schizzo') {
      // Suono schizzo d'acqua denso ("SPLASH / SQUIIRT!")
      const dur = 0.24;
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        data[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * (1 - t * 0.4);
      }
      const noise = ac.createBufferSource();
      noise.buffer = buf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(2.6, now);
      bp.frequency.setValueAtTime(650, now);
      bp.frequency.exponentialRampToValueAtTime(2500, now + 0.09);
      bp.frequency.exponentialRampToValueAtTime(850, now + dur);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.30, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(bp); bp.connect(ng); ng.connect(ac.destination);
      noise.start(now);

      // Bolla/goccia d'acqua brillante in sovrapposizione
      const osc = ac.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.085);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.19);
      g.gain.setValueAtTime(0.20, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
      osc.connect(g);
      osc.start(now); osc.stop(now + 0.20);
    } else if (type === 'special_scarpa') {
      // Rumore di ciabatta / schiocco secco di gomma ("CIÀF! / SLAP!")
      const osc = ac.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.085);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc.connect(g);
      osc.start(now); osc.stop(now + 0.095);

      // Schiocco piatto della suola
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.11), ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.0);
      }
      const noise = ac.createBufferSource();
      noise.buffer = buf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.11);
      bp.Q.setValueAtTime(1.2, now);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.34, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      noise.connect(bp); bp.connect(ng); ng.connect(ac.destination);
      noise.start(now);

      // Piccolo eco "flap" della suola staccata
      const b2 = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.055), ac.sampleRate);
      const d2 = b2.getChannelData(0);
      for (let i = 0; i < d2.length; i++) d2[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d2.length, 2.4);
      const n2 = ac.createBufferSource();
      n2.buffer = b2;
      const ng2 = ac.createGain();
      ng2.gain.setValueAtTime(0.18, now + 0.09);
      ng2.gain.exponentialRampToValueAtTime(0.001, now + 0.145);
      n2.connect(ng2); ng2.connect(ac.destination);
      n2.start(now + 0.09);
    } else if (type === 'special_parrucca') {
      // Suono paglia smossa / fruscio secco ("fshhh-shh-fshh!")
      const dur = 0.42;
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        // Modulazione organica da fascio di paglia che si muove
        const swish = 0.35 + 0.65 * Math.pow(Math.sin(t * Math.PI * 3.0), 2);
        const stalk = Math.random() > 0.90 ? 1.65 : 0.65;
        const env = Math.sin(t * Math.PI);
        data[i] = Math.max(-1, Math.min(1, (Math.random() * 2 - 1) * swish * stalk * env));
      }
      const noise = ac.createBufferSource();
      noise.buffer = buf;

      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now);
      bp.frequency.exponentialRampToValueAtTime(2900, now + 0.14);
      bp.frequency.exponentialRampToValueAtTime(1350, now + dur);
      bp.Q.setValueAtTime(1.2, now);

      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(bp); bp.connect(g);
      noise.start(now);

      // Leggero fruscio acuto dei fili secchi
      const b2 = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.30), ac.sampleRate);
      const d2 = b2.getChannelData(0);
      for (let i = 0; i < d2.length; i++) {
        const env = Math.sin((i / d2.length) * Math.PI);
        d2[i] = (Math.random() * 2 - 1) * env * (0.4 + 0.6 * Math.abs(Math.sin(i * 0.009)));
      }
      const n2 = ac.createBufferSource();
      n2.buffer = b2;
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3400, now);
      const gn2 = ac.createGain();
      gn2.gain.setValueAtTime(0.14, now);
      gn2.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      n2.connect(hp); hp.connect(gn2); gn2.connect(ac.destination);
      n2.start(now);
    } else if (type === 'special_patatine') {
      // Suono croccante tipo fritto ("crick-crack-sizzz!"): crepitio olio + scrocchio secco
      const dur = 0.34;
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        // Micro-picchi secchi aleatori (effetto frittura/croccantezza)
        const pop = Math.random() > 0.86 ? 2.1 : 0.45;
        const env = Math.pow(1 - t, 0.7);
        data[i] = Math.max(-1, Math.min(1, (Math.random() * 2 - 1) * pop * env));
      }
      const noise = ac.createBufferSource();
      noise.buffer = buf;

      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3200, now);
      bp.frequency.exponentialRampToValueAtTime(4800, now + 0.08);
      bp.frequency.exponentialRampToValueAtTime(2200, now + dur);
      bp.Q.setValueAtTime(1.4, now);

      g.gain.setValueAtTime(0.30, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(bp); bp.connect(g);
      noise.start(now);

      // Doppio "crack" secco iniziale da patatina spezzata
      [0, 0.065].forEach((off) => {
        const b2 = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.045), ac.sampleRate);
        const d2 = b2.getChannelData(0);
        for (let i = 0; i < d2.length; i++) d2[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d2.length, 2.2);
        const n2 = ac.createBufferSource();
        n2.buffer = b2;
        const hp = ac.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(2100, now + off);
        const gn2 = ac.createGain();
        gn2.gain.setValueAtTime(0.28, now + off);
        gn2.gain.exponentialRampToValueAtTime(0.001, now + off + 0.045);
        n2.connect(hp); hp.connect(gn2); gn2.connect(ac.destination);
        n2.start(now + off);
      });
    } else if (type === 'jump_molla') {
      // Boing cartoon reale (CC0 — BigSoundBank #3, velocità normale)
      const buf = sfxBuffers.jump_molla;
      if (buf) {
        const src = ac.createBufferSource();
        src.buffer = buf;
        g.gain.setValueAtTime(0.75, now);
        src.connect(g);
        src.start(now);
      } else {
        preloadSfxSample('jump_molla', 'assets/sfx/boing_ciondolo.mp3');
        try {
          const a = new Audio('assets/sfx/boing_ciondolo.mp3');
          a.volume = 0.75;
          a.play().catch(() => {});
        } catch (_) {}
      }
    } else if (type === 'special_granita') {
      // Suono "farinoso" / granuloso della granita (raschiamento ghiaccio tritato + cristalli croccanti)
      const dur = 0.36;
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        // Modulazione granulosa irregolare (effetto cristalli di ghiaccio/farina)
        const grain = 0.35 + 0.65 * Math.abs(Math.sin(i * 0.018) * Math.sin(i * 0.0047));
        const env = Math.sin(t * Math.PI);
        data[i] = (Math.random() * 2 - 1) * grain * env;
      }
      const noise = ac.createBufferSource();
      noise.buffer = buf;

      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1900, now);
      bp.frequency.linearRampToValueAtTime(3400, now + 0.14);
      bp.frequency.exponentialRampToValueAtTime(1400, now + dur);
      bp.Q.setValueAtTime(1.1, now);

      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(bp); bp.connect(g);
      noise.start(now);

      // Piccolo scricchiolio acuto di ghiaccio
      const buf2 = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.16), ac.sampleRate);
      const d2 = buf2.getChannelData(0);
      for (let i = 0; i < d2.length; i++) {
        d2[i] = (Math.random() > 0.72 ? (Math.random() * 2 - 1) : 0) * (1 - i / d2.length);
      }
      const n2 = ac.createBufferSource();
      n2.buffer = buf2;
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3800, now);
      const ng2 = ac.createGain();
      ng2.gain.setValueAtTime(0.18, now);
      ng2.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      n2.connect(hp); hp.connect(ng2); ng2.connect(ac.destination);
      n2.start(now);
    } else if (type === 'special_rana') {
      // Verso della rana ("cra-CRA!"): doppio gracidio gutturale modulato
      [0, 0.14].forEach((offset, idx) => {
        const osc = ac.createOscillator();
        const lfo = ac.createOscillator();
        const lfoGain = ac.createGain();
        const bp = ac.createBiquadFilter();
        const gn = ac.createGain();
        const t0 = now + offset;
        const dur = idx === 0 ? 0.11 : 0.16;

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(idx === 0 ? 185 : 210, t0);
        osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 130 : 140, t0 + dur);

        // Modulazione rapida "rrribbit"
        lfo.type = 'square';
        lfo.frequency.setValueAtTime(36, t0);
        lfoGain.gain.setValueAtTime(55, t0);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(idx === 0 ? 640 : 780, t0);
        bp.Q.setValueAtTime(3.2, t0);

        gn.gain.setValueAtTime(0.01, t0);
        gn.gain.linearRampToValueAtTime(0.24, t0 + 0.02);
        gn.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        osc.connect(bp); bp.connect(gn); gn.connect(ac.destination);
        osc.start(t0); lfo.start(t0);
        osc.stop(t0 + dur); lfo.stop(t0 + dur);
      });
    } else if (type === 'special_impronta') {
      // Verso / ruggito della pantera ("grrr-ROAAAR!"): ringhio basso + soffio filtrato
      const osc = ac.createOscillator();
      const lfo = ac.createOscillator();
      const lfoGain = ac.createGain();
      const lp = ac.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(78, now + 0.46);

      // Modulazione ruvida da ringhio felino
      lfo.type = 'sawtooth';
      lfo.frequency.setValueAtTime(34, now);
      lfoGain.gain.setValueAtTime(28, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, now);
      lp.frequency.exponentialRampToValueAtTime(320, now + 0.46);

      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(0.26, now + 0.05);
      g.gain.setValueAtTime(0.22, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(lp); lp.connect(g);
      osc.start(now); lfo.start(now);
      osc.stop(now + 0.48); lfo.stop(now + 0.48);

      // Soffio gutturale / soffio del ruggito
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.40), ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const env = Math.sin((i / data.length) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const noise = ac.createBufferSource();
      noise.buffer = buf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, now);
      bp.frequency.exponentialRampToValueAtTime(260, now + 0.40);
      bp.Q.setValueAtTime(1.5, now);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.40);
      noise.connect(bp); bp.connect(ng); ng.connect(ac.destination);
      noise.start(now);
    } else if (type === 'special_virus') {
      // Effetto bio-tossico / bolle virali arcade ("blub-bzz-sneeze!")
      const osc = ac.createOscillator();
      const lfo = ac.createOscillator();
      const lfoGain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.30);

      lfo.type = 'triangle';
      lfo.frequency.setValueAtTime(26, now);
      lfoGain.gain.setValueAtTime(110, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(g);
      osc.start(now); lfo.start(now);
      osc.stop(now + 0.32); lfo.stop(now + 0.32);

      // Spruzzo aerosol breve
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.16), ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const noise = ac.createBufferSource();
      noise.buffer = buf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2600, now);
      bp.Q.setValueAtTime(1.8, now);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      noise.connect(bp); bp.connect(ng); ng.connect(ac.destination);
      noise.start(now);
    } else if (type === 'special_cavallino') {
      // Nitrito arcade ("hiii-ih-ih-ih-uhhh!"): pitch sweep con vibrato rapido + formante nasale
      const osc = ac.createOscillator();
      const lfo = ac.createOscillator();
      const lfoGain = ac.createGain();
      const bp = ac.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.20);
      osc.frequency.exponentialRampToValueAtTime(380, now + 0.42);

      // Vibrato marcato da nitrito
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(17, now);
      lfoGain.gain.setValueAtTime(95, now);
      lfoGain.gain.exponentialRampToValueAtTime(28, now + 0.42);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now);
      bp.frequency.exponentialRampToValueAtTime(750, now + 0.42);
      bp.Q.setValueAtTime(2.6, now);

      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.04);
      g.gain.setValueAtTime(0.22, now + 0.24);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.connect(bp); bp.connect(g);
      osc.start(now); lfo.start(now);
      osc.stop(now + 0.44); lfo.stop(now + 0.44);

      // Breve sbuffo d'aria
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.14), ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const noise = ac.createBufferSource();
      noise.buffer = buf;
      const nhp = ac.createBiquadFilter();
      nhp.type = 'bandpass';
      nhp.frequency.setValueAtTime(1800, now);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.09, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      noise.connect(nhp); nhp.connect(ng); ng.connect(ac.destination);
      noise.start(now);
    } else if (type === 'special_blatta') {
      // Flying cockroach wing-buzz + rapid skittering flutter ("bzzzz-tzz!")
      const osc = ac.createOscillator();
      const lfo = ac.createOscillator();
      const lfoGain = ac.createGain();
      const bp = ac.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(155, now);
      osc.frequency.linearRampToValueAtTime(225, now + 0.14);
      osc.frequency.linearRampToValueAtTime(135, now + 0.32);

      // Rapid wing-flutter modulation
      lfo.type = 'square';
      lfo.frequency.setValueAtTime(46, now);
      lfoGain.gain.setValueAtTime(65, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(950, now);
      bp.Q.setValueAtTime(2.2, now);

      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(bp); bp.connect(g);
      osc.start(now); lfo.start(now);
      osc.stop(now + 0.32); lfo.stop(now + 0.32);

      // Crisp short insect-chitter noise burst
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.18), ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const pulse = Math.sin((i / ac.sampleRate) * 2 * Math.PI * 38) > 0 ? 1 : 0.25;
        data[i] = (Math.random() * 2 - 1) * pulse * (1 - i / data.length);
      }
      const noise = ac.createBufferSource();
      noise.buffer = buf;
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, now);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.11, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      noise.connect(hp); hp.connect(ng); ng.connect(ac.destination);
      noise.start(now);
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
    } else if (type === 'heal') {
      // Bright 90s arcade ascending chime
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const t0 = now + idx * 0.055;
        const osc = ac.createOscillator();
        const ng = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t0);
        ng.gain.setValueAtTime(0.001, t0);
        ng.gain.linearRampToValueAtTime(0.20, t0 + 0.012);
        ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
        osc.connect(ng); ng.connect(ac.destination);
        osc.start(t0); osc.stop(t0 + 0.19);
      });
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

  // --- MUSICA DEL MENU (chiptune originale, sintetizzata con Web Audio) ---
  // Loop di 4 battute (La min - Fa - Sol - Mi) a 150 BPM: melodia a onda quadra,
  // basso a triangolo in ottave, cassa/rullante/charleston a rumore.
  // Parte al primo tocco/tasto nel menu (i browser bloccano l'audio automatico) e si ferma in partita.
  const MUSIC_STEP = 60 / 150 / 4; // sedicesimi
  const MUSIC_LEAD = [ // [passo, nota MIDI, durata in passi]
    [0, 69, 2], [2, 72, 2], [4, 76, 3], [7, 74, 1], [8, 72, 2], [10, 69, 2], [12, 76, 4],
    [16, 77, 3], [19, 76, 1], [20, 74, 2], [22, 72, 2], [24, 69, 4], [28, 72, 2], [30, 74, 2],
    [32, 71, 2], [34, 74, 2], [36, 79, 3], [39, 77, 1], [40, 76, 2], [42, 74, 2], [44, 71, 4],
    [48, 68, 2], [50, 71, 2], [52, 76, 2], [54, 80, 2], [56, 83, 4], [60, 81, 2], [62, 80, 2]
  ];
  const MUSIC_BASS_ROOTS = [45, 41, 43, 40]; // La, Fa, Sol, Mi
  const music = { timer: null, gain: null, nextTime: 0, step: 0, noise: null };
  const midiHz = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function musicTone(ac, type, freq, t, dur, vol) {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(music.gain);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function musicNoise(ac, t, dur, vol, hp) {
    const src = ac.createBufferSource();
    src.buffer = music.noise;
    const f = ac.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f); f.connect(g); g.connect(music.gain);
    src.start(t); src.stop(t + dur + 0.02);
  }
  function musicPlayStep(ac, s, t) {
    const bar = (s / 16) | 0;
    const inBar = s % 16;
    for (const [st, n, len] of MUSIC_LEAD) {
      if (st === s) musicTone(ac, 'square', midiHz(n), t, len * MUSIC_STEP * 0.92, 0.10);
    }
    if (inBar % 2 === 0) { // basso in ottave a crome
      const root = MUSIC_BASS_ROOTS[bar];
      musicTone(ac, 'triangle', midiHz(inBar % 4 === 0 ? root : root + 12), t, MUSIC_STEP * 1.8, 0.30);
    }
    if (inBar === 0 || inBar === 8 || inBar === 10) { // cassa
      const o = ac.createOscillator(); const g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      g.gain.setValueAtTime(0.45, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
      o.connect(g); g.connect(music.gain); o.start(t); o.stop(t + 0.16);
    }
    if (inBar === 4 || inBar === 12) musicNoise(ac, t, 0.14, 0.22, 1200); // rullante
    if (inBar % 4 === 2) musicNoise(ac, t, 0.04, 0.10, 7000);              // charleston
  }
  function musicSchedule() {
    const ac = audioCtx;
    if (!ac || !music.gain) return;
    // Se il timer è rimasto indietro (scheda rallentata), riparti da adesso invece di suonare tutto insieme
    if (music.nextTime < ac.currentTime - 0.05) music.nextTime = ac.currentTime + 0.02;
    while (music.nextTime < ac.currentTime + 0.15) {
      musicPlayStep(ac, music.step % 64, music.nextTime);
      music.nextTime += MUSIC_STEP;
      music.step++;
    }
  }
  function startMenuMusic() {
    if (music.timer || mode !== 'menu' || document.hidden) return;
    const ac = ensureAudio();
    if (!ac) return;
    if (!music.noise) {
      music.noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.2), ac.sampleRate);
      const d = music.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    music.gain = ac.createGain();
    music.gain.gain.setValueAtTime(0.0001, ac.currentTime);
    music.gain.gain.exponentialRampToValueAtTime(0.35, ac.currentTime + 0.5);
    music.gain.connect(ac.destination);
    music.nextTime = ac.currentTime + 0.08;
    music.step = 0;
    music.timer = setInterval(musicSchedule, 25);
    musicSchedule();
  }
  function stopMenuMusic() {
    if (!music.timer) return;
    clearInterval(music.timer);
    music.timer = null;
    const ac = audioCtx;
    const g = music.gain;
    music.gain = null;
    if (ac && g) {
      g.gain.cancelScheduledValues(ac.currentTime);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.4);
      setTimeout(() => { try { g.disconnect(); } catch (_) {} }, 600);
    }
  }
  // Primo tocco/tasto: i browser permettono l'audio solo dopo un gesto dell'utente.
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(ev => window.addEventListener(ev, () => {
    unlockAudio();
    if (mode === 'menu') startMenuMusic();
  }, true));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMenuMusic();
    else if (mode === 'menu' && audioCtx) startMenuMusic();
  });

  // --- INPUT SYSTEM (physical codes + game-time action buffer + gamepad + touch) ---
  const keys = Object.create(null);
  const touchState = { left: false, right: false, up: false, down: false, punch: false, kick: false, special: false };
  // Dito che tiene premuta la croce / ciascun pulsante (null = libero). Azzerati in resetTouchInput:
  // su iPhone il rilascio può non arrivare mai (notifiche, Centro di Controllo, rotazione, pausa).
  const touchPtr = { dpad: null, punch: null, kick: null, special: null };

  // Tocchi registrati nell'istante in cui avvengono: la simulazione li raccoglie al passo successivo,
  // così un tocco breve non si perde nel fermo-immagine dei colpi o tra due fotogrammi.
  const TAP_KEYS = {
    KeyF: [0, 'punch'], KeyG: [0, 'kick'], KeyH: [0, 'special'], KeyW: [0, 'up'],
    KeyJ: [1, 'punch'], Numpad1: [1, 'punch'], KeyK: [1, 'kick'], Numpad2: [1, 'kick'],
    KeyL: [1, 'special'], Numpad3: [1, 'special'], ArrowUp: [1, 'up']
  };
  const TAP_MAX_AGE_MS = 300; // oltre (pausa, scheda nascosta) il tocco è vecchio e si scarta
  const taps = [{}, {}];
  // Direzione tenuta nell'istante del tocco (1 destra, -1 sinistra): serve al salto diagonale
  function heldDir(slot) {
    const right = slot === 0 ? (keys.KeyD || touchState.right) : keys.ArrowRight;
    const left = slot === 0 ? (keys.KeyA || touchState.left) : keys.ArrowLeft;
    return (right ? 1 : 0) - (left ? 1 : 0);
  }
  function noteTap(slot, act) {
    const now = performance.now();
    taps[slot][act] = { t: now, inStop: now < hitStopUntil, dir: act === 'up' ? heldDir(slot) : 0 };
  }
  function takeTaps(slot, sharedSinglePlayer) {
    const now = performance.now();
    const out = {};
    for (const s of (sharedSinglePlayer ? [0, 1] : [slot])) {
      for (const act in taps[s]) {
        if (now - taps[s][act].t <= TAP_MAX_AGE_MS) {
          out[act] = taps[s][act].inStop ? 'stop' : true;
          if (act === 'up') out.upDir = taps[s][act].dir;
        }
        delete taps[s][act];
      }
    }
    return out;
  }

  window.addEventListener('keydown', (e) => {
    if (!e.repeat && TAP_KEYS[e.code]) noteTap(TAP_KEYS[e.code][0], TAP_KEYS[e.code][1]);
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
    inp.taps = takeTaps(slot, sharedSinglePlayer);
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
    punch:    { startup: 0.07, active: 0.08, recovery: 0.14, dmg: 6.65,  chip: 0, reach: 86,  hitY: -116, kb: 210, stun: 0.22, tier: 'medium', meter: 10 },
    kick:     { startup: 0.13, active: 0.10, recovery: 0.22, dmg: 11.4,  chip: 1, reach: 108, hitY: -88,  kb: 340, stun: 0.30, tier: 'medium', meter: 15 },
    uppercut: { startup: 0.08, active: 0.13, recovery: 0.28, dmg: 13.3,  chip: 2, reach: 82,  hitY: -148, kb: 290, launch: -440, stun: 0.38, tier: 'large', meter: 16 },
    special:  { startup: 0.18, active: 0.06, recovery: 0.26, dmg: 14.25, chip: 3, cost: 30,   tier: 'large' }
  };

  // --- GAME STATE ---
  let mode = 'menu'; // 'menu' | 'cpu' | '2p' | 'net-host' | 'net-guest'
  let pendingMode = 'cpu';
  let selectedRoster = DEFAULT_ROSTER.slice();
  let activeSelectSlot = 0; // 0 = P1, 1 = P2/CPU
  let pausedByPortrait = false;
  let pausedByMenu = false;
  let wasPausedByPortrait = false;
  const isNetMode = () => mode === 'net-host' || mode === 'net-guest';
  let gameTime = 0;
  let roundNum = 1;
  let roundTimer = 99;
  let roundPhase = 'intro'; // 'intro' | 'fight' | 'ko' | 'over'
  let phaseTimer = 0;
  let bannerText = '';
  let bannerSub = '';
  let cameraX = (STAGE_W - W) / 2;
  // Zoom della scena: 1.26x sui telefoni, 1.1x sul PC (valori scelti dopo prova).
  // ?zoom=N (1..1.6) lo forza per le prove, ?zoom=1 lo disattiva.
  const ZOOM_PARAM = parseFloat(new URLSearchParams(location.search).get('zoom'));
  const TOUCH_ZOOM = 1.26;
  const DESKTOP_ZOOM = 1.1;
  let sceneZoom = 1;
  let sceneLift = 0;

  // Game-feel: trauma shake, hit-stop, K.O. slow-mo & flash (real-time decoupled)
  let hitStopUntil = 0;
  let trauma = 0;
  let shakeClock = 0;
  let koFlash = 0;
  let koSlowMo = 0;
  let lastRealMs = performance.now();

  let fighters = [];
  let projectiles = [];
  let particles = [];
  let effects = [];
  let popups = [];
  let healthBonus = null;
  let healthBonusUsedThisRound = false;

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
    stopMenuMusic();
    mode = newMode;
    pausedByMenu = false;
    wasPausedByPortrait = false;
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('shell').classList.add('in-match');
    roundNum = 1;
    fighters = [
      createFighter(0, selectedRoster[0], STAGE_W / 2 - 190, 1),
      createFighter(1, selectedRoster[1], STAGE_W / 2 + 190, -1)
    ];
    startRound();
    syncMobileLayout();
  }

  function startRound() {
    roundTimer = 99;
    roundPhase = 'intro';
    phaseTimer = 1.65;
    projectiles = [];
    particles = [];
    effects = [];
    popups = [];
    healthBonus = null;
    healthBonusUsedThisRound = false;
    hitStopUntil = 0;
    koFlash = 0;
    koSlowMo = 0;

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
        vx: (Math.random() - 0.5) * 110,
        vy: -18 - Math.random() * 55,
        life: 0.36 + Math.random() * 0.12,
        maxLife: 0.48,
        size: 8 + Math.random() * 9,
        color: 'rgba(225, 215, 195, 0.62)',
        shape: 'dust'
      });
    }
  }
  function spawnHitSpark(x, y, scale, isKo) {
    effects.push({
      type: 'hitspark',
      x, y,
      scale: scale || 1,
      isKo: !!isKo,
      rot: Math.random() * Math.PI * 2,
      life: isKo ? 0.32 : 0.2,
      maxLife: isKo ? 0.32 : 0.2
    });
  }
  function spawnBlockShield(x, y) {
    effects.push({
      type: 'blockshield',
      x, y,
      life: 0.22,
      maxLife: 0.22
    });
  }
  function spawnPopup(x, y, text, color) {
    popups.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
  }

  function applyHitFeedback(tier, x, y, blocked, isKo) {
    if (isKo) {
      addTrauma(0.95);
      triggerHitStop(0.22);
      koFlash = 0.85;
      koSlowMo = 0.65;
      spawnHitSpark(x, y, 1.75, true);
      spawnSparks(x, y, '#ffdd33', 28, 380);
      spawnSparks(x, y, '#ff4422', 16, 260);
      playSfx('ko');
      return;
    }
    if (blocked) {
      addTrauma(0.18);
      triggerHitStop(0.035);
      spawnBlockShield(x, y);
      spawnSparks(x, y, '#55d8ff', 10, 210);
      playSfx('block');
    } else if (tier === 'large') {
      addTrauma(0.72);
      triggerHitStop(0.105);
      spawnHitSpark(x, y, 1.35, false);
      spawnSparks(x, y, '#ffe047', 20, 320);
      spawnSparks(x, y, '#ff5924', 10, 220);
      playSfx('kick');
    } else {
      addTrauma(0.36);
      triggerHitStop(0.05);
      spawnHitSpark(x, y, 0.95, false);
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

    // Health bonus pursuit (after defense priority & human-like reaction delay)
    if (roundPhase === 'fight' && healthBonus && healthBonus.age >= healthBonus.cpuDelay) {
      const aiDistB = Math.abs(healthBonus.x - ai.x);
      const foeDistB = Math.abs(healthBonus.x - foe.x);
      const wantsBonus = (ai.hp <= 50) || (healthBonus.cpuStealRoll && aiDistB < foeDistB);
      if (wantsBonus) {
        if (aiDistB > 22) {
          if (healthBonus.x < ai.x) inp.left = true;
          else inp.right = true;
        }
        if (aiDistB <= 75 && ai.y >= GROUND_Y - 2 && !ai.prevInput.up) {
          inp.up = true;
        }
        return inp;
      }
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
  // Per quanto si ricorda un tasto premuto durante un'altra mossa. La CPU tiene il valore breve,
  // così la difficoltà non cambia.
  const BUFFER_WINDOW = 0.25;
  const CPU_BUFFER_WINDOW = 0.14;
  // Un tasto premuto nel fermo-immagine di un colpo a segno vale fino alla fine della mossa in corso
  const HITSTOP_BUFFER_BONUS = 0.2;
  // Dopo lo stacco, per quanto una direzione premuta in ritardo rende ancora diagonale il salto
  const JUMP_DIR_GRACE = 0.12;
  const JUMP_VX = 330;
  const inputDir = (inp) => (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  function feedBuffer(f, inp) {
    // Direzione del salto: si ricorda insieme a "su", e si aggiorna finché il salto non parte
    const upWaiting = hasBuffered(f, 'up');
    const upPressed = (inp.up && !f.prevInput.up) || !!(inp.taps && inp.taps.up);
    const jumpDir = inputDir(inp) || (inp.taps && inp.taps.upDir) || 0;
    if (jumpDir ? (upWaiting || upPressed) : (upPressed && !upWaiting)) f.jumpDir = jumpDir;
    const pressed = (act) => (inp[act] && !f.prevInput[act]) || !!(inp.taps && inp.taps[act]);
    for (const act of ['punch', 'kick', 'special', 'up']) {
      if (pressed(act)) {
        const until = gameTime + (inp.taps && inp.taps[act] === 'stop' ? HITSTOP_BUFFER_BONUS : 0);
        // Non accorciare una pressione già registrata più a lungo (tocchi del guest nel fermo-immagine)
        f.buffer[act] = Math.max(f.buffer[act] || 0, until);
        if (act === 'punch') f.punchWithDown = !!inp.down;
        if (act === 'special') f.specialFromMotion = false;
      }
    }
    // Track quarter-circle forward (Down -> Forward + Punch = Special)
    const fwd = f.facing === 1 ? inp.right : inp.left;
    if (inp.down) f.dirHistory.push({ d: 'D', t: gameTime });
    else if (fwd) f.dirHistory.push({ d: 'F', t: gameTime });
    while (f.dirHistory.length > 0 && gameTime - f.dirHistory[0].t > 0.25) f.dirHistory.shift();

    if (pressed('punch')) {
      const hasD = f.dirHistory.some(h => h.d === 'D');
      const hasF = f.dirHistory.some(h => h.d === 'F');
      if (hasD && hasF) {
        f.buffer.special = gameTime;
        f.specialFromMotion = true;
        f.dirHistory.length = 0;
      }
    }
    f.prevInput = { ...inp };
  }

  function consumeBuffer(f, act) {
    if (hasBuffered(f, act)) {
      delete f.buffer[act];
      return true;
    }
    return false;
  }

  function hasBuffered(f, act) {
    const win = (mode === 'cpu' && f.slot === 1) ? CPU_BUFFER_WINDOW : BUFFER_WINDOW;
    return f.buffer[act] !== undefined && gameTime - f.buffer[act] <= win;
  }

  // SPEC premuto con la barra insufficiente: avvisa chi l'ha premuto invece di non fare nulla
  let lastNoMeterMs = 0;
  function showNoMeter(f) {
    const now = performance.now();
    if (now - lastNoMeterMs < 600) return;
    lastNoMeterMs = now;
    spawnPopup(f.x, f.y - 205, 'BARRA SCARICA!', '#9fb4c8');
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
        const projKind = f.cfg.projKind;
        projectiles.push({
          id: (nextProjId = (nextProjId % 65535) + 1),
          owner: f.slot,
          x: f.x + f.facing * 54,
          y: f.y - 114,
          vx: f.facing * 590,
          dir: f.facing,
          color: f.cfg.projColor,
          core: f.cfg.projCore,
          dmg: m.dmg,
          chip: m.chip,
          life: 2.2,
          kind: projKind
        });
        playSfx('special_' + projKind);
        emitNetEvent('special', { slot: f.slot, kind: projKind });
      }
      // Melee hitbox check
      else if (f.moveName !== 'special' && !f.moveHitDone &&
               f.stateTime >= m.startup && f.stateTime <= m.startup + m.active) {
        const hitX = f.x + f.facing * (m.reach * 0.65);
        const hitY = f.y + m.hitY;
        const foeCenterY = foe.y - (foe.state === 'crouch' ? 76 : 92);
        const foeHalfH = foe.state === 'crouch' ? 74 : 92;
        if (Math.abs(hitX - foe.x) < m.reach * 0.55 + 30 && Math.abs(hitY - foeCenterY) < foeHalfH) {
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
    const lowMeter = f.meter < MOVES.special.cost;
    if (lowMeter && consumeBuffer(f, 'special')) {
      const isLocalHuman = mode === '2p' || f.slot === 0;
      if (isLocalHuman && !f.specialFromMotion) showNoMeter(f);
    }
    // In aria SPEC resta in memoria e parte all'atterraggio, se è ancora recente
    if (!lowMeter && onGround && consumeBuffer(f, 'special')) {
      f.meter -= MOVES.special.cost;
      startAttack(f, 'special');
    } else if (consumeBuffer(f, 'punch')) {
      startAttack(f, (inp.down || f.punchWithDown) && onGround ? 'uppercut' : 'punch');
    } else if (consumeBuffer(f, 'kick')) {
      startAttack(f, 'kick');
    } else if (onGround) {
      if (consumeBuffer(f, 'up')) {
        f.vy = -940;
        const jumpDir = inputDir(inp) || f.jumpDir || 0;
        f.vx = jumpDir * JUMP_VX;
        f.jumpDir = 0;
        const isCpu = mode === 'cpu' && f.slot === 1;
        f.jumpGraceUntil = (jumpDir || isCpu) ? 0 : gameTime + JUMP_DIR_GRACE;
        f.state = 'jump';
        f.stateTime = 0;
        f.squashX = 0.82; f.squashY = 1.24;
        spawnDust(f.x, GROUND_Y, 6);
        playSfx(f.cfg.jumpSfx || 'jump');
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
    } else if (f.state === 'jump' && gameTime <= (f.jumpGraceUntil || 0) && inputDir(inp)) {
      f.vx = inputDir(inp) * JUMP_VX;
      f.jumpGraceUntil = 0;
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
    if (defender.y >= GROUND_Y - 2) {
      spawnDust(defender.x, GROUND_Y, blocked ? 4 : 6);
    }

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
      const foeCenterY = foe.y - (foe.state === 'crouch' ? 76 : 92);
      const foeHalfH = foe.state === 'crouch' ? 72 : 90;
      if (roundPhase === 'fight' && Math.abs(p.x - foe.x) < 40 && Math.abs(p.y - foeCenterY) < foeHalfH) {
        resolveHit(fighters[p.owner], foe, { dmg: p.dmg, chip: p.chip, kb: 320, stun: 0.3, tier: 'large', meter: 6 }, p.x, p.y);
        projectiles.splice(i, 1);
        continue;
      }

      if (p.life <= 0 || p.x < 0 || p.x > STAGE_W) projectiles.splice(i, 1);
    }
  }

  function applyHealFeedback(x, y) {
    playSfx('heal');
    spawnPopup(x, y - 14, '+25', '#4dff88');
    spawnSparks(x, y, '#ff6fa5', 14, 210);
    spawnSparks(x, y, '#6dff9c', 10, 180);
  }

  function spawnHealthBonus() {
    const z = Math.max(1, sceneZoom || 1);
    const midScreenX = (fighters[0].x + fighters[1].x) / 2 - cameraX;
    const screenMargin = 95;
    const visMinX = Math.max(100, cameraX + midScreenX + (screenMargin - midScreenX) / z);
    const visMaxX = Math.min(STAGE_W - 100, cameraX + midScreenX + (W - screenMargin - midScreenX) / z);
    const loX = Math.min(visMinX, visMaxX);
    const hiX = Math.max(visMinX, visMaxX);

    const minClearFromFighter = 115;
    const low = fighters[0].hp <= fighters[1].hp ? fighters[0] : fighters[1];
    const high = low === fighters[0] ? fighters[1] : fighters[0];
    const enforceFair = (high.hp - low.hp) > 10;
    const maxLeaderAdv = 90; // Leader can never be much closer than the trailing fighter

    const isFairAndClear = (cand) => {
      if (Math.abs(cand - fighters[0].x) < minClearFromFighter) return false;
      if (Math.abs(cand - fighters[1].x) < minClearFromFighter) return false;
      if (enforceFair && (Math.abs(cand - low.x) - Math.abs(cand - high.x)) > maxLeaderAdv) return false;
      return true;
    };

    // Random side (left or right of midpoint), keeping it fair and contestable
    const midWorldX = (fighters[0].x + fighters[1].x) / 2;
    const preferLeft = Math.random() < 0.5;
    const sideLo = preferLeft ? loX : Math.max(loX, midWorldX);
    const sideHi = preferLeft ? Math.min(hiX, midWorldX) : hiX;

    let chosenX = null;
    if (sideHi > sideLo + 10) {
      for (let i = 0; i < 24; i++) {
        const cand = sideLo + Math.random() * (sideHi - sideLo);
        if (isFairAndClear(cand)) { chosenX = cand; break; }
      }
    }
    if (chosenX === null) {
      for (let i = 0; i < 40; i++) {
        const cand = loX + Math.random() * Math.max(1, hiX - loX);
        if (isFairAndClear(cand)) { chosenX = cand; break; }
      }
    }
    if (chosenX === null) {
      // Fallback: pick visible X that maximizes clearance while penalizing unfair leader advantage
      let bestScore = -Infinity;
      for (let i = 0; i <= 24; i++) {
        const cand = loX + (hiX - loX) * (i / 24);
        const clear = Math.min(Math.abs(cand - fighters[0].x), Math.abs(cand - fighters[1].x));
        const adv = enforceFair ? Math.max(0, Math.abs(cand - low.x) - Math.abs(cand - high.x) - maxLeaderAdv) : 0;
        const score = clear - adv * 1.5;
        if (score > bestScore) {
          bestScore = score;
          chosenX = cand;
        }
      }
    }
    const chosenY = 178 + Math.random() * 44; // Always below HUD (even at 1.2x zoom) and reachable by normal jump
    healthBonusUsedThisRound = true;
    healthBonus = {
      x: Math.round(chosenX),
      y: Math.round(chosenY),
      life: 8.0,
      maxLife: 8.0,
      age: 0,
      cpuDelay: 0.25 + Math.random() * 0.25,
      cpuStealRoll: Math.random() < 0.5
    };
  }

  function updateHealthBonus(dt) {
    if (roundPhase !== 'fight') {
      healthBonus = null;
      return;
    }
    if (!healthBonusUsedThisRound && !healthBonus) {
      const f0Half = fighters[0].hp > 0 && fighters[0].hp <= 50;
      const f1Half = fighters[1].hp > 0 && fighters[1].hp <= 50;
      if (f0Half || f1Half) {
        spawnHealthBonus();
      }
    }
    if (!healthBonus) return;

    healthBonus.life -= dt;
    healthBonus.age += dt;
    if (healthBonus.life <= 0) {
      healthBonus = null;
      return;
    }

    // Check pickup collision with either alive fighter (closer fighter wins ties)
    const pickupR = 26;
    let picker = null;
    let bestD2 = Infinity;
    for (const f of fighters) {
      if (f.state === 'ko' || f.hp <= 0) continue;
      const minX = f.x - 36;
      const maxX = f.x + 36;
      const minY = f.y - (f.state === 'crouch' ? 148 : 186);
      const maxY = f.y - 8;
      const cx = Math.max(minX, Math.min(healthBonus.x, maxX));
      const cy = Math.max(minY, Math.min(healthBonus.y, maxY));
      const dx = healthBonus.x - cx;
      const dy = healthBonus.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 <= pickupR * pickupR && d2 < bestD2) {
        bestD2 = d2;
        picker = f;
      }
    }

    if (picker) {
      const bx = healthBonus.x;
      const by = healthBonus.y;
      picker.hp = Math.min(100, picker.hp + 25);
      picker.trailHp = Math.max(picker.trailHp, picker.hp);
      healthBonus = null;
      applyHealFeedback(bx, by);
      emitNetEvent('heal', { x: Math.round(bx), y: Math.round(by), slot: picker.slot });
    }
  }

  function endRound(winnerSlot) {
    roundPhase = 'ko';
    phaseTimer = 2.6;
    healthBonus = null;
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
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.shape !== 'dust') p.vy += 420 * dt;
      else p.vx *= 0.94;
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
    updateHealthBonus(dt);

    // Pushbox separation (no overlapping fighters or heads in melee)
    const dx = fighters[1].x - fighters[0].x;
    const minSep = 82;
    if (Math.abs(dx) < minSep && Math.abs(fighters[1].y - fighters[0].y) < 108) {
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
    const inAir = f.y < GROUND_Y - 4;

    // Ground shadow (soft double-layer oval for grounded feel)
    const airRatio = Math.max(0.35, 1 - (GROUND_Y - f.y) / 260);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(sx, GROUND_Y + 7, 48 * airRatio, 12 * airRatio, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath();
    ctx.ellipse(sx, GROUND_Y + 6, 34 * airRatio, 8 * airRatio, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(dir * f.squashX, f.squashY);

    // Pose & animation parameters
    const isCrouch = f.state === 'crouch';
    let crouchOff = isCrouch ? 30 : 0;
    let bodyLean = 0;
    let headTilt = 0;
    let bob = f.state === 'idle' && !inAir ? Math.sin(gameTime * 7.5 + f.slot * 1.4) * 3.5 :
              f.state === 'walk' && !inAir ? Math.abs(Math.sin(gameTime * 14)) * -6 : 0;
    const breath = (f.state === 'idle' && !inAir) ? Math.sin(gameTime * 3.8 + f.slot * 1.4) : 0;
    let walkCycle = f.state === 'walk' && !inAir ? Math.sin(gameTime * 14) : 0;
    let guardBob = Math.sin(gameTime * 7.5 + f.slot * 1.4) * 2.5;
    let punchExt = 0, kickExt = 0, upperExt = 0, specExt = 0;
    let inActive = false;
    const blockPose = f.state === 'block';

    if (f.state === 'attack' && f.moveName && MOVES[f.moveName]) {
      const m = MOVES[f.moveName];
      inActive = t >= m.startup && t <= m.startup + m.active;
      const p = inActive ? 1 : t < m.startup ? (t / m.startup) * 0.35 : Math.max(0, 1 - (t - m.startup - m.active) / m.recovery);
      if (f.moveName === 'punch') { punchExt = p; bodyLean = p * 0.16; headTilt = p * 0.10; }
      else if (f.moveName === 'kick') { kickExt = p; bodyLean = -p * 0.20; headTilt = -p * 0.08; }
      else if (f.moveName === 'uppercut') { upperExt = p; bodyLean = -p * 0.12; headTilt = -p * 0.14; }
      else if (f.moveName === 'special') { specExt = p; bodyLean = p * 0.22; headTilt = p * 0.12; }
    } else if (f.state === 'hitstun') {
      bodyLean = -0.26;
      headTilt = -0.24;
    } else if (f.state === 'ko') {
      ctx.translate(0, -18);
      ctx.rotate(-Math.PI / 2 * Math.min(1, t * 3.5));
      ctx.translate(0, 18);
    } else if (f.state === 'victory') {
      bob = Math.abs(Math.sin(gameTime * 9)) * -12;
      upperExt = 0.72;
      headTilt = -0.08;
    } else if (blockPose) {
      bodyLean = -0.10;
      headTilt = 0.12;
    }

    ctx.rotate(bodyLean);

    // --- 2-SEGMENT ARTICULATED LIMB & GEAR HELPERS ---
    const drawSeg = (x1, y1, x2, y2, w, color) => {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = w + 5;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    };

    const drawLeg = (hx, hy, kx, ky, fx, fy, shoeAngle) => {
      // Lower leg (skin + white sock near ankle)
      drawSeg(kx, ky, fx, fy, 11, c.skin);
      const sockX = kx + (fx - kx) * 0.52;
      const sockY = ky + (fy - ky) * 0.52;
      drawSeg(sockX, sockY, fx, fy, 11, '#f0f0f5');
      // Shorts thigh over knee
      drawSeg(hx, hy, kx, ky, 15, c.shorts);
      // 90s Sneaker
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(shoeAngle || 0);
      ctx.fillStyle = '#f4f4f8';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-8, -6, 24, 11, [4, 7, 3, 3]);
      ctx.fill();
      ctx.stroke();
      // Team stripe on sneaker
      ctx.fillStyle = c.jersey;
      ctx.fillRect(-3, -3, 12, 4);
      // Rubber sole
      ctx.fillStyle = '#222';
      ctx.fillRect(-7, 3, 22, 3);
      ctx.restore();
    };

    const torsoStyle = c.torsoStyle || 'tshirt';
    const sleeveMode = (torsoStyle === 'hoodie' || torsoStyle === 'trackjacket') ? 'long' : 'short';
    const hasArmband = !!(c.accessories && c.accessories.includes('armband'));

    const drawArm = (sx0, sy0, ex, ey, hx, hy, fistSize, highlight, isFront, slvMode) => {
      const longSlv = (slvMode || sleeveMode) === 'long';
      const dx = ex - sx0;
      const dy = ey - sy0;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;

      // Short sleeve covers ~70% of upper arm; long sleeve covers full upper arm + forearm with ribbed cuff
      const slvFrac = longSlv ? 1.0 : 0.70;
      const mx = sx0 + dx * slvFrac;
      const my = sy0 + dy * slvFrac;

      // Lower upper-arm (skin emerging from short sleeve to elbow)
      if (!longSlv) {
        drawSeg(mx, my, ex, ey, 11, c.skin);
      }

      // Jersey sleeve: tapered quad blended cleanly into shoulder (no black cap on chest)
      const r0 = isFront ? 7.4 : 6.6;
      const r1 = longSlv ? 6.2 : 6.4;
      const sAx = sx0 + nx * r0, sAy = sy0 + ny * r0;
      const sBx = sx0 - nx * r0, sBy = sy0 - ny * r0;
      const cAx = mx + nx * r1,  cAy = my + ny * r1;
      const cBx = mx - nx * r1,  cBy = my - ny * r1;

      ctx.save();
      ctx.beginPath();
      if (isFront) {
        // Soft shoulder fill tucked into torso without an outline around the shoulder end
        ctx.moveTo(sAx, sAy);
        ctx.quadraticCurveTo(sx0 - ux * 4.5, sy0 - uy * 4.5, sBx, sBy);
        ctx.lineTo(cBx, cBy);
        ctx.quadraticCurveTo(mx + ux * (longSlv ? 5.0 : 2.2), my + uy * (longSlv ? 5.0 : 2.2), cAx, cAy);
        ctx.closePath();
      } else {
        ctx.moveTo(sAx, sAy);
        ctx.lineTo(cAx, cAy);
        ctx.quadraticCurveTo(mx + ux * (longSlv ? 5.0 : 2.2), my + uy * (longSlv ? 5.0 : 2.2), cBx, cBy);
        ctx.lineTo(sBx, sBy);
        ctx.closePath();
      }
      ctx.fillStyle = c.jersey;
      ctx.fill();

      // Sleeve interior details & shading (clipped to sleeve)
      ctx.save();
      ctx.clip();
      // Calcetto jersey contrast cuff trim on short sleeves (tshirt, polo_kit, chevron_kit, layered_tee)
      if (!longSlv && (torsoStyle === 'tshirt' || torsoStyle === 'polo_kit' || torsoStyle === 'chevron_kit' || torsoStyle === 'layered_tee')) {
        const trimT = (torsoStyle === 'chevron_kit' || torsoStyle === 'layered_tee') ? 0.68 : 0.72;
        const trX = sx0 + (mx - sx0) * trimT;
        const trY = sy0 + (my - sy0) * trimT;
        const padW = r0 + 4;
        ctx.fillStyle = (torsoStyle === 'layered_tee') ? c.jerseyDark : c.accent;
        ctx.beginPath();
        ctx.moveTo(trX + nx * padW, trY + ny * padW);
        ctx.lineTo(mx + ux * 6 + nx * padW, my + uy * 6 + ny * padW);
        ctx.lineTo(mx + ux * 6 - nx * padW, my + uy * 6 - ny * padW);
        ctx.lineTo(trX - nx * padW, trY - ny * padW);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = (torsoStyle === 'layered_tee') ? '#f4f4f8' : '#111';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(trX + nx * padW, trY + ny * padW);
        ctx.lineTo(trX - nx * padW, trY - ny * padW);
        ctx.stroke();
        if (torsoStyle === 'chevron_kit') {
          // Bicolor dark stripe above yellow cuff trim for Praffè
          const darkT = 0.50;
          const dX = sx0 + (mx - sx0) * darkT;
          const dY = sy0 + (my - sy0) * darkT;
          ctx.fillStyle = c.jerseyDark;
          ctx.beginPath();
          ctx.moveTo(dX + nx * padW, dY + ny * padW);
          ctx.lineTo(trX + nx * padW, trY + ny * padW);
          ctx.lineTo(trX - nx * padW, trY - ny * padW);
          ctx.lineTo(dX - nx * padW, dY - ny * padW);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#111';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(trX + nx * padW, trY + ny * padW);
          ctx.lineTo(trX - nx * padW, trY - ny * padW);
          ctx.stroke();
        }
      }
      // Trackjacket white twin stripe along outer upper sleeve
      if (torsoStyle === 'trackjacket' && longSlv) {
        const distA = Math.hypot(sAx - 0, sAy - (shY + 18));
        const distB = Math.hypot(sBx - 0, sBy - (shY + 18));
        const outSign = distA > distB ? 1 : -1;
        ctx.strokeStyle = '#f4f4f8';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'butt';
        for (const off of [2.1, 5.2]) {
          ctx.beginPath();
          ctx.moveTo(sx0 + nx * outSign * off, sy0 + ny * outSign * off);
          ctx.lineTo(mx + nx * outSign * (off * 0.9), my + ny * outSign * (off * 0.9));
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(0, 0, 0, 0.20)';
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.lineTo(mx, my);
      ctx.lineTo(cAx, cAy);
      ctx.lineTo(sAx, sAy);
      ctx.closePath();
      ctx.fill();
      if (f.flashTimer > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.52)';
        ctx.fillRect(Math.min(sx0, mx) - 14, Math.min(sy0, my) - 14, Math.abs(mx - sx0) + 28, Math.abs(my - sy0) + 28);
      }
      ctx.restore();

      // Sleeve outline (>= 2.5px): outer edge + cuff + armpit edge, leaving shoulder seam open on front arm
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (isFront) {
        // Determine which side (A or B) is inner/chest vs outer/deltoid relative to torso center (0, shY + 18)
        const distA = Math.hypot(sAx - 0, sAy - (shY + 18));
        const distB = Math.hypot(sBx - 0, sBy - (shY + 18));
        const aIsInner = distA < distB;
        const innerT = 0.22;
        const startAx = aIsInner ? sAx + (cAx - sAx) * innerT : sAx;
        const startAy = aIsInner ? sAy + (cAy - sAy) * innerT : sAy;
        const startBx = aIsInner ? sBx : sBx + (cBx - sBx) * innerT;
        const startBy = aIsInner ? sBy : sBy + (cBy - sBy) * innerT;
        ctx.beginPath();
        ctx.moveTo(startAx, startAy);
        ctx.lineTo(cAx, cAy);
        ctx.quadraticCurveTo(mx + ux * (longSlv ? 5.0 : 2.2), my + uy * (longSlv ? 5.0 : 2.2), cBx, cBy);
        ctx.lineTo(startBx, startBy);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(sAx, sAy);
        ctx.lineTo(cAx, cAy);
        ctx.quadraticCurveTo(mx + ux * (longSlv ? 5.0 : 2.2), my + uy * (longSlv ? 5.0 : 2.2), cBx, cBy);
        ctx.lineTo(sBx, sBy);
        ctx.stroke();
      }
      ctx.restore();

      // Bold Captain Armband wrapped OVER the front sleeve (vivid contrast + 2.6px border + upright "C")
      if (hasArmband && isFront && !longSlv) {
        const slvLen = len * slvFrac;
        const midD = slvLen * 0.56;
        const halfH = Math.min(slvLen * 0.36, 5.2);
        const a0x = sx0 + ux * (midD - halfH), a0y = sy0 + uy * (midD - halfH);
        const a1x = sx0 + ux * (midD + halfH), a1y = sy0 + uy * (midD + halfH);
        const bandW = r0 + 0.9;
        // High contrast against both jersey and trim: white on green Fauni, gold on red Calonno
        const bandColor = c.teamKey === 'fauni' ? '#ffffff' : '#ffd43b';
        ctx.save();
        ctx.fillStyle = bandColor;
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(a0x + nx * bandW, a0y + ny * bandW);
        ctx.lineTo(a1x + nx * bandW, a1y + ny * bandW);
        ctx.lineTo(a1x - nx * bandW, a1y - ny * bandW);
        ctx.lineTo(a0x - nx * bandW, a0y - ny * bandW);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Bold upright "C" centered on armband (un-mirrored for facing=-1)
        const cxB = sx0 + ux * midD;
        const cyB = sy0 + uy * midD;
        ctx.translate(cxB, cyB);
        if (dir < 0) ctx.scale(-1, 1);
        ctx.fillStyle = '#111';
        ctx.font = '900 8.5px "Arial Black", Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('C', 0, 0.5);
        ctx.restore();
      }

      // Forearm & wrist: long sleeve + ribbed cuff OR skin + wrist tape
      if (longSlv) {
        drawSeg(ex, ey, hx, hy, 11, c.jersey);
        // Trackjacket outer stripe continuing on forearm
        if (torsoStyle === 'trackjacket') {
          const fdx = hx - ex, fdy = hy - ey;
          const flen = Math.hypot(fdx, fdy) || 1;
          const fnx = -fdy / flen, fny = fdx / flen;
          ctx.save();
          ctx.strokeStyle = '#f4f4f8';
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'butt';
          ctx.beginPath();
          ctx.moveTo(ex + fnx * 2.2, ey + fny * 2.2);
          ctx.lineTo(ex + fdx * 0.72 + fnx * 2.2, ey + fdy * 0.72 + fny * 2.2);
          ctx.stroke();
          ctx.restore();
        }
        // Ribbed cuff at wrist
        const wx = ex + (hx - ex) * 0.68;
        const wy = ey + (hy - ey) * 0.68;
        drawSeg(wx, wy, hx, hy, 11.5, c.jerseyDark);
      } else {
        // Forearm (skin)
        drawSeg(ex, ey, hx, hy, 10.5, c.skin);
        // Wrist tape
        const wx = ex + (hx - ex) * 0.72;
        const wy = ey + (hy - ey) * 0.72;
        drawSeg(wx, wy, hx, hy, 11, c.accent);
      }
      // Fist ("B - nocche"): rounded square oriented along forearm, 3 knuckle notches, lower shadow, >=2.5px outline
      const r = fistSize || 8.5;
      const fw = r * 2.0;
      const fh = r * 1.75;
      const frad = fh * 0.35;
      const fAng = Math.atan2(hy - ey, hx - ex);

      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(fAng + Math.PI / 2);

      const traceFist = () => {
        ctx.beginPath();
        ctx.roundRect(-fw / 2, -fh / 2, fw, fh, frad);
      };

      traceFist();
      ctx.fillStyle = highlight ? c.accent : c.skin;
      ctx.fill();

      // Clipped interior: lower shadow band, knuckle ridge highlight, 3 dark finger notches
      ctx.save();
      ctx.clip();
      // Lower shadow band (wrist/base side, matches body cel-shading)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.fillRect(-fw / 2 - 2, fh * 0.16, fw + 4, fh * 0.42);
      // Upper knuckle highlight (stronger when move is highlighted/active)
      ctx.fillStyle = highlight ? 'rgba(255, 255, 255, 0.46)' : 'rgba(255, 255, 255, 0.30)';
      ctx.fillRect(-fw / 2 - 2, -fh / 2, fw + 4, fh * 0.24);
      // 3 dark knuckle notches (~40% of fist height, >= 2px wide for 667x330 phone readability)
      ctx.strokeStyle = '#111';
      ctx.lineWidth = r >= 10 ? 2.2 : 2.05;
      ctx.lineCap = 'round';
      for (const nxFrac of [-0.25, 0, 0.25]) {
        const kx = fw * nxFrac;
        ctx.beginPath();
        ctx.moveTo(kx, -fh / 2);
        ctx.lineTo(kx, -fh / 2 + fh * 0.40);
        ctx.stroke();
      }
      if (f.flashTimer > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fillRect(-fw / 2 - 2, -fh / 2 - 2, fw + 4, fh + 4);
      }
      ctx.restore();

      // Crisp comic outline (>= 2.5px)
      traceFist();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    };

    const hipY = -64 + crouchOff + bob;
    const shY = -126 + crouchOff + bob;

    // --- LEGS (2-segment knees + sneakers, aligned to wider hips) ---
    if (inAir && kickExt < 0.2) {
      // Mid-air tucked fighting pose
      drawLeg(-12, hipY, -26, hipY + 20, -18, hipY + 42, 0.35);
      drawLeg(12, hipY, 26, hipY + 16, 16, hipY + 38, 0.25);
    } else {
      // Back leg
      const bKneeX = -17 - walkCycle * 10;
      const bKneeY = isCrouch ? -20 : -32 + bob * 0.3;
      const bFootX = -22 - walkCycle * 18;
      const bFootY = -5;
      drawLeg(-12, hipY, bKneeX, bKneeY, bFootX, bFootY, 0);

      // Front leg (or high side-kick!)
      if (kickExt > 0.15) {
        const kReach = 24 + kickExt * 58;
        const kLift = kickExt * 26;
        const fkX = 18 + kReach * 0.48;
        const fkY = hipY - kLift * 0.55;
        const ffX = 18 + kReach;
        const ffY = hipY - kLift;
        // Kick motion arc during active frames
        if (inActive) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 245, 160, 0.72)';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(12, hipY + 8, kReach, -0.55, 0.35);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(12, hipY + 8, kReach + 4, -0.45, 0.22);
          ctx.stroke();
          ctx.restore();
        }
        drawLeg(12, hipY, fkX, fkY, ffX, ffY, -0.35);
      } else {
        const fKneeX = 20 + walkCycle * 12;
        const fKneeY = isCrouch ? -22 : -32 + bob * 0.3;
        const fFootX = 22 + walkCycle * 18;
        const fFootY = -5;
        drawLeg(12, hipY, fKneeX, fKneeY, fFootX, fFootY, 0);
      }
    }

    // --- BACK ARM (2-segment, anchored to wider shoulder x=-19) ---
    if (blockPose) {
      drawArm(-16, shY + 9, 8, shY + 20, 26, shY - 8, 9, true);
    } else if (specExt > 0.15) {
      drawArm(-15, shY + 9, 12 + specExt * 16, shY + 16, 28 + specExt * 30, shY + 5, 9.5, true);
    } else if (punchExt > 0.15) {
      // Chambered back hand at hip during punch
      drawArm(-19, shY + 9, -31, shY + 30, -15, hipY - 4, 8.5, false);
    } else {
      // Fighting stance rear guard
      drawArm(-19, shY + 9, -27 - walkCycle * 5, shY + 32, -5 + walkCycle * 6, shY + 16 + guardBob, 8.5, false);
    }

    // --- SHORTS WAISTBAND ---
    ctx.fillStyle = c.shorts;
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-23, hipY - 8, 46, 18, 6);
    ctx.fill();
    ctx.stroke();

    // --- BACK HOOD / STAND-UP COLLAR (drawn BEFORE head so face/neck alignment stays untouched) ---
    if (torsoStyle === 'hoodie') {
      ctx.save();
      ctx.fillStyle = c.jerseyDark;
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-22, shY + 2);
      ctx.bezierCurveTo(-24, shY - 8, -16, shY - 14, -5, shY - 11);
      ctx.bezierCurveTo(4, shY - 9, 13, shY - 11, 18, shY - 6);
      ctx.bezierCurveTo(21, shY - 3, 20, shY + 3, 15, shY + 6);
      ctx.lineTo(-18, shY + 6);
      ctx.closePath();
      ctx.fill();
      if (f.flashTimer > 0) {
        ctx.save();
        ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.52)';
        ctx.fillRect(-26, shY - 16, 52, 24);
        ctx.restore();
      }
      ctx.stroke();
      ctx.restore();
    } else if (torsoStyle === 'trackjacket') {
      ctx.save();
      ctx.fillStyle = c.jerseyDark;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-16, shY + 2);
      ctx.lineTo(-15, shY - 10);
      ctx.quadraticCurveTo(0, shY - 13, 15, shY - 10);
      ctx.lineTo(16, shY + 2);
      ctx.closePath();
      ctx.fill();
      // White inner collar trim
      ctx.strokeStyle = '#f4f4f8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-13.5, shY - 8);
      ctx.quadraticCurveTo(0, shY - 10.5, 13.5, shY - 8);
      ctx.stroke();
      if (f.flashTimer > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.52)';
        ctx.fillRect(-16, shY - 13, 32, 16);
      }
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-16, shY + 2);
      ctx.lineTo(-15, shY - 10);
      ctx.quadraticCurveTo(0, shY - 13, 15, shY - 10);
      ctx.lineTo(16, shY + 2);
      ctx.stroke();
      ctx.restore();
    }

    // --- CAPTAIN HEAD (full uncut transparent cutout + real neck, pivoted at collar & squash-compensated) ---
    const headImg = imgHeads[f.rosterKey];
    const neckPivotX = 0;
    const neckPivotY = shY + 2;
    const headW = 44 * (c.headScale || 1);
    const headH = (headImg && headImg.complete && headImg.naturalWidth > 0)
      ? headW * (headImg.naturalHeight / headImg.naturalWidth)
      : 62;

    ctx.save();
    ctx.translate(neckPivotX, neckPivotY);
    ctx.scale(1 / f.squashX, 1 / f.squashY);
    ctx.rotate(headTilt);

    if (headImg && headImg.complete && headImg.naturalWidth > 0) {
      ctx.save();
      if ((c.headFacing || 1) < 0) ctx.scale(-1, 1);
      if (f.flashTimer > 0) ctx.filter = 'brightness(2.1)';
      // Raddrizza il viso del poster: l'asse fronte-mento diventa parallelo all'asse del busto.
      // La rotazione avviene in coordinate dell'immagine (dopo l'eventuale specchiatura) attorno al mento,
      // che resta appoggiato allo scollo (CHIN_Y sopra il pivot); il collo sotto finisce dentro la maglia.
      const CHIN_Y = -4.5;
      ctx.translate(0, CHIN_Y);
      ctx.rotate(-(c.headAxisDeg || 0) * Math.PI / 180);
      ctx.drawImage(headImg, -(c.chinU ?? 0.5) * headW, -(c.chinV ?? 0.77) * headH, headW, headH);
      ctx.filter = 'none';
      ctx.restore();
    } else {
      ctx.fillStyle = c.skin;
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, -28, 20, 25, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // --- ORGANIC 3/4 ATHLETIC TORSO (rounded shoulders, trapezius, tapered waist, idle breath ±1px) ---
    const bFront = breath * 1.0;
    const bBack = breath * 0.6;
    const bLift = breath * 0.5;
    const traceTorso = () => {
      ctx.beginPath();
      // U-neck scoop anchored to neck pivot (unchanged attachment for headAxisDeg/chinU/chinV)
      ctx.moveTo(-11, shY - 3);
      ctx.bezierCurveTo(-5, shY + 9, 7, shY + 9, 12, shY - 3);
      // Front trapezius -> rounded front deltoid (slight 3/4 fuller front chest)
      ctx.bezierCurveTo(18, shY - 3 - bLift * 0.7, 26 + bFront * 0.6, shY - 1 - bLift, 28 + bFront, shY + 9);
      // Front chest/ribcage tapering organically to waist
      ctx.bezierCurveTo(29 + bFront, shY + 22, 24 + bFront * 0.3, hipY - 12, 21, hipY + 2);
      // Shirt hem draped over shorts waistband (subtle 3/4 bias)
      ctx.quadraticCurveTo(2, hipY + 8, -21, hipY + 2);
      // Rear waist -> dorsal/lat curve -> rounded rear shoulder
      ctx.bezierCurveTo(-23, hipY - 14, -27.5 - bBack, shY + 22, -26.5 - bBack, shY + 8);
      // Rear rounded deltoid -> rear trapezius back to neck
      ctx.bezierCurveTo(-25 - bBack * 0.7, shY - 1 - bLift, -17, shY - 3 - bLift * 0.6, -11, shY - 3);
      ctx.closePath();
    };

    // Reusable team crest & un-mirrored Anton kitNumber helpers for calcetto kits
    const drawTeamCrest = (crX, crY) => {
      ctx.save();
      ctx.translate(crX, crY);
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (c.teamKey === 'fauni') {
        // Stylized Fauni curved horns + head crest in gold
        ctx.fillStyle = '#ffd43b';
        ctx.beginPath();
        ctx.moveTo(-5.5, -5.5);
        ctx.quadraticCurveTo(-5, -1, -2.5, 0);
        ctx.lineTo(-3.5, 4.5);
        ctx.quadraticCurveTo(0, 6.2, 3.5, 4.5);
        ctx.lineTo(2.5, 0);
        ctx.quadraticCurveTo(5, -1, 5.5, -5.5);
        ctx.quadraticCurveTo(3.2, -1.8, 0, -1.8);
        ctx.quadraticCurveTo(-3.2, -1.8, -5.5, -5.5);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
      } else {
        // Golden Latin cross crest (from Padre Calonno mascot on locandina)
        ctx.fillStyle = '#ffd43b';
        ctx.beginPath();
        ctx.moveTo(-1.9, -6);
        ctx.lineTo(1.9, -6);
        ctx.lineTo(1.9, -2.2);
        ctx.lineTo(5.2, -2.2);
        ctx.lineTo(5.2, 1.3);
        ctx.lineTo(1.9, 1.3);
        ctx.lineTo(1.9, 6.2);
        ctx.lineTo(-1.9, 6.2);
        ctx.lineTo(-1.9, 1.3);
        ctx.lineTo(-5.2, 1.3);
        ctx.lineTo(-5.2, -2.2);
        ctx.lineTo(-1.9, -2.2);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
      }
      ctx.restore();
    };

    const drawKitNumber = (nx, ny) => {
      if (c.kitNumber == null) return;
      ctx.save();
      ctx.translate(nx, ny);
      if (dir < 0) ctx.scale(-1, 1);
      ctx.font = '900 18px Anton, Impact, "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3.6;
      ctx.strokeText(String(c.kitNumber), 0, 0);
      ctx.fillStyle = c.accent;
      ctx.fillText(String(c.kitNumber), 0, 0);
      ctx.restore();
    };

    ctx.save();
    traceTorso();
    ctx.fillStyle = c.jersey;
    ctx.fill();

    // Clip jersey details & curved cel-shading inside torso
    ctx.save();
    ctx.clip();
    if (torsoStyle === 'tshirt') {
      // Athletic calcetto side panels under armpits in jerseyDark (gives volume while keeping team color dominant)
      ctx.fillStyle = c.jerseyDark;
      // Rear underarm panel
      ctx.beginPath();
      ctx.moveTo(-29, shY + 11);
      ctx.quadraticCurveTo(-15, shY + 32, -13, hipY + 12);
      ctx.lineTo(-34, hipY + 12);
      ctx.closePath();
      ctx.fill();
      // Front underarm panel
      ctx.beginPath();
      ctx.moveTo(30 + bFront, shY + 12);
      ctx.quadraticCurveTo(18, shY + 32, 16, hipY + 12);
      ctx.lineTo(34, hipY + 12);
      ctx.closePath();
      ctx.fill();
    } else if (torsoStyle === 'layered_tee') {
      // Vintage diagonal sash kit for IL MAC (dominant red + dark burgundy sash framed by bold white borders)
      ctx.fillStyle = c.jerseyDark;
      ctx.beginPath();
      ctx.moveTo(-30, shY + 1);
      ctx.lineTo(-14, shY - 3);
      ctx.lineTo(30, hipY - 2);
      ctx.lineTo(24, hipY + 14);
      ctx.lineTo(-30, shY + 18);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f4f4f8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-14, shY - 3);
      ctx.lineTo(30, hipY - 2);
      ctx.moveTo(-30, shY + 18);
      ctx.lineTo(14, hipY + 14);
      ctx.stroke();
    } else if (torsoStyle === 'polo_kit') {
      // 90s "Presidente" vertical stripes calcetto kit for EL PRESY (dominant green + bold dark green stripes)
      ctx.fillStyle = c.jerseyDark;
      ctx.beginPath();
      ctx.moveTo(-22, shY - 8);
      ctx.lineTo(-10, shY - 8);
      ctx.quadraticCurveTo(-9, shY + 30, -10, hipY + 12);
      ctx.lineTo(-22, hipY + 12);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(12, shY - 8);
      ctx.lineTo(23, shY - 8);
      ctx.quadraticCurveTo(22, shY + 30, 19, hipY + 12);
      ctx.lineTo(11, hipY + 12);
      ctx.closePath();
      ctx.fill();
    } else if (torsoStyle === 'chevron_kit') {
      // 90s retro V-chevron chest kit for PRAFFÈ (dominant green + bold dark green & yellow V across chest)
      ctx.fillStyle = c.jerseyDark;
      ctx.beginPath();
      ctx.moveTo(-32, shY + 11);
      ctx.lineTo(1, shY + 23);
      ctx.lineTo(32, shY + 11);
      ctx.lineTo(32, shY + 20);
      ctx.lineTo(1, shY + 32);
      ctx.lineTo(-32, shY + 20);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 4.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-32, shY + 20);
      ctx.lineTo(1, shY + 32);
      ctx.lineTo(32, shY + 20);
      ctx.stroke();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-32, shY + 22.2);
      ctx.lineTo(1, shY + 34.2);
      ctx.lineTo(32, shY + 22.2);
      ctx.stroke();
    } else if (torsoStyle === 'hoodie') {
      // Ribbed sweatshirt waist hem
      ctx.fillStyle = c.jerseyDark;
      ctx.fillRect(-32, hipY - 8, 64, 20);
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-26, hipY - 8);
      ctx.quadraticCurveTo(2, hipY - 5.5, 26, hipY - 8);
      ctx.stroke();
      // Kangaroo pocket (bold trapezoid, readable at 667x330)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.beginPath();
      ctx.moveTo(-9, hipY - 25);
      ctx.lineTo(13, hipY - 25);
      ctx.lineTo(17, hipY - 8);
      ctx.lineTo(-14, hipY - 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-14, hipY - 8);
      ctx.lineTo(-9, hipY - 25);
      ctx.lineTo(13, hipY - 25);
      ctx.lineTo(17, hipY - 8);
      ctx.stroke();
    } else if (torsoStyle === 'trackjacket') {
      // Ribbed jacket hem
      ctx.fillStyle = c.jerseyDark;
      ctx.fillRect(-32, hipY - 8, 64, 20);
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-26, hipY - 8);
      ctx.quadraticCurveTo(2, hipY - 5.5, 26, hipY - 8);
      ctx.stroke();
      // Twin white shoulder stripes (matching locandina.jpg)
      ctx.strokeStyle = '#f4f4f8';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (const dy of [0, 4.4]) {
        // Front shoulder stripe
        ctx.beginPath();
        ctx.moveTo(12, shY - 1 + dy);
        ctx.quadraticCurveTo(21, shY + 1 + dy, 29 + bFront, shY + 9 + dy);
        ctx.stroke();
        // Back shoulder stripe
        ctx.beginPath();
        ctx.moveTo(-11, shY - 1 + dy);
        ctx.quadraticCurveTo(-20, shY + 1 + dy, -27 - bBack, shY + 8 + dy);
        ctx.stroke();
      }
      // Open V-collar white undershirt triangle
      ctx.fillStyle = '#f4f4f8';
      ctx.beginPath();
      ctx.moveTo(-11, shY - 5);
      ctx.lineTo(12, shY - 5);
      ctx.lineTo(2, shY + 15);
      ctx.closePath();
      ctx.fill();
    }

    // Curved back shadow band (replaces flat rectangle; follows 3/4 dorsal & waist contour)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    ctx.beginPath();
    ctx.moveTo(-11, shY - 8);
    ctx.bezierCurveTo(-7, shY + 14, -12, shY + 38, -9, hipY + 12);
    ctx.lineTo(-36, hipY + 12);
    ctx.lineTo(-36, shY - 8);
    ctx.closePath();
    ctx.fill();

    // Curved lower-torso / hem shadow band for 3D volume
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.beginPath();
    ctx.moveTo(-26, hipY - 9);
    ctx.quadraticCurveTo(3, hipY - 2, 28, hipY - 9);
    ctx.lineTo(28, hipY + 12);
    ctx.lineTo(-26, hipY + 12);
    ctx.closePath();
    ctx.fill();

    // Bold neck cast shadow below U-neck scoop (grounds head onto jersey)
    if (torsoStyle !== 'trackjacket') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.beginPath();
      ctx.moveTo(-13, shY - 3);
      ctx.bezierCurveTo(-5, shY + 14, 7, shY + 14, 14, shY - 3);
      ctx.lineTo(14, shY - 8);
      ctx.lineTo(-13, shY - 8);
      ctx.closePath();
      ctx.fill();
    }

    // Thick contrast crew-neck collar, team crest & large chest kitNumber for calcetto jersey (tshirt)
    if (torsoStyle === 'tshirt') {
      const collarDepth = c.wideCollar ? 17.2 : 13.5;
      ctx.fillStyle = c.wideCollar ? '#f4f4f8' : c.accent;
      ctx.beginPath();
      ctx.moveTo(-14, shY - 4);
      ctx.bezierCurveTo(-5, shY + collarDepth, 7, shY + collarDepth, 15, shY - 4);
      ctx.lineTo(15, shY - 10);
      ctx.lineTo(-14, shY - 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = c.wideCollar ? 2.8 : 2.5;
      ctx.beginPath();
      ctx.moveTo(-13.5, shY - 2);
      ctx.bezierCurveTo(-5, shY + collarDepth, 7, shY + collarDepth, 14.5, shY - 2);
      ctx.stroke();

      drawTeamCrest(5.5, shY + 25);
      drawKitNumber(0.5, shY + 44.5);
    }

    // Layered white crew-neck undershirt + crest + big number for IL MAC (layered_tee)
    if (torsoStyle === 'layered_tee') {
      ctx.fillStyle = '#f4f4f8';
      ctx.beginPath();
      ctx.moveTo(-14, shY - 4);
      ctx.bezierCurveTo(-5, shY + 14.5, 7, shY + 14.5, 15, shY - 4);
      ctx.lineTo(15, shY - 10);
      ctx.lineTo(-14, shY - 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-13.5, shY - 2);
      ctx.bezierCurveTo(-5, shY + 14.5, 7, shY + 14.5, 14.5, shY - 2);
      ctx.stroke();

      drawTeamCrest(9, shY + 27.5);
      drawKitNumber(0.5, shY + 45.5);
    }

    // 90s Polo placket + crest + big number for EL PRESY (polo_kit)
    if (torsoStyle === 'polo_kit') {
      // Open V-placket below collar
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.moveTo(-2, shY + 7);
      ctx.lineTo(4.5, shY + 7);
      ctx.lineTo(1.2, shY + 18);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-2.5, shY + 7);
      ctx.lineTo(1.2, shY + 18.5);
      ctx.lineTo(5, shY + 7);
      ctx.stroke();

      drawTeamCrest(8, shY + 25.5);
      drawKitNumber(0.5, shY + 44.5);
    }

    // Retro chevron kit collar, crest & big number for PRAFFÈ (chevron_kit)
    if (torsoStyle === 'chevron_kit') {
      // Dark green ribbed crew-neck collar (keeps gold chain vivid over green)
      ctx.fillStyle = c.jerseyDark;
      ctx.beginPath();
      ctx.moveTo(-14, shY - 4);
      ctx.bezierCurveTo(-5, shY + 12, 7, shY + 12, 15, shY - 4);
      ctx.lineTo(15, shY - 10);
      ctx.lineTo(-14, shY - 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-13.5, shY - 2);
      ctx.bezierCurveTo(-5, shY + 12, 7, shY + 12, 14.5, shY - 2);
      ctx.stroke();

      drawTeamCrest(10, shY + 38);
      drawKitNumber(-1.5, shY + 46.5);
    }

    // Trackjacket central zip & open V-collar seams (inside clip so edges stay razor-clean)
    if (torsoStyle === 'trackjacket') {
      // Bold central zip (thick black casing + bright zip line, readable at 667x330)
      ctx.lineCap = 'butt';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(2, shY + 14);
      ctx.lineTo(2, hipY + 10);
      ctx.stroke();
      ctx.strokeStyle = '#eef2f7';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(2, shY + 15);
      ctx.lineTo(2, hipY + 9);
      ctx.stroke();
      // Open V-collar lapel lines
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2.8;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-11, shY - 4);
      ctx.lineTo(2, shY + 15);
      ctx.lineTo(12, shY - 4);
      ctx.stroke();
    }

    // Curved front rim highlight along front shoulder & chest edge
    ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
    ctx.beginPath();
    ctx.moveTo(13, shY - 5);
    ctx.bezierCurveTo(24, shY - 2, 31 + bFront, shY + 10, 29 + bFront, shY + 34);
    ctx.lineTo(22 + bFront, shY + 34);
    ctx.bezierCurveTo(23 + bFront, shY + 14, 18, shY + 2, 11, shY - 1);
    ctx.closePath();
    ctx.fill();

    // Hit flash on torso
    if (f.flashTimer > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.52)';
      ctx.fillRect(-34, shY - 12, 68, hipY - shY + 26);
    }
    ctx.restore();

    // Crisp comic outline around torso (re-traced so it never gets overwritten)
    traceTorso();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();

    // 90s folded black polo collar flaps for EL PRESY (folded downward onto upper chest, head anchor untouched)
    if (torsoStyle === 'polo_kit') {
      ctx.save();
      ctx.fillStyle = '#181a20';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2.8;
      ctx.lineJoin = 'round';
      // Rear/left collar flap
      ctx.beginPath();
      ctx.moveTo(-12.5, shY - 3);
      ctx.lineTo(-17, shY + 5.5);
      ctx.lineTo(-4.5, shY + 11.5);
      ctx.lineTo(-1, shY + 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Front/right collar flap
      ctx.beginPath();
      ctx.moveTo(13.5, shY - 3);
      ctx.lineTo(18, shY + 5.5);
      ctx.lineTo(6, shY + 11.5);
      ctx.lineTo(2.5, shY + 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Hoodie front collar fold & chunky static drawstrings (drawn over torso outline, >= 2.5px)
    if (torsoStyle === 'hoodie') {
      ctx.save();
      ctx.fillStyle = c.jersey;
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-15, shY - 3);
      ctx.bezierCurveTo(-7, shY + 9, 8, shY + 9, 15, shY - 3);
      ctx.bezierCurveTo(17, shY + 3, 10, shY + 13, 1, shY + 13);
      ctx.bezierCurveTo(-9, shY + 13, -17, shY + 3, -15, shY - 3);
      ctx.closePath();
      ctx.fill();
      if (f.flashTimer > 0) {
        ctx.save();
        ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.52)';
        ctx.fillRect(-18, shY - 6, 36, 22);
        ctx.restore();
      }
      ctx.stroke();
      // Chunky static drawstrings (2.5px inner cord + 5px outline, zero swing)
      ctx.lineCap = 'round';
      for (const lx of [-4, 6]) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(lx, shY + 10);
        ctx.lineTo(lx, shY + 25);
        ctx.stroke();
        ctx.strokeStyle = '#eef0f5';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(lx, shY + 10);
        ctx.lineTo(lx, shY + 25);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Accessories (e.g. gold chain cleanly below U-neck scoop; contrasted over jersey collar trim or hoodie)
    if (c.accessories && c.accessories.includes('chain')) {
      if (torsoStyle === 'layered_tee') {
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0.5, shY + 7.5, 13.5, 0.12, Math.PI - 0.12);
        ctx.stroke();
      } else if (torsoStyle === 'hoodie') {
        // Bold gold chain draped cleanly over hoodie collar fold
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 5.2;
        ctx.beginPath();
        ctx.arc(0.5, shY + 7.5, 13.2, 0.14, Math.PI - 0.14);
        ctx.stroke();
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0.5, shY + 7.5, 13.2, 0.14, Math.PI - 0.14);
        ctx.stroke();
      } else {
        // Bold dark backing + gold arc draped cleanly below yellow/contrast collar trim (Capelloni, Praffè)
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 4.8;
        ctx.beginPath();
        ctx.arc(0.5, shY + 6, 11.8, 0.16, Math.PI - 0.16);
        ctx.stroke();
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(0.5, shY + 6, 11.8, 0.16, Math.PI - 0.16);
        ctx.stroke();
      }
    }

    // --- FRONT ARM (2-segment, blended into rounded front shoulder + Motion Arcs) ---
    if (blockPose) {
      drawArm(19, shY + 9, 27, shY + 18, 30, shY - 10, 9.5, true, true);
    } else if (upperExt > 0.15) {
      const uReach = upperExt * 56;
      if (inActive) {
        ctx.save();
        ctx.strokeStyle = c.projColor;
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(14, shY + 6, 38 + uReach * 0.55, -1.65, -0.35);
        ctx.stroke();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(14, shY + 6, 42 + uReach * 0.55, -1.55, -0.45);
        ctx.stroke();
        ctx.restore();
      }
      drawArm(19, shY + 9, 29, shY - 4 - uReach * 0.45, 26, shY - 18 - uReach, 10.5, true, true);
    } else if (specExt > 0.15) {
      const sReach = specExt * 38;
      drawArm(19, shY + 9, 27 + sReach * 0.45, shY + 18, 33 + sReach, shY + 9, 10, true, true);
      // Energy charge glow between palms
      ctx.save();
      const eg = ctx.createRadialGradient(39 + sReach, shY + 7, 2, 39 + sReach, shY + 7, 22 * specExt);
      eg.addColorStop(0, '#fff');
      eg.addColorStop(0.5, c.projColor);
      eg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(39 + sReach, shY + 7, 22 * specExt, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (punchExt > 0.15) {
      const pReach = punchExt * 50;
      if (inActive) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 245, 160, 0.55)';
        ctx.beginPath();
        ctx.moveTo(27, shY - 4);
        ctx.lineTo(41 + pReach, shY + 7);
        ctx.lineTo(27, shY + 18);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      drawArm(19, shY + 9, 27 + pReach * 0.45, shY + 11, 35 + pReach, shY + 7, 10.5, true, true);
    } else {
      // Fighting stance front guard
      drawArm(19, shY + 9, 25 + walkCycle * 5, shY + 30, 34 - walkCycle * 4, shY + 12 + guardBob, 9, false, true);
    }

    // Orbiting K.O. stars above head (same neck pivot + squash compensation!)
    if (f.state === 'ko') {
      ctx.save();
      ctx.translate(neckPivotX, neckPivotY);
      ctx.scale(1 / f.squashX, 1 / f.squashY);
      ctx.rotate(headTilt);
      for (let i = 0; i < 3; i++) {
        const a = gameTime * 6 + (i * Math.PI * 2) / 3;
        const stX = Math.cos(a) * 24;
        const stY = -headH + 6 + Math.sin(a) * 6;
        drawRoundStar(stX, stY, true);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function drawBananaProjectile() {
    // Subtle golden speed aura for readability over stage
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 26);
    grad.addColorStop(0, 'rgba(255, 245, 160, 0.55)');
    grad.addColorStop(1, 'rgba(255, 225, 53, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();

    // Curved cartoon banana body
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.bezierCurveTo(6, -10, 14, 4, 10, 17);
    ctx.bezierCurveTo(-2, 16, -15, 6, -14, -14);
    ctx.closePath();
    ctx.fillStyle = '#ffe135';
    ctx.fill();

    // Lower shading ridge
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(-16, -12);
    ctx.bezierCurveTo(-6, 4, 4, 12, 14, 15);
    ctx.lineTo(14, 24);
    ctx.lineTo(-22, 20);
    ctx.closePath();
    ctx.fillStyle = '#e0a800';
    ctx.fill();
    // Gloss highlight
    ctx.strokeStyle = 'rgba(255, 255, 230, 0.75)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, -8);
    ctx.quadraticCurveTo(3, -1, 5, 9);
    ctx.stroke();
    ctx.restore();

    // Crisp comic outline
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.bezierCurveTo(6, -10, 14, 4, 10, 17);
    ctx.bezierCurveTo(-2, 16, -15, 6, -14, -14);
    ctx.closePath();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Brown stem (top) & dark tip (bottom)
    ctx.fillStyle = '#5c3317';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-17, -18, 6, 7, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3d200c';
    ctx.beginPath();
    ctx.arc(10, 17, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBlattaProjectile() {
    // Subtle toxic-green readability halo over dark bushes/wall
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
    grad.addColorStop(0, 'rgba(170, 255, 90, 0.42)');
    grad.addColorStop(1, 'rgba(122, 204, 61, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.fill();

    // 6 animated wiggling legs (3 upper, 3 lower)
    ctx.strokeStyle = '#1e0d05';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    const legXs = [-9, -1, 7];
    for (let i = 0; i < 3; i++) {
      const lx = legXs[i];
      const wig = Math.sin(gameTime * 52 + i * 2.1) * 3.5;
      // Top leg
      ctx.beginPath();
      ctx.moveTo(lx, -7);
      ctx.lineTo(lx - 4 + wig, -15);
      ctx.lineTo(lx - 9 + wig, -17);
      ctx.stroke();
      // Bottom leg
      ctx.beginPath();
      ctx.moveTo(lx, 7);
      ctx.lineTo(lx - 4 - wig, 15);
      ctx.lineTo(lx - 9 - wig, 17);
      ctx.stroke();
    }

    // 2 long twitching antennae extending forward (+X)
    const antWig = Math.sin(gameTime * 36) * 3;
    ctx.strokeStyle = '#241005';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(15, -3);
    ctx.quadraticCurveTo(23, -12 + antWig, 30, -10 + antWig);
    ctx.moveTo(15, 3);
    ctx.quadraticCurveTo(23, 12 - antWig, 30, 10 - antWig);
    ctx.stroke();

    // Glossy chestnut-brown oval abdomen/shell
    ctx.fillStyle = '#6b3315';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(-2, 0, 16, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Carapace segments & wing split line
    ctx.strokeStyle = '#3b1808';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-16, 0); ctx.lineTo(8, 0);
    ctx.moveTo(-10, -8); ctx.lineTo(-10, 8);
    ctx.moveTo(-3, -9); ctx.lineTo(-3, 9);
    ctx.stroke();

    // Pronotum (darker front shield)
    ctx.fillStyle = '#4a200b';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(9, 0, 7, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glossy shell highlight
    ctx.fillStyle = 'rgba(255, 225, 195, 0.38)';
    ctx.beginPath();
    ctx.ellipse(-5, -4, 7, 2.4, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Head + tiny bright eyes
    ctx.fillStyle = '#2c1206';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(15, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe866';
    ctx.beginPath();
    ctx.arc(16.5, -2, 1.4, 0, Math.PI * 2);
    ctx.arc(16.5, 2, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCavallinoProjectile() {
    // Leggero alone dorato per leggibilità sullo sfondo
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
    grad.addColorStop(0, 'rgba(255, 240, 180, 0.50)');
    grad.addColorStop(1, 'rgba(245, 176, 65, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();

    const gallop = Math.sin(gameTime * 34);
    const gallop2 = Math.cos(gameTime * 34);

    // Coda svolazzante
    ctx.strokeStyle = '#241005';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-15, -2);
    ctx.quadraticCurveTo(-24, -6 + gallop * 4, -28, 3 + gallop * 3);
    ctx.stroke();

    // 4 zampette al galoppo (con zoccoli scuri)
    const drawHoofLeg = (x0, y0, x1, y1) => {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 6.5;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = '#7a3b12';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.fillStyle = '#1a120c';
      ctx.beginPath(); ctx.arc(x1, y1, 2.5, 0, Math.PI * 2); ctx.fill();
    };
    drawHoofLeg(-10, 5, -16 - gallop * 5, 15 + gallop2 * 2);
    drawHoofLeg(-6,  5, -10 + gallop * 5, 16 - gallop2 * 2);
    drawHoofLeg(7,   5, 13 + gallop * 6,  14 - gallop2 * 3);
    drawHoofLeg(11,  5, 18 - gallop * 4,  15 + gallop2 * 2);

    // Corpo del cavallino
    ctx.fillStyle = '#9b4f1b';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(-1, 1, 15, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Collo + testa protesi in avanti
    ctx.fillStyle = '#9b4f1b';
    ctx.beginPath();
    ctx.moveTo(8, -2);
    ctx.lineTo(15, -14);
    ctx.lineTo(25, -10);
    ctx.lineTo(23, -3);
    ctx.lineTo(14, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Orecchio appuntito
    ctx.beginPath();
    ctx.moveTo(14, -14);
    ctx.lineTo(17, -21);
    ctx.lineTo(20, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Criniera scura
    ctx.strokeStyle = '#241005';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(13, -15);
    ctx.quadraticCurveTo(8, -9, 6, -3);
    ctx.stroke();

    // Macchia bianca sul muso + occhio
    ctx.fillStyle = '#fff5e4';
    ctx.beginPath();
    ctx.ellipse(23, -7, 2.6, 2.2, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(18.5, -11, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawVirusProjectile() {
    // Alone radioattivo verde lime
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 29);
    grad.addColorStop(0, 'rgba(217, 255, 102, 0.58)');
    grad.addColorStop(0.55, 'rgba(57, 230, 92, 0.35)');
    grad.addColorStop(1, 'rgba(57, 230, 92, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 29, 0, Math.PI * 2); ctx.fill();

    // 8 punte a ventosa (stile coronavirus cartoon)
    const spikes = 8;
    for (let i = 0; i < spikes; i++) {
      const a = (i * Math.PI * 2) / spikes;
      const x1 = Math.cos(a) * 11, y1 = Math.sin(a) * 11;
      const x2 = Math.cos(a) * 19, y2 = Math.sin(a) * 19;
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = '#25b844';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      // Puntale a pallina
      ctx.fillStyle = '#c8ff47';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x2, y2, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // Nucleo sferico verde tossico
    ctx.fillStyle = '#2ecc51';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Macchioline bio + occhi cattivi
    ctx.fillStyle = '#198233';
    ctx.beginPath();
    ctx.arc(-4, 5, 3, 0, Math.PI * 2);
    ctx.arc(5, -5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff9a6';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(-4, -1.5, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(4, -1.5, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(-3.5, -1.5, 1.2, 0, Math.PI * 2); ctx.arc(4.5, -1.5, 1.2, 0, Math.PI * 2); ctx.fill();
  }

  function drawImprontaProjectile() {
    // Alone violaceo/cremisi per risaltare bene sullo sfondo dell'asfalto
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
    grad.addColorStop(0, 'rgba(255, 220, 255, 0.55)');
    grad.addColorStop(0.55, 'rgba(179, 102, 255, 0.34)');
    grad.addColorStop(1, 'rgba(120, 40, 200, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();

    // Ruota l'impronta in avanti (dita verso +X)
    ctx.save();
    ctx.rotate(Math.PI / 2);

    // 4 cuscinetti delle dita + artigli bianchi sporgenti
    const toes = [
      { x: -12, y: -4,  r: 4.5, a: -0.35 },
      { x: -4.5, y: -12, r: 4.8, a: -0.12 },
      { x: 4.5,  y: -12, r: 4.8, a: 0.12 },
      { x: 12,   y: -4,  r: 4.5, a: 0.35 }
    ];
    for (const t of toes) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.a);
      // Artiglio affilato
      ctx.fillStyle = '#fff5ff';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-2.2, -3.5);
      ctx.lineTo(0, -10.5);
      ctx.lineTo(2.2, -3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cuscinetto nero da pantera
      ctx.fillStyle = '#1e1628';
      ctx.strokeStyle = '#e5b8ff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, t.r * 0.85, t.r * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Cuscinetto palmare centrale (sagoma felina a 3 lobi in basso)
    ctx.fillStyle = '#1e1628';
    ctx.strokeStyle = '#e5b8ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-9, 8);
    ctx.quadraticCurveTo(-12, 1, -5, 0);
    ctx.quadraticCurveTo(0, -3, 5, 0);
    ctx.quadraticCurveTo(12, 1, 9, 8);
    ctx.quadraticCurveTo(7, 13, 3.5, 11);
    ctx.quadraticCurveTo(0, 14, -3.5, 11);
    ctx.quadraticCurveTo(-7, 13, -9, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawRanaProjectile() {
    // Leggero alone verde acido per risaltare sullo sfondo
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 29);
    grad.addColorStop(0, 'rgba(212, 255, 156, 0.55)');
    grad.addColorStop(0.55, 'rgba(88, 214, 74, 0.30)');
    grad.addColorStop(1, 'rgba(88, 214, 74, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 29, 0, Math.PI * 2); ctx.fill();

    const kick = Math.sin(gameTime * 28) * 3;

    // Zampa posteriore estesa al salto
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.lineTo(-18, 9 - kick);
    ctx.lineTo(-26, 4 - kick);
    ctx.stroke();
    ctx.strokeStyle = '#3da832';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.lineTo(-18, 9 - kick);
    ctx.lineTo(-26, 4 - kick);
    ctx.stroke();

    // Zampa anteriore
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(8, 5);
    ctx.lineTo(16, 12 + kick * 0.5);
    ctx.stroke();
    ctx.strokeStyle = '#4ec73f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, 5);
    ctx.lineTo(16, 12 + kick * 0.5);
    ctx.stroke();

    // Corpo ovale della rana
    ctx.fillStyle = '#4ec73f';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 1, 15, 10.5, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pancia chiara giallo-verde
    ctx.fillStyle = '#c8f582';
    ctx.beginPath();
    ctx.ellipse(2, 5.5, 10, 4.5, -0.08, 0, Math.PI * 2);
    ctx.fill();

    // Macchioline sulla schiena
    ctx.fillStyle = '#25731c';
    ctx.beginPath();
    ctx.arc(-5, -3.5, 2.4, 0, Math.PI * 2);
    ctx.arc(2, -5, 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Sorrisone da rana
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(7, 2);
    ctx.quadraticCurveTo(13, 4, 15, 0.5);
    ctx.stroke();

    // Occhio sporgente giallo con pupilla nera
    ctx.fillStyle = '#4ec73f';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(8, -8.5, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff166';
    ctx.beginPath();
    ctx.arc(8.6, -8.5, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(9.8, -8.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGranitaProjectile() {
    // Alone ghiacciato azzurro/bianco
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
    grad.addColorStop(0.55, 'rgba(123, 224, 255, 0.36)');
    grad.addColorStop(1, 'rgba(123, 224, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();

    // Cupola di granita al limone/ghiaccio sopra il bicchiere
    ctx.fillStyle = '#e8fbff';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, -5, 12.5, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cucchiaino inclinato che spunta dalla granita
    ctx.save();
    ctx.translate(4, -11);
    ctx.rotate(0.45);
    ctx.fillStyle = '#ff4d6d';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-2.2, -14, 4.4, 15, 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Granellini / cristalli di ghiaccio sulla cupola
    ctx.fillStyle = '#8adfff';
    ctx.beginPath();
    ctx.arc(-5, -10, 1.8, 0, Math.PI * 2);
    ctx.arc(1, -13, 1.6, 0, Math.PI * 2);
    ctx.arc(6, -9, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Bicchiere trasparente a trapezio
    ctx.fillStyle = 'rgba(200, 240, 255, 0.92)';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-12.5, -5);
    ctx.lineTo(12.5, -5);
    ctx.lineTo(8.5, 16);
    ctx.lineTo(-8.5, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fascia rossa/oro sul bicchiere (stile chiosco catanese)
    ctx.fillStyle = '#ffcc00';
    ctx.fillRect(-10.2, 1, 20.4, 5.5);
    ctx.fillStyle = '#d92638';
    ctx.fillRect(-9.4, 6.5, 18.8, 3.5);

    // Riflesso verticale sul bicchiere
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.lineTo(-4.5, 13);
    ctx.stroke();
  }

  function drawPatatineProjectile() {
    // Alone dorato da frittura calda
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
    grad.addColorStop(0, 'rgba(255, 243, 166, 0.58)');
    grad.addColorStop(0.55, 'rgba(255, 203, 46, 0.30)');
    grad.addColorStop(1, 'rgba(255, 180, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();

    // Ventaglio di 5 patatine fritte dorate croccanti
    const fries = [
      { x: -7, y: -15, a: -0.34, h: 20 },
      { x: -3, y: -18, a: -0.16, h: 23 },
      { x:  1, y: -20, a:  0.02, h: 24 },
      { x:  5, y: -17, a:  0.20, h: 22 },
      { x:  9, y: -14, a:  0.38, h: 19 }
    ];
    for (const fr of fries) {
      ctx.save();
      ctx.translate(fr.x, fr.y + fr.h / 2);
      ctx.rotate(fr.a);
      ctx.fillStyle = '#ffd43b';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-2.6, -fr.h / 2, 5.2, fr.h, 1.5);
      ctx.fill();
      ctx.stroke();
      // Lato dorato leggermente tostato
      ctx.fillStyle = '#e69b00';
      ctx.fillRect(0.2, -fr.h / 2 + 1.5, 1.8, fr.h - 3);
      ctx.restore();
    }

    // Cono / scatolina rossa classica da fast-food
    ctx.fillStyle = '#d92638';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-12, -3);
    ctx.quadraticCurveTo(0, 1.5, 12, -3);
    ctx.lineTo(8.5, 15);
    ctx.lineTo(-8.5, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dettaglio "M"/arco giallo stile street
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-5, 9);
    ctx.quadraticCurveTo(-2.5, 2, 0, 7);
    ctx.quadraticCurveTo(2.5, 2, 5, 9);
    ctx.stroke();
  }

  function drawParruccaProjectile() {
    // Alone dorato leggero
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
    grad.addColorStop(0, 'rgba(255, 243, 196, 0.52)');
    grad.addColorStop(0.55, 'rgba(230, 184, 92, 0.28)');
    grad.addColorStop(1, 'rgba(200, 150, 50, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();

    // Sagoma parrucca biondo-paglia fluente (calotta + ciocche laterali mosse)
    ctx.fillStyle = '#e6b85c';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-18, 12);
    ctx.quadraticCurveTo(-21, -2, -13, -12);
    ctx.quadraticCurveTo(-3, -19, 8, -14);
    ctx.quadraticCurveTo(18, -9, 19, 4);
    ctx.quadraticCurveTo(21, 13, 13, 14);
    ctx.quadraticCurveTo(11, 2, 7, -3);
    ctx.quadraticCurveTo(1, -5, -5, -2);
    ctx.quadraticCurveTo(-11, 2, -12, 14);
    ctx.quadraticCurveTo(-16, 15, -18, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Riga di luce bionda sulla cima
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, -10);
    ctx.quadraticCurveTo(2, -14, 11, -8);
    ctx.stroke();

    // Ciuffi / righe di paglia/capelli
    ctx.strokeStyle = '#9c6e1b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-14, 1); ctx.quadraticCurveTo(-16, 7, -15, 11);
    ctx.moveTo(14, -2); ctx.quadraticCurveTo(17, 5, 16, 11);
    ctx.moveTo(-5, -12); ctx.quadraticCurveTo(0, -6, 4, -5);
    ctx.moveTo(6, -11); ctx.quadraticCurveTo(9, -6, 12, -2);
    ctx.stroke();

    // Due ciuffi volanti svolazzanti
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-15, -6); ctx.quadraticCurveTo(-23, -11, -25, -5);
    ctx.moveTo(-18, 6); ctx.quadraticCurveTo(-25, 4, -26, 10);
    ctx.stroke();
    ctx.strokeStyle = '#e6b85c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-15, -6); ctx.quadraticCurveTo(-23, -11, -25, -5);
    ctx.moveTo(-18, 6); ctx.quadraticCurveTo(-25, 4, -26, 10);
    ctx.stroke();
  }

  function drawScarpaProjectile() {
    // Leggero alone arancione-polvere per visibilità
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
    grad.addColorStop(0, 'rgba(255, 224, 194, 0.50)');
    grad.addColorStop(0.55, 'rgba(255, 120, 71, 0.28)');
    grad.addColorStop(1, 'rgba(200, 80, 40, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();

    const flap = Math.sin(gameTime * 36) * 0.22;

    // Suola staccata in punta che sbatte mentre vola!
    ctx.save();
    ctx.translate(-8, 8);
    ctx.rotate(flap);
    ctx.fillStyle = '#d9d4cc';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(28, 3);
    ctx.lineTo(27, 8);
    ctx.lineTo(-10, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Tomaia della scarpa vecchia e consumata
    ctx.fillStyle = '#6c757d';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-18, -11);
    ctx.lineTo(-6, -12);
    ctx.quadraticCurveTo(0, -1, 14, 0);
    ctx.quadraticCurveTo(21, 1, 20, 7);
    ctx.lineTo(-17, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Buco / strappo scuro in punta con calzino che fa capolino
    ctx.fillStyle = '#f5f5f5';
    ctx.beginPath();
    ctx.ellipse(15, 2.5, 4.5, 2.6, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Toppa / rattoppo laterale
    ctx.fillStyle = '#a81c2b';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-10, -2, 10, 6, 1.5);
    ctx.fill();
    ctx.stroke();

    // Laccio sciolto che svolazza
    ctx.strokeStyle = '#fff3e0';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.quadraticCurveTo(6, -13 + flap * 14, 14, -10 + flap * 18);
    ctx.stroke();
  }

  function drawHealthBonus() {
    if (!healthBonus || roundPhase !== 'fight') return;
    const t = performance.now() / 1000;
    const blinking = healthBonus.life <= 2.0;
    const alpha = blinking ? (Math.sin(t * 28) > 0 ? 1 : 0.18) : 1;

    const sx = healthBonus.x - cameraX;
    const bob = Math.sin(t * 4.5) * 4.5;
    const sy = healthBonus.y + bob;
    const pulse = 1 + Math.sin(t * 6.5) * 0.07;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.globalAlpha = alpha;

    // Pulsing warm outer glow for high contrast on Piazzale Qulo and 667x330 mobile screens
    const glowR = 38 + Math.sin(t * 6.5) * 6;
    const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, glowR);
    glow.addColorStop(0, 'rgba(255, 240, 175, 0.85)');
    glow.addColorStop(0.48, 'rgba(255, 110, 155, 0.55)');
    glow.addColorStop(1, 'rgba(255, 70, 125, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(pulse, pulse);

    // Cartoon plump "cuore / culo rovesciato" path
    const traceHeart = () => {
      ctx.beginPath();
      ctx.moveTo(0, 20);
      ctx.bezierCurveTo(-24, 9, -27, -14, -12, -19);
      ctx.bezierCurveTo(-4, -22, 0, -14, 0, -10);
      ctx.bezierCurveTo(0, -14, 4, -22, 12, -19);
      ctx.bezierCurveTo(27, -14, 24, 9, 0, 20);
      ctx.closePath();
    };

    // Soft bright white rim under the dark cartoon outline for instant legibility
    traceHeart();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 6.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Plump peachy-pink cartoon fill
    const fillGrad = ctx.createRadialGradient(-6, -8, 3, 0, 2, 26);
    fillGrad.addColorStop(0, '#ffd4c8');
    fillGrad.addColorStop(0.45, '#ff8fa3');
    fillGrad.addColorStop(1, '#e83e6c');
    traceHeart();
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Bold #111 cartoon outline (>= 2.5px)
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Subtle playful cartoon cleft crease between the two plump lobes
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.quadraticCurveTo(0.8, -1, -0.5, 4);
    ctx.strokeStyle = '#9e2849';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Cartoon glossy highlights on both lobes
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.beginPath();
    ctx.ellipse(-10.5, -9, 5.2, 3.0, -0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.ellipse(9.5, -10, 3.2, 2.0, 0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawSchizzoProjectile() {
    // Schizzo di gocce d'acqua color bianco panna in volo (goccia principale + gocce di scia)
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const drawDrop = (x, y, rx, ry, rot) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      const grad = ctx.createRadialGradient(rx * 0.25, -ry * 0.25, 1.5, 0, 0, Math.max(rx, ry) * 1.2);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, '#fff7e4');
      grad.addColorStop(1, '#e8dbc0');

      ctx.beginPath();
      ctx.moveTo(-rx * 1.25, 0);
      ctx.quadraticCurveTo(-rx * 0.35, -ry * 1.15, rx * 0.45, -ry * 0.95);
      ctx.arc(rx * 0.32, 0, ry * 0.95, -Math.PI * 0.48, Math.PI * 0.48);
      ctx.quadraticCurveTo(-rx * 0.35, ry * 1.15, -rx * 1.25, 0);
      ctx.closePath();

      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Riflesso lucido
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.ellipse(rx * 0.28, -ry * 0.34, rx * 0.28, ry * 0.18, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Gocce secondarie in scia
    drawDrop(-22, -10, 7.5, 5.2, -0.18);
    drawDrop(-25, 9, 6.8, 4.6, 0.22);
    drawDrop(-8, -14, 6.2, 4.4, -0.10);
    drawDrop(-9, 13, 5.8, 4.2, 0.14);
    // Goccia principale in testa
    drawDrop(7, 0, 15.5, 11.2, 0);

    ctx.restore();
  }

  function drawGommaProjectile() {
    // Proiettile cartoon in silicone rosa lucido (stile arcade con contorno 3px e alone morbido)
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
    aura.addColorStop(0, 'rgba(255, 180, 225, 0.55)');
    aura.addColorStop(1, 'rgba(255, 100, 180, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();

    const grad = ctx.createLinearGradient(0, -10, 0, 10);
    grad.addColorStop(0, '#ffa8d8');
    grad.addColorStop(0.5, '#f25ca8');
    grad.addColorStop(1, '#b82973');

    // Corpo arrotondato con doppia base posteriore e punta bombata
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2.8;

    // Base doppia arrotondata sul retro
    ctx.beginPath();
    ctx.arc(-13, -6.5, 6.2, 0, Math.PI * 2);
    ctx.arc(-13, 6.5, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Asta centrale in gomma
    ctx.beginPath();
    ctx.roundRect(-13, -6.2, 24, 12.4, 5);
    ctx.fill();
    ctx.stroke();

    // Punta arrotondata lucida sul fronte
    ctx.fillStyle = '#ff84c4';
    ctx.beginPath();
    ctx.ellipse(13, 0, 8.2, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Riflesso silicone lucido (leggibile anche su telefono)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-7, -2.8);
    ctx.lineTo(7, -2.8);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.ellipse(14.5, -2.6, 3.0, 1.8, -0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawProjectiles() {
    for (const p of projectiles) {
      const sx = p.x - cameraX;
      const dir = p.dir || (p.vx >= 0 ? 1 : -1);
      ctx.save();
      ctx.translate(sx, p.y);
      if (p.kind === 'banana') {
        ctx.rotate(gameTime * 15 * dir);
        drawBananaProjectile();
      } else if (p.kind === 'cavallino') {
        ctx.translate(0, Math.sin(gameTime * 28) * 3);
        ctx.scale(dir, 1);
        drawCavallinoProjectile();
      } else if (p.kind === 'virus') {
        const pulse = 1 + Math.sin(gameTime * 24) * 0.08;
        ctx.scale(pulse, pulse);
        ctx.rotate(gameTime * 7 * dir);
        drawVirusProjectile();
      } else if (p.kind === 'impronta') {
        const pulse = 1 + Math.sin(gameTime * 20) * 0.09;
        ctx.scale(dir * pulse, pulse);
        ctx.rotate(Math.sin(gameTime * 14) * 0.14);
        drawImprontaProjectile();
      } else if (p.kind === 'rana') {
        ctx.translate(0, Math.sin(gameTime * 22) * 5);
        ctx.scale(dir, 1);
        ctx.rotate(Math.cos(gameTime * 22) * 0.14);
        drawRanaProjectile();
      } else if (p.kind === 'granita') {
        ctx.rotate(gameTime * 10 * dir);
        drawGranitaProjectile();
      } else if (p.kind === 'patatine') {
        ctx.rotate(gameTime * 13 * dir);
        drawPatatineProjectile();
      } else if (p.kind === 'parrucca') {
        ctx.scale(dir, 1);
        ctx.rotate(Math.sin(gameTime * 16) * 0.35);
        drawParruccaProjectile();
      } else if (p.kind === 'scarpa') {
        ctx.rotate(gameTime * 14 * dir);
        drawScarpaProjectile();
      } else if (p.kind === 'schizzo') {
        ctx.scale(dir, 1);
        ctx.translate(0, Math.sin(gameTime * 28) * 2.5);
        drawSchizzoProjectile();
      } else if (p.kind === 'gomma') {
        ctx.rotate(gameTime * 12 * dir);
        ctx.scale(dir, 1);
        drawGommaProjectile();
      } else {
        ctx.scale(dir, 1);
        ctx.rotate(Math.sin(gameTime * 42) * 0.09);
        drawBlattaProjectile();
      }
      ctx.restore();
    }
  }

  function drawHUD() {
    if (fighters.length < 2) return;
    const f0 = fighters[0], f1 = fighters[1];
    const topY = 20;
    const barH = 24;
    const koW = 64;
    const portSize = 54;
    const portY = 14;
    const barStartL = 18 + portSize + 6; // 78
    const barEndL = W / 2 - koW / 2 - 4; // 444
    const barW = barEndL - barStartL;    // 366
    const barStartR = W / 2 + koW / 2 + 4; // 516

    // Portraits
    drawPortrait(18, portY, portSize, f0, true);
    drawPortrait(W - 18 - portSize, portY, portSize, f1, false);

    // Slanted SF2-style Health Bars
    drawBar(barStartL, topY, barW, barH, f0.hp, f0.trailHp, true, f0.cfg);
    drawBar(barStartR, topY, barW, barH, f1.hp, f1.trailHp, false, f1.cfg);

    // Center K.O. Badge
    const koX = W / 2 - koW / 2;
    const koY = topY - 4;
    ctx.save();
    const koGrad = ctx.createLinearGradient(0, koY, 0, koY + 32);
    koGrad.addColorStop(0, '#441118');
    koGrad.addColorStop(0.5, '#1d0b14');
    koGrad.addColorStop(1, '#3b0e14');
    ctx.fillStyle = koGrad;
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(koX, koY, koW, 32, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 22px Anton, Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    ctx.strokeText('K.O', W / 2, koY + 24);
    const koTxtGrad = ctx.createLinearGradient(0, koY + 4, 0, koY + 26);
    koTxtGrad.addColorStop(0, '#fff7a8');
    koTxtGrad.addColorStop(0.55, '#ffcc00');
    koTxtGrad.addColorStop(1, '#ff5500');
    ctx.fillStyle = koTxtGrad;
    ctx.fillText('K.O', W / 2, koY + 24);
    ctx.restore();

    // Arcade Timer directly below K.O.
    const timerVal = Math.ceil(roundTimer);
    const lowTime = timerVal <= 15;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 9, 18, 0.82)';
    ctx.strokeStyle = lowTime ? '#ff4444' : 'rgba(255, 204, 0, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(W / 2 - 26, koY + 35, 52, 30, 5);
    ctx.fill();
    ctx.stroke();

    const timerPulse = lowTime ? 1 + Math.sin(gameTime * 16) * 0.08 : 1;
    ctx.translate(W / 2, koY + 59);
    ctx.scale(timerPulse, timerPulse);
    ctx.font = '900 24px Anton, Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    const tStr = String(timerVal).padStart(2, '0');
    ctx.strokeText(tStr, 0, 0);
    ctx.fillStyle = lowTime ? '#ff4d4d' : '#ffe659';
    ctx.fillText(tStr, 0, 0);
    ctx.restore();

    // Names
    ctx.save();
    ctx.font = '900 15px Anton, Impact, "Arial Black", sans-serif';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    ctx.textAlign = 'left';
    ctx.strokeText(f0.cfg.name, barStartL + 4, topY + 42);
    ctx.fillStyle = '#6bff8f';
    ctx.fillText(f0.cfg.name, barStartL + 4, topY + 42);

    ctx.textAlign = 'right';
    ctx.strokeText(f1.cfg.name, barStartR + barW - 4, topY + 42);
    ctx.fillStyle = '#ff7b88';
    ctx.fillText(f1.cfg.name, barStartR + barW - 4, topY + 42);
    ctx.restore();

    // Round Win Stars (near center)
    for (let r = 0; r < 2; r++) {
      drawRoundStar(barEndL - 12 - r * 22, topY + 36, r < f0.rounds);
      drawRoundStar(barStartR + 12 + r * 22, topY + 36, r < f1.rounds);
    }

    // Special Meters (positioned cleanly under portraits/names, keeping bottom free for touch controls)
    drawMeter(18, portY + portSize + 7, 210, 11, f0.meter, true, f0.cfg.projColor);
    drawMeter(W - 18 - 210, portY + portSize + 7, 210, 11, f1.meter, false, f1.cfg.projColor);

    // Side Combo Counters
    if (f0.comboCount >= 2 && f0.comboTimer > 0) {
      drawComboBadge(26, 152, f0.comboCount, f0.comboTimer, true, '#5ef27c');
    }
    if (f1.comboCount >= 2 && f1.comboTimer > 0) {
      drawComboBadge(W - 26, 152, f1.comboCount, f1.comboTimer, false, '#ff6b78');
    }

    // Center arcade banner (ROUND 1 / FIGHT! / K.O.!)
    if (bannerText) {
      ctx.save();
      // Dramatic dark horizontal band behind banner
      const bandGrad = ctx.createLinearGradient(0, H / 2 - 74, 0, H / 2 + 44);
      bandGrad.addColorStop(0, 'rgba(0,0,0,0)');
      bandGrad.addColorStop(0.2, 'rgba(10,8,20,0.68)');
      bandGrad.addColorStop(0.8, 'rgba(10,8,20,0.68)');
      bandGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bandGrad;
      ctx.fillRect(0, H / 2 - 74, W, 118);

      ctx.textAlign = 'center';
      ctx.font = '900 72px Anton, Impact, "Arial Black", sans-serif';
      ctx.strokeStyle = '#240500';
      ctx.lineWidth = 10;
      ctx.strokeText(bannerText, W / 2, H / 2 - 10);
      const grad = ctx.createLinearGradient(0, H / 2 - 68, 0, H / 2 + 2);
      grad.addColorStop(0, '#fff7a8');
      grad.addColorStop(0.5, '#ffcc00');
      grad.addColorStop(1, '#ff4800');
      ctx.fillStyle = grad;
      ctx.fillText(bannerText, W / 2, H / 2 - 10);

      if (bannerSub) {
        ctx.font = '800 18px system-ui, sans-serif';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 5;
        ctx.strokeText(bannerSub, W / 2, H / 2 + 28);
        ctx.fillStyle = '#fff';
        ctx.fillText(bannerSub, W / 2, H / 2 + 28);
      }
      ctx.restore();
    }
  }

  function drawPortrait(x, y, size, f, isLeft) {
    const headImg = imgHeads[f.rosterKey];
    const hitShake = f.flashTimer > 0 ? Math.sin(gameTime * 80) * 3 : 0;
    const px = x + hitShake;
    const py = y;

    ctx.save();
    // Dark frame background
    const bgGrad = ctx.createLinearGradient(px, py, px, py + size);
    bgGrad.addColorStop(0, isLeft ? '#123820' : '#3d1016');
    bgGrad.addColorStop(1, '#0c0b14');
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(px, py, size, size, 6);
    ctx.fill();

    // Clip head inside frame
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(px + 2, py + 2, size - 4, size - 4, 4);
    ctx.clip();
    if (headImg && headImg.complete && headImg.naturalWidth > 0) {
      if (f.hp <= 0) ctx.filter = 'grayscale(100%) brightness(0.6)';
      const desiredFacing = isLeft ? 1 : -1;
      const needFlip = (f.cfg.headFacing || 1) !== desiredFacing;
      drawHeadFramed(ctx, headImg, px, py, size, f.cfg, needFlip);
      ctx.filter = 'none';
    }
    if (f.flashTimer > 0) {
      ctx.fillStyle = 'rgba(255, 60, 40, 0.45)';
      ctx.fillRect(px, py, size, size);
    }
    ctx.restore();

    // Crisp outer + team border
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(px, py, size, size, 6);
    ctx.stroke();

    ctx.strokeStyle = f.flashTimer > 0 ? '#fff' : (isLeft ? '#2ecc51' : '#d92638');
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(px, py, size, size, 6);
    ctx.stroke();

    // Small P1 / P2 tag in bottom corner
    ctx.fillStyle = isLeft ? '#2ecc51' : '#d92638';
    ctx.fillRect(isLeft ? px + 2 : px + size - 20, py + size - 14, 18, 12);
    ctx.fillStyle = '#000';
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isLeft ? 'P1' : 'P2', isLeft ? px + 11 : px + size - 11, py + size - 4.5);
    ctx.restore();
  }

  function drawRoundStar(cx, cy, won) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    const spikes = 5, outerR = 8, innerR = 3.8;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = won ? '#ffcc00' : 'rgba(20, 18, 30, 0.72)';
    ctx.fill();
    ctx.strokeStyle = won ? '#fff7a8' : 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  function drawSlantedRect(x, y, w, h, skew) {
    ctx.beginPath();
    ctx.moveTo(x + skew, y);
    ctx.lineTo(x + w + skew, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  }

  function drawBar(x, y, w, h, hp, trailHp, alignRight, cfg) {
    const skew = alignRight ? 8 : -8;
    const lowHp = hp > 0 && hp <= 25;

    ctx.save();
    // Clip all fills inside the slanted bar
    drawSlantedRect(x, y, w, h, skew);
    ctx.fillStyle = '#3d070c';
    ctx.fill();

    ctx.save();
    ctx.clip();

    // Red delayed damage trail
    if (trailHp > 0) {
      const tw = (trailHp / 100) * w;
      ctx.fillStyle = '#e52521';
      drawSlantedRect(alignRight ? x + (w - tw) : x, y, tw, h, skew);
      ctx.fill();
    }

    // Main HP bar (SF2 yellow-gold, pulsing danger orange-red when <= 25%)
    if (hp > 0) {
      const hw = (hp / 100) * w;
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      if (lowHp && Math.sin(gameTime * 18) > 0) {
        g.addColorStop(0, '#ffae42');
        g.addColorStop(1, '#ff2a1a');
      } else {
        g.addColorStop(0, '#fff77a');
        g.addColorStop(0.55, '#ffcc00');
        g.addColorStop(1, '#e88b00');
      }
      ctx.fillStyle = g;
      drawSlantedRect(alignRight ? x + (w - hw) : x, y, hw, h, skew);
      ctx.fill();
    }

    // Top glossy highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x - 12, y, w + 24, h * 0.34);

    // Subtle 25% tick marks
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 3; i++) {
      const tx = x + (w * i) / 4;
      ctx.beginPath();
      ctx.moveTo(tx + skew, y);
      ctx.lineTo(tx, y + h);
      ctx.stroke();
    }
    ctx.restore();

    // Double arcade border (black outline + bright inner frame)
    drawSlantedRect(x, y, w, h, skew);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = lowHp ? '#ff7b7b' : '#fff';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  function drawMeter(x, y, w, h, val, leftAlign, color) {
    const ready = val >= MOVES.special.cost;
    const skew = leftAlign ? -5 : 5;

    ctx.save();
    drawSlantedRect(x, y, w, h, skew);
    ctx.fillStyle = 'rgba(8, 8, 16, 0.78)';
    ctx.fill();

    ctx.save();
    ctx.clip();
    const mw = (val / 100) * w;
    if (mw > 0) {
      if (ready) {
        const pulse = 0.78 + Math.sin(gameTime * 14) * 0.22;
        ctx.globalAlpha = pulse;
        ctx.fillStyle = color;
      } else {
        ctx.fillStyle = '#5c667a';
      }
      drawSlantedRect(leftAlign ? x : x + (w - mw), y, mw, h, skew);
      ctx.fill();
    }

    // Specular highlight
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(x - 8, y, w + 16, h * 0.36);

    // Cost threshold tick (shows exact point where Special becomes usable)
    const costX = leftAlign ? x + (MOVES.special.cost / 100) * w : x + w - (MOVES.special.cost / 100) * w;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(costX + skew, y);
    ctx.lineTo(costX, y + h);
    ctx.stroke();
    ctx.restore();

    // Border
    drawSlantedRect(x, y, w, h, skew);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = ready ? '#ffcc00' : 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Pulsing "SPECIAL READY!" label
    if (ready) {
      const blink = 0.65 + Math.sin(gameTime * 12) * 0.35;
      ctx.globalAlpha = blink;
      ctx.font = '900 11px Anton, Impact, "Arial Black", sans-serif';
      ctx.textAlign = leftAlign ? 'left' : 'right';
      const lx = leftAlign ? x + 2 : x + w - 2;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.strokeText('SPECIAL READY!', lx, y + h + 13);
      ctx.fillStyle = '#ffe047';
      ctx.fillText('SPECIAL READY!', lx, y + h + 13);
    }
    ctx.restore();
  }

  function drawComboBadge(x, y, count, timer, leftAlign, accent) {
    ctx.save();
    const pop = 1 + Math.max(0, (timer - 0.85) * 1.4);
    const alpha = Math.min(1, timer * 2.5);
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(pop, pop);

    ctx.textAlign = leftAlign ? 'left' : 'right';
    ctx.font = '900 42px Anton, Impact, "Arial Black", sans-serif';
    ctx.strokeStyle = '#180500';
    ctx.lineWidth = 7;
    ctx.strokeText(String(count), 0, 0);
    const numGrad = ctx.createLinearGradient(0, -38, 0, 4);
    numGrad.addColorStop(0, '#fff8a6');
    numGrad.addColorStop(0.55, '#ffcc00');
    numGrad.addColorStop(1, '#ff4d00');
    ctx.fillStyle = numGrad;
    ctx.fillText(String(count), 0, 0);

    ctx.font = '900 16px Anton, Impact, "Arial Black", sans-serif';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    ctx.strokeText('HITS!', 0, 18);
    ctx.fillStyle = accent;
    ctx.fillText('HITS!', 0, 18);

    // Small depleting combo bar
    const bw = 64, bh = 4;
    const bx = leftAlign ? 0 : -bw;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(bx, 23, bw, bh);
    const ratio = Math.max(0, Math.min(1, timer / 1.1));
    ctx.fillStyle = '#ffcc00';
    ctx.fillRect(leftAlign ? bx : bx + bw * (1 - ratio), 23, bw * ratio, bh);
    ctx.restore();
  }

  function drawParticlesAndPopups() {
    // 1. Dust puffs & spark particles
    for (const p of particles) {
      const ratio = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = ratio;
      ctx.fillStyle = p.color;
      if (p.shape === 'dust') {
        const r = p.size * (1.25 - ratio * 0.45);
        ctx.beginPath();
        ctx.arc(p.x - cameraX, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(p.x - cameraX - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;

    // 2. Street Fighter II Hit-sparks & Block Shields
    for (const e of effects) {
      const progress = 1 - Math.max(0, e.life / e.maxLife);
      const alpha = Math.max(0, 1 - progress);
      const ex = e.x - cameraX;
      const ey = e.y;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.globalAlpha = alpha;

      if (e.type === 'hitspark') {
        const sc = e.scale * (0.65 + progress * 0.85);
        ctx.scale(sc, sc);
        ctx.rotate(e.rot + progress * 0.45);

        // Expanding shockwave ring
        ctx.strokeStyle = e.isKo ? '#ff5522' : '#ffdd44';
        ctx.lineWidth = 3.5 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, 14 + progress * 34, 0, Math.PI * 2);
        ctx.stroke();

        // Outer orange-red jagged comic starburst
        const spikes = 10;
        ctx.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
          const r = i % 2 === 0 ? 34 : 11;
          const a = (i * Math.PI) / spikes;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = e.isKo ? '#ff3311' : '#ff7b00';
        ctx.fill();

        // Inner yellow-white flash star
        ctx.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
          const r = i % 2 === 0 ? 22 : 7;
          const a = (i * Math.PI) / spikes + 0.15;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = '#fff9c4';
        ctx.fill();
      } else if (e.type === 'blockshield') {
        const rad = 16 + progress * 24;
        // Cyan guard ring
        ctx.strokeStyle = '#38d9ff';
        ctx.lineWidth = 5 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();
        // Inner white flash ring
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.68, 0, Math.PI * 2);
        ctx.stroke();
        // Cross glint
        ctx.beginPath();
        ctx.moveTo(-rad * 0.5, 0); ctx.lineTo(rad * 0.5, 0);
        ctx.moveTo(0, -rad * 0.5); ctx.lineTo(0, rad * 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Text popups
    for (const pop of popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = '900 22px Anton, Impact, "Arial Black", sans-serif';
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

    // Real-time VFX timers (trauma, K.O. flash/slow-mo, hit-sparks)
    if (trauma > 0) {
      trauma = Math.max(0, trauma - 1.65 * realDt);
      shakeClock += realDt * 34;
    }
    if (koFlash > 0) koFlash = Math.max(0, koFlash - 3.0 * realDt);
    if (koSlowMo > 0) koSlowMo = Math.max(0, koSlowMo - realDt);
    for (let i = effects.length - 1; i >= 0; i--) {
      effects[i].life -= realDt;
      if (effects[i].life <= 0) effects.splice(i, 1);
    }

    checkNetTimeout();
    if (isNetMode() && netPhase === 'select') {
      tickOnlineSelectSync();
    } else {
      const isPaused = !isNetMode() && (pausedByPortrait || pausedByMenu);
      const inHitStop = now < hitStopUntil;
      if (!isPaused && !inHitStop && mode !== 'menu' && mode !== 'net-guest') {
        const simScale = koSlowMo > 0 ? 0.32 : 1;
        accum += realDt * simScale;
        while (accum >= FIXED_DT) {
          stepSimulation(FIXED_DT);
          accum -= FIXED_DT;
        }
        if (mode === 'net-host') {
          sendHostSnapshot(false);
          if (roundPhase === 'over') tickOnlinePostSync();
        }
      } else if (mode === 'net-guest') {
        sendGuestInput(false);
        renderGuestInterpolated(now);
        if (roundPhase === 'over') tickOnlinePostSync();
        // Local particle animation on guest
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx * realDt; p.y += p.vy * realDt;
          if (p.shape !== 'dust') p.vy += 420 * realDt;
          p.life -= realDt;
          if (p.life <= 0) particles.splice(i, 1);
        }
        for (let i = popups.length - 1; i >= 0; i--) {
          popups[i].y -= 36 * realDt; popups[i].life -= realDt;
          if (popups[i].life <= 0) popups.splice(i, 1);
        }
      }
    }

    // Render
    ctx.save();
    if (trauma > 0 && opts.shake) {
      const sh = trauma * trauma;
      ctx.translate(Math.sin(shakeClock * 1.7) * 14 * sh, Math.sin(shakeClock * 2.3) * 9 * sh);
    }
    // Zoom della scena (sfondo + lottatori; HUD escluso).
    // Si riduce da solo quando i lottatori si allontanano, così restano entrambi inquadrati.
    const zoomMax = Math.min(1.6, Math.max(1, ZOOM_PARAM || (isTouchDevice ? TOUCH_ZOOM : DESKTOP_ZOOM)));
    let _z = 1;
    // Nei salti la telecamera sale un poco (fino a ZOOM_LIFT_MAX px) e, se serve, lo zoom cala,
    // così la testa di chi salta resta sempre dentro lo schermo.
    const zfy = GROUND_Y + 22;
    const ZOOM_LIFT_MAX = 40, ZOOM_TOP_SAFE = 20;
    const topHeadY = fighters.length === 2 ? Math.min(fighters[0].y, fighters[1].y) - 195 : GROUND_Y - 195;
    if (zoomMax > 1 && fighters.length === 2) {
      const dist = Math.abs(fighters[1].x - fighters[0].x);
      let target = Math.max(1, Math.min(zoomMax, (W * 0.9) / (dist + 240)));
      const zFit = (zfy + ZOOM_LIFT_MAX - ZOOM_TOP_SAFE) / Math.max(1, zfy - topHeadY);
      target = Math.max(1, Math.min(target, zFit));
      sceneZoom += (target - sceneZoom) * Math.min(1, realDt * (target < sceneZoom ? 9 : 5));
      _z = sceneZoom;
    }
    if (_z > 1.001) {
      const fx = (fighters[0].x + fighters[1].x) / 2 - cameraX;
      const fy = zfy;
      const needLift = Math.max(0, Math.min(ZOOM_LIFT_MAX, ZOOM_TOP_SAFE - (fy + (topHeadY - fy) * _z)));
      sceneLift += (needLift - sceneLift) * Math.min(1, realDt * (needLift > sceneLift ? 14 : 6));
      ctx.save();
      ctx.translate(0, sceneLift);
      ctx.translate(fx, fy); ctx.scale(_z, _z); ctx.translate(-fx, -fy);
    } else {
      _z = 1;
      sceneLift = 0;
    }
    drawArena();
    if (fighters.length === 2) {
      drawFighter(fighters[0]);
      drawFighter(fighters[1]);
      drawProjectiles();
      drawHealthBonus();
      drawParticlesAndPopups();
      if (_z > 1) ctx.restore();
      if (koFlash > 0) {
        ctx.fillStyle = `rgba(255, 248, 200, ${koFlash * 0.65})`;
        ctx.fillRect(0, 0, W, H);
      }
      drawHUD();
    }
    ctx.restore();

    requestAnimationFrame(frame);
  }

  // --- ONLINE MULTIPLAYER (PeerJS WebRTC P2P) ---
  let peer = null;
  let conn = null;
  // Ultimo messaggio ricevuto dall'altro giocatore: se tace troppo a lungo la connessione è persa
  // (rete caduta, telefono bloccato): spesso in quei casi l'evento 'close' non arriva mai.
  let netLastRecv = 0;
  const NET_TIMEOUT_MS = 12000;

  function checkNetTimeout() {
    if (!isNetMode() || !conn || !conn.open || !netLastRecv) return;
    if (performance.now() - netLastRecv > NET_TIMEOUT_MS) {
      netLastRecv = 0;
      alert('Connessione persa con ' + (mode === 'net-host' ? 'l\'avversario.' : 'l\'host.'));
      backToMenu();
    }
  }

  // Se la pagina torna in primo piano: niente falso allarme (i messaggi arretrati arrivano adesso)
  // e, se il server delle stanze si è scollegato mentre si era su WhatsApp, ricollegati con lo stesso codice.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (netLastRecv) netLastRecv = performance.now();
    if (peer && peer.disconnected && !peer.destroyed) {
      try { peer.reconnect(); } catch (_) {}
    }
  });
  let netEventsRing = [];
  let nextNetEventId = 1;
  let nextProjId = 0;
  let lastNetSend = 0;
  let netSnapSeq = 0;
  let netLastSnapSeq = 0;
  let netInSeq = 0;
  let netLastInSeq = 0;
  let netHostStartMs = 0;
  let netLastHostMs = 0;
  let netInSendTimes = new Map();
  let netSeenEventIds = new Set();
  let netMaxSeenEventId = 0;
  let netSnapBuf = [];
  let netClockOffsetMs = 0;
  let netClockInit = false;
  let netLastRttMs = 0;
  let netRttMs = 0;
  let netJitterMs = 0;
  let netLastArrivalDelta = 0;
  let netLastSnapRecvMs = 0;
  let netLastMetaKey = '';
  let netLastMetaSendMs = 0;
  // Guest input event-driven + 3x repeat + 10Hz steady
  let guestPrevRawMask = 0;
  let guestBtnCnts = [0, 0, 0, 0]; // punch, kick, special, up (mod 256)
  let remoteGuestCnts = [0, 0, 0, 0];
  let remoteGuestCntInit = false;
  let guestRepeatLeft = 0;
  let guestStopTapUntil = 0; // tocco dato nel fermo-immagine visto dal guest: lo segnala all'host (bit 128)
  let lastGuestInSend = 0;
  // Diagnostica (?net=1)
  const SHOW_NET_HUD = new URLSearchParams(location.search).get('net') === '1';
  let netSnapCountWindow = 0;
  let netSnapRateHz = 0;
  let netDiagLastSnapTick = 0;
  let netDiagLastBytes = 0;
  let netDiagLastStatsMs = 0;
  let netDiagKbps = 0;
  let netDiagConnType = '-';
  let netDiagEl = null;

  const SNAP_INTERVAL_MS = 1000 / 30;
  const GUEST_REPEAT_INTERVAL_MS = 25;
  const GUEST_IDLE_INTERVAL_MS = 100;
  const META_REPEAT_MS = 1000;
  const BIN_TAG_SNAP = 1;
  const BIN_TAG_INPUT = 2;
  const PHASE_LIST = ['intro', 'fight', 'ko', 'over'];
  const STATE_LIST = ['idle', 'walk', 'crouch', 'jump', 'attack', 'block', 'hitstun', 'ko', 'victory'];
  const MOVE_LIST = [null, 'punch', 'kick', 'uppercut', 'special'];
  const EVENT_TYPES = ['hit', 'special', 'round', 'heal'];
  const PROJ_KINDS = [];
  const PROJ_STYLE_BY_KIND = {};
  for (const rk of ROSTER_KEYS) {
    const c = ROSTER[rk];
    if (c && c.projKind && !PROJ_STYLE_BY_KIND[c.projKind]) {
      PROJ_KINDS.push(c.projKind);
      PROJ_STYLE_BY_KIND[c.projKind] = { color: c.projColor, core: c.projCore };
    }
  }

  function resetNetStreamState(resetSeqs) {
    if (resetSeqs) {
      netSnapSeq = 0;
      netLastSnapSeq = 0;
      netInSeq = 0;
      netLastInSeq = 0;
      nextNetEventId = 1;
      netHostStartMs = performance.now();
      netInSendTimes.clear();
      netSeenEventIds.clear();
      netMaxSeenEventId = 0;
      netRttMs = 0;
      netLastRttMs = 0;
      netJitterMs = 0;
      guestBtnCnts = [0, 0, 0, 0];
      remoteGuestCnts = [0, 0, 0, 0];
      remoteGuestCntInit = false;
    }
    netEventsRing = [];
    netSnapBuf = [];
    netClockInit = false;
    netLastSnapRecvMs = 0;
    netLastMetaKey = '';
    netLastMetaSendMs = 0;
    lastNetSend = 0;
    lastGuestInSend = 0;
    guestRepeatLeft = 0;
    guestPrevRawMask = 0;
    remoteGuestMask = 0;
  }

  function updateRttSample(rtt) {
    if (!(rtt >= 0 && rtt < 5000)) return;
    if (netRttMs === 0) {
      netRttMs = rtt;
    } else {
      const diff = Math.abs(rtt - netLastRttMs);
      netJitterMs += (diff - netJitterMs) * 0.125;
      netRttMs += (rtt - netRttMs) * 0.15;
    }
    netLastRttMs = rtt;
  }

  if (SHOW_NET_HUD) {
    netDiagEl = document.createElement('div');
    netDiagEl.id = 'net-diag-hud';
    netDiagEl.style.cssText = 'position:fixed;bottom:4px;left:4px;z-index:9999;background:rgba(10,9,20,0.86);color:#7dffb3;border:1px solid rgba(125,255,179,0.4);font:600 11px/1.35 monospace;padding:3px 7px;border-radius:4px;pointer-events:none;white-space:nowrap;';
    netDiagEl.style.display = 'none';
    document.body.appendChild(netDiagEl);
    setInterval(async () => {
      if (!netDiagEl) return;
      if (!isNetMode() || !conn || !conn.open) {
        netDiagEl.style.display = 'none';
        netDiagLastStatsMs = 0;
        return;
      }
      netDiagEl.style.display = 'block';
      const now = performance.now();
      if (netDiagLastSnapTick) {
        const dtS = (now - netDiagLastSnapTick) / 1000;
        if (dtS > 0.1) netSnapRateHz = Math.round(netSnapCountWindow / dtS);
      }
      netSnapCountWindow = 0;
      netDiagLastSnapTick = now;
      const pc = conn.peerConnection;
      if (pc) {
        try {
          const stats = await pc.getStats();
          let selPairId = null;
          let transportBytes = -1;
          const pairs = {};
          const cands = {};
          stats.forEach(r => {
            if (r.type === 'transport') {
              if (r.selectedCandidatePairId) selPairId = r.selectedCandidatePairId;
              if (typeof r.bytesSent === 'number' || typeof r.bytesReceived === 'number') {
                transportBytes = (r.bytesSent || 0) + (r.bytesReceived || 0);
              }
            } else if (r.type === 'local-candidate' || r.type === 'remote-candidate') {
              cands[r.id] = r;
            } else if (r.type === 'candidate-pair') {
              pairs[r.id] = r;
            }
          });
          let pair = selPairId ? pairs[selPairId] : null;
          if (!pair) {
            for (const id in pairs) {
              const r = pairs[id];
              if (r.nominated || r.state === 'succeeded') {
                if (!pair || ((r.bytesSent || 0) + (r.bytesReceived || 0)) > ((pair.bytesSent || 0) + (pair.bytesReceived || 0))) {
                  pair = r;
                }
              }
            }
          }
          if (pair) {
            const loc = cands[pair.localCandidateId] || {};
            const rem = cands[pair.remoteCandidateId] || {};
            netDiagConnType = (loc.candidateType === 'relay' || rem.candidateType === 'relay') ? 'TURN' : 'Diretto';
            const pairBytes = (pair.bytesSent || 0) + (pair.bytesReceived || 0);
            const totB = transportBytes >= 0 ? transportBytes : pairBytes;
            if (netDiagLastStatsMs) {
              const dtB = (now - netDiagLastStatsMs) / 1000;
              if (dtB > 0.1) netDiagKbps = Math.max(0, (totB - netDiagLastBytes) / 1024 / dtB);
            }
            netDiagLastBytes = totB;
            netDiagLastStatsMs = now;
          }
        } catch (_) {}
      }
      netDiagEl.textContent =
        `PING ${Math.round(netRttMs)}ms (±${Math.round(netJitterMs)}ms) | ${netSnapRateHz} snap/s | ${netDiagKbps.toFixed(2)} KB/s | ${netDiagConnType}`;
    }, 500);
  }
  // Stato sincronizzato della fase online (generazione crescente decisa dall'host):
  // protegge da pacchetti persi o in ritardo su canale reliable:false.
  let netPhase = 'none'; // 'none' | 'select' | 'match'
  let netGen = 0;
  let netLocalReady = false;
  let netOppReady = false;
  let lastSelectSyncSend = 0;
  let netLocalPost = null; // null | 'rematch' | 'select'
  let netOppPost = null;   // null | 'rematch' | 'select'
  let netLocalPostSince = 0;
  let netPostTimedOut = false;
  let lastPostSyncSend = 0;
  const POST_WAIT_TIMEOUT_MS = 30000;

  function validRosterKey(key, fallback) {
    return (key && ROSTER[key]) ? key : fallback;
  }

  function validPostAction(act) {
    return (act === 'rematch' || act === 'select') ? act : null;
  }

  function resetEndPostState() {
    netLocalPost = null;
    netOppPost = null;
    netLocalPostSince = 0;
    netPostTimedOut = false;
    lastPostSyncSend = 0;
  }

  function sendOnlineSelectSync(force) {
    if (!isNetMode() || netPhase !== 'select' || !conn || !conn.open) return;
    const now = performance.now();
    if (!force && now - lastSelectSyncSend < 250) return;
    lastSelectSyncSend = now;
    if (mode === 'net-host') {
      conn.send({
        t: 'sel',
        g: netGen,
        p1: selectedRoster[0],
        p2: selectedRoster[1],
        r1: netLocalReady ? 1 : 0,
        r2: netOppReady ? 1 : 0
      });
    } else if (mode === 'net-guest') {
      conn.send({
        t: 'gsel',
        g: netGen,
        p2: selectedRoster[1],
        r2: netLocalReady ? 1 : 0
      });
    }
  }

  function tickOnlineSelectSync() {
    sendOnlineSelectSync(false);
  }

  function sendOnlinePostSync(force) {
    if (!isNetMode() || netPhase !== 'match' || roundPhase !== 'over' || !conn || !conn.open) return;
    const now = performance.now();
    if (!force && now - lastPostSyncSend < 250) return;
    lastPostSyncSend = now;
    if (mode === 'net-host') {
      conn.send({ t: 'post', g: netGen, p1: netLocalPost, p2: netOppPost });
    } else if (mode === 'net-guest') {
      conn.send({ t: 'post', g: netGen, p2: netLocalPost });
    }
  }

  function tickOnlinePostSync() {
    sendOnlinePostSync(false);
    if (netLocalPost && !netOppPost && !netPostTimedOut && netLocalPostSince > 0 &&
        performance.now() - netLocalPostSince >= POST_WAIT_TIMEOUT_MS) {
      netPostTimedOut = true;
      renderEndOnlineUI();
    }
  }

  function renderEndOnlineUI() {
    const isNet = isNetMode();
    const statusEl = document.getElementById('end-net-status');
    const rematchBtn = document.getElementById('btn-rematch');
    const selectBtn = document.getElementById('btn-end-select');
    const waitBtn = document.getElementById('btn-end-wait-more');
    if (!statusEl || !rematchBtn || !selectBtn || !waitBtn) return;

    if (!isNet) {
      statusEl.classList.add('hidden');
      statusEl.textContent = '';
      waitBtn.classList.add('hidden');
      rematchBtn.textContent = 'RIVINCITA';
      rematchBtn.classList.remove('active-vote', 'opp-invite');
      selectBtn.textContent = 'CAMBIA PERSONAGGI';
      selectBtn.classList.remove('active-vote', 'opp-invite');
      return;
    }

    const oppSlot = mode === 'net-host' ? 1 : 0;
    const oppName = (fighters[oppSlot] && fighters[oppSlot].cfg && fighters[oppSlot].cfg.name) || 'AVVERSARIO';

    rematchBtn.textContent = netLocalPost === 'rematch' ? 'ANNULLA' : 'RIVINCITA';
    rematchBtn.classList.toggle('active-vote', netLocalPost === 'rematch');
    rematchBtn.classList.toggle('opp-invite', netOppPost === 'rematch' && netLocalPost !== 'rematch');

    selectBtn.textContent = netLocalPost === 'select' ? 'ANNULLA' : 'CAMBIA PERSONAGGI';
    selectBtn.classList.toggle('active-vote', netLocalPost === 'select');
    selectBtn.classList.toggle('opp-invite', netOppPost === 'select' && netLocalPost !== 'select');

    statusEl.classList.remove('hidden');
    const showWaitMore = !!(netLocalPost && !netOppPost && netPostTimedOut);
    waitBtn.classList.toggle('hidden', !showWaitMore);

    if (showWaitMore) {
      statusEl.textContent = 'L\'avversario non risponde';
    } else if (netLocalPost && !netOppPost) {
      statusEl.textContent = 'In attesa dell\'avversario...';
    } else if (!netLocalPost && netOppPost === 'rematch') {
      statusEl.textContent = oppName + ' vuole la rivincita!';
    } else if (!netLocalPost && netOppPost === 'select') {
      statusEl.textContent = oppName + ' vuole cambiare personaggi';
    } else if (netLocalPost && netOppPost && netLocalPost !== netOppPost) {
      statusEl.textContent = netOppPost === 'rematch'
        ? oppName + ' vuole la rivincita! (Tu: Cambia personaggi)'
        : oppName + ' vuole cambiare personaggi (Tu: Rivincita)';
    } else {
      statusEl.textContent = '';
    }
  }

  function tryResolveHostPostConsensus() {
    if (mode !== 'net-host' || netPhase !== 'match' || roundPhase !== 'over') return;
    if (!netLocalPost || netLocalPost !== netOppPost) return;
    const agreed = netLocalPost;
    if (agreed === 'rematch') {
      netGen += 1;
      resetEndPostState();
      resetNetStreamState(false);
      document.getElementById('end-overlay').classList.add('hidden');
      resetMatch('net-host');
      sendHostSnapshot(true);
    } else if (agreed === 'select') {
      enterOnlineSelectHost(true);
    }
  }

  function enterOnlineSelectHost(incrementGen) {
    mode = 'net-host';
    netPhase = 'select';
    netGen = incrementGen ? (netGen + 1) : 1;
    netLocalReady = false;
    netOppReady = false;
    resetEndPostState();
    selectedRoster = [
      validRosterKey(selectedRoster[0], DEFAULT_ROSTER[0]),
      validRosterKey(selectedRoster[1], DEFAULT_ROSTER[1])
    ];
    openCharacterSelect('net-host');
    sendOnlineSelectSync(true);
  }

  function enterOnlineSelectGuest(gen, p1Key, p2Key) {
    mode = 'net-guest';
    netPhase = 'select';
    netGen = gen;
    netLocalReady = false;
    netOppReady = false;
    resetEndPostState();
    if (p1Key) selectedRoster[0] = validRosterKey(p1Key, DEFAULT_ROSTER[0]);
    if (p2Key) selectedRoster[1] = validRosterKey(p2Key, DEFAULT_ROSTER[1]);
    else selectedRoster[1] = validRosterKey(selectedRoster[1], DEFAULT_ROSTER[1]);
    openCharacterSelect('net-guest');
    sendOnlineSelectSync(true);
  }

  function startOnlineMatchFromSelect() {
    if (mode !== 'net-host' || netPhase !== 'select') return;
    selectedRoster = [
      validRosterKey(selectedRoster[0], DEFAULT_ROSTER[0]),
      validRosterKey(selectedRoster[1], DEFAULT_ROSTER[1])
    ];
    netGen += 1;
    netPhase = 'match';
    netLocalReady = false;
    netOppReady = false;
    resetEndPostState();
    resetNetStreamState(false);
    document.getElementById('select-overlay').classList.add('hidden');
    document.getElementById('end-overlay').classList.add('hidden');
    resetMatch('net-host');
    sendHostSnapshot(true);
  }

  function emitNetEvent(type, data) {
    if (mode !== 'net-host') return;
    const typeIdx = EVENT_TYPES.indexOf(type);
    if (typeIdx < 0) return;
    let x = 0, y = 0, a = 0, b = 0;
    if (type === 'hit') {
      x = Math.round(data.hx || 0);
      y = Math.round(data.hy || 0);
      a = (data.tier === 'large' ? 1 : 0) | (data.blocked ? 4 : 0) | (data.isKo ? 8 : 0);
    } else if (type === 'special') {
      const kIdx = PROJ_KINDS.indexOf(data && data.kind);
      a = kIdx >= 0 ? kIdx : 255;
      b = (data && data.slot) ? 1 : 0;
    } else if (type === 'round') {
      a = (data && data.roundNum) || 1;
    } else if (type === 'heal') {
      x = Math.round(data.x || 0);
      y = Math.round(data.y || 0);
      a = (data && data.slot) ? 1 : 0;
    }
    netEventsRing.push({ id: nextNetEventId++, ttl: 5, typeIdx, x, y, a, b });
    if (netEventsRing.length > 24) netEventsRing.shift();
  }

  function executeNetEvent(ev) {
    if (netSeenEventIds.has(ev.id)) return;
    netSeenEventIds.add(ev.id);
    if (ev.id > netMaxSeenEventId) netMaxSeenEventId = ev.id;
    if (netSeenEventIds.size > 160) {
      const cutoff = netMaxSeenEventId - 120;
      for (const oldId of netSeenEventIds) {
        if (oldId < cutoff) netSeenEventIds.delete(oldId);
      }
    }
    const type = EVENT_TYPES[ev.typeIdx];
    if (type === 'hit') {
      const tier = (ev.a & 1) ? 'large' : 'medium';
      const blocked = !!(ev.a & 4);
      const isKo = !!(ev.a & 8);
      applyHitFeedback(tier, ev.x, ev.y, blocked, isKo);
    } else if (type === 'special') {
      const kind = ev.a < PROJ_KINDS.length ? PROJ_KINDS[ev.a] : null;
      playSfx(kind ? 'special_' + kind : 'special');
    } else if (type === 'round') {
      playSfx('round');
    } else if (type === 'heal') {
      applyHealFeedback(ev.x, ev.y);
    }
  }

  function closeNet() {
    netLastRecv = 0;
    netPhase = 'none';
    netGen = 0;
    netLocalReady = false;
    netOppReady = false;
    resetEndPostState();
    resetNetStreamState(true);
    // Chiusura voluta (MENU, nuova stanza...): tolgo prima gli ascoltatori, così l'avviso
    // "Avversario/Host disconnesso" compare solo quando è l'altro giocatore a uscire.
    if (conn) { try { conn.removeAllListeners(); conn.close(); } catch (_) {} conn = null; }
    if (peer) { try { peer.removeAllListeners(); peer.destroy(); } catch (_) {} peer = null; }
    // Il link d'invito ?room=XXXX non deve far rientrare nella stanza vecchia al prossimo ricaricamento.
    if (new URLSearchParams(location.search).has('room')) {
      history.replaceState(null, '', location.pathname);
    }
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

    peer = new Peer('qulocup-' + code, peerOptions());
    peer.on('open', () => {
      setNetStatus('Stanza pronta! In attesa dello sfidante...');
    });
    // Il telefono ha sospeso la pagina (es. per mandare il link su WhatsApp): la stanza sparirebbe
    // dal server. Ci si ricollega mantenendo lo stesso codice.
    const myHostPeer = peer;
    peer.on('disconnected', () => {
      if (peer !== myHostPeer || myHostPeer.destroyed) return;
      if (!(conn && conn.open)) setNetStatus('Ricollegamento della stanza...');
      setTimeout(() => {
        if (peer === myHostPeer && myHostPeer.disconnected && !myHostPeer.destroyed && !document.hidden) {
          try { myHostPeer.reconnect(); } catch (_) {}
        }
      }, 1000);
    });
    peer.on('connection', (c) => {
      // Stanza già occupata: un terzo giocatore non prende il posto dello sfidante.
      if (conn && conn.open) { try { c.close(); } catch (_) {} return; }
      conn = c;
      let opened = false;
      c.on('open', () => {
        opened = true;
        netLastRecv = performance.now();
        resetNetStreamState(true);
        setNetStatus('Sfidante connesso! Scelta lottatori...');
        document.getElementById('lobby-overlay').classList.add('hidden');
        document.getElementById('end-overlay').classList.add('hidden');
        selectedRoster = DEFAULT_ROSTER.slice();
        enterOnlineSelectHost(false);
      });
      c.on('data', (msg) => {
        if (conn === c) netLastRecv = performance.now();
        if (!msg) return;
        if (msg instanceof ArrayBuffer || ArrayBuffer.isView(msg)) {
          handleHostBinaryInput(msg);
          return;
        }
        if (msg.t === 'in' && netPhase === 'match') {
          remoteGuestMask = msg.m | 0;
        } else if (msg.t === 'gsel' && netPhase === 'select' && msg.g === netGen) {
          const safeP2 = validRosterKey(msg.p2, DEFAULT_ROSTER[1]);
          const r2 = !!msg.r2;
          const changed = selectedRoster[1] !== safeP2 || netOppReady !== r2;
          selectedRoster[1] = safeP2;
          netOppReady = r2;
          if (changed) {
            renderSelectUI();
            sendOnlineSelectSync(true);
          }
          if (netLocalReady && netOppReady) {
            startOnlineMatchFromSelect();
          }
        } else if (msg.t === 'post' && netPhase === 'match' && roundPhase === 'over' && msg.g === netGen) {
          const safeP2 = validPostAction(msg.p2);
          if (netOppPost !== safeP2) {
            netOppPost = safeP2;
            if (safeP2) netPostTimedOut = false;
            renderEndOnlineUI();
            sendOnlinePostSync(true);
          }
          tryResolveHostPostConsensus();
        } else if (msg.t === 'leave' && netPhase === 'match' && roundPhase === 'over' && msg.g === netGen) {
          alert('L\'avversario ha lasciato la partita');
          backToMenu();
        }
      });
      c.on('close', () => {
        if (!opened) {
          // Tentativo fallito (reti incompatibili): la stanza resta aperta per un nuovo tentativo.
          if (conn === c) conn = null;
          setNetStatus('Lo sfidante non è riuscito a collegarsi (reti diverse?). Stanza ancora aperta.');
          return;
        }
        alert(roundPhase === 'over' ? 'L\'avversario ha lasciato la partita' : 'Avversario disconnesso.');
        backToMenu();
      });
    });
    peer.on('error', (err) => setNetStatus(netErrorText(err)));
  }

  // ?relay=1 forza WebRTC a passare dal server TURN (per verificare il ponte su reti locali).
  const FORCE_RELAY = new URLSearchParams(location.search).get('relay') === '1';

  // Server ICE: STUN per le connessioni dirette + eventuale TURN da js/net-config.js
  // (necessario quando i due giocatori sono su reti che non si vedono, es. 4G e Wi-Fi).
  function peerOptions() {
    const ice = (window.QF && Array.isArray(QF.ICE_SERVERS) && QF.ICE_SERVERS.length)
      ? QF.ICE_SERVERS
      : [{ urls: 'stun:stun.l.google.com:19302' }];
    const config = { iceServers: ice };
    if (FORCE_RELAY) config.iceTransportPolicy = 'relay';
    return { config };
  }

  function hasTurn() {
    return !!(window.QF && Array.isArray(QF.ICE_SERVERS) &&
      QF.ICE_SERVERS.some(s => [].concat(s.urls).some(u => /^turns?:/.test(u))));
  }

  function netErrorText(err) {
    const t = err && err.type;
    if (t === 'peer-unavailable') return 'Stanza non trovata: controlla il codice e che l\'host sia ancora in attesa.';
    if (t === 'unavailable-id') return 'Codice stanza già in uso: premi di nuovo CREA STANZA.';
    if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed')
      return 'Server di collegamento non raggiungibile: controlla la connessione Internet.';
    if (t === 'browser-incompatible') return 'Questo browser non supporta il gioco online.';
    return 'Errore di connessione (' + (t || 'sconosciuto') + ').';
  }

  function joinRoom(rawCode) {
    const code = (rawCode || '').trim().toUpperCase();
    if (code.length !== 4) { setNetStatus('Inserisci un codice di 4 caratteri.'); return; }
    if (typeof Peer === 'undefined') {
      setNetStatus('PeerJS non caricato: controlla la connessione Internet.');
      return;
    }
    closeNet();
    setNetStatus('Collegamento al server...');
    peer = new Peer(peerOptions());
    const myPeer = peer;
    // Senza timeout, se le due reti non si vedono il guest resterebbe bloccato per sempre.
    const failTimer = setTimeout(() => {
      if (peer !== myPeer || (conn && conn.open)) return;
      closeNet();
      setNetStatus(hasTurn()
        ? 'Impossibile collegarsi alla stanza ' + code + ': riprova, o prova da un\'altra rete.'
        : 'Impossibile collegarsi alla stanza ' + code + ': le due reti non si vedono direttamente ' +
          '(es. 4G e Wi-Fi). Provate sulla stessa rete Wi-Fi.');
    }, 15000);
    peer.on('open', () => {
      setNetStatus('Cerco la stanza ' + code + '...');
      conn = peer.connect('qulocup-' + code, { reliable: false });
      let opened = false;
      conn.on('open', () => {
        opened = true;
        clearTimeout(failTimer);
        netLastRecv = performance.now();
        resetNetStreamState(true);
        setNetStatus('Connesso! Scelta lottatori...');
        document.getElementById('lobby-overlay').classList.add('hidden');
        document.getElementById('end-overlay').classList.add('hidden');
        selectedRoster = DEFAULT_ROSTER.slice();
        enterOnlineSelectGuest(1, DEFAULT_ROSTER[0], DEFAULT_ROSTER[1]);
      });
      conn.on('data', (msg) => {
        netLastRecv = performance.now();
        if (!msg) return;
        if (msg instanceof ArrayBuffer || ArrayBuffer.isView(msg)) {
          handleGuestBinarySnapshot(msg);
          return;
        }
        if (msg.t === 'meta' && mode === 'net-guest') {
          applyGuestMeta(msg);
        } else if (msg.t === 'st') {
          applyGuestSnapshot(msg);
        } else if (msg.t === 'sel' && mode === 'net-guest') {
          const g = typeof msg.g === 'number' ? msg.g : 0;
          if (g < netGen) return; // pacchetto vecchio ignorato
          if (g > netGen || netPhase !== 'select') {
            enterOnlineSelectGuest(g, msg.p1, msg.p2);
            netOppReady = !!msg.r1;
            renderSelectUI();
            return;
          }
          const safeP1 = validRosterKey(msg.p1, DEFAULT_ROSTER[0]);
          const r1 = !!msg.r1;
          if (selectedRoster[0] !== safeP1 || netOppReady !== r1) {
            selectedRoster[0] = safeP1;
            netOppReady = r1;
            renderSelectUI();
          }
        } else if (msg.t === 'post' && mode === 'net-guest' && netPhase === 'match' && roundPhase === 'over' && msg.g === netGen) {
          const safeP1 = validPostAction(msg.p1);
          if (netOppPost !== safeP1) {
            netOppPost = safeP1;
            if (safeP1) netPostTimedOut = false;
            renderEndOnlineUI();
          }
        } else if (msg.t === 'leave' && mode === 'net-guest' && netPhase === 'match' && roundPhase === 'over' && msg.g === netGen) {
          alert('L\'avversario ha lasciato la partita');
          backToMenu();
        }
      });
      conn.on('close', () => {
        if (!opened) return; // tentativo fallito: ci pensa il timeout a spiegarlo
        alert(roundPhase === 'over' ? 'L\'avversario ha lasciato la partita' : 'Host disconnesso.');
        backToMenu();
      });
    });
    peer.on('error', (err) => {
      clearTimeout(failTimer);
      setNetStatus(netErrorText(err));
    });
  }

  function encodeBinaryInput(gen, seq, echoHostMs, mask, cnts) {
    const buf = new ArrayBuffer(16);
    const dv = new DataView(buf);
    dv.setUint8(0, BIN_TAG_INPUT);
    dv.setUint16(1, gen & 0xffff, true);
    dv.setUint32(3, seq >>> 0, true);
    dv.setUint32(7, echoHostMs >>> 0, true);
    dv.setUint8(11, mask & 0xff);
    dv.setUint8(12, cnts[0] & 0xff);
    dv.setUint8(13, cnts[1] & 0xff);
    dv.setUint8(14, cnts[2] & 0xff);
    dv.setUint8(15, cnts[3] & 0xff);
    return buf;
  }

  function handleHostBinaryInput(raw) {
    if (mode !== 'net-host') return;
    const dv = raw instanceof ArrayBuffer
      ? new DataView(raw)
      : new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    if (dv.byteLength < 16 || dv.getUint8(0) !== BIN_TAG_INPUT) return;
    const gen = dv.getUint16(1, true);
    const seq = dv.getUint32(3, true);
    const echoHostMs = dv.getUint32(7, true);
    const mask = dv.getUint8(11);
    const cnts = [dv.getUint8(12), dv.getUint8(13), dv.getUint8(14), dv.getUint8(15)];

    if (seq <= netLastInSeq) return; // input duplicato o fuori ordine
    netLastInSeq = seq;

    if (echoHostMs > 0) {
      const nowRel = Math.max(0, Math.round(performance.now() - netHostStartMs));
      const rtt = nowRel - echoHostMs;
      if (rtt >= 0 && rtt < 5000) updateRttSample(rtt);
    }

    if (netPhase !== 'match' || gen !== netGen) return;
    remoteGuestMask = mask;
    if (!remoteGuestCntInit) {
      remoteGuestCnts = cnts.slice();
      remoteGuestCntInit = true;
    } else if (fighters[1]) {
      const acts = ['punch', 'kick', 'special', 'up'];
      for (let i = 0; i < 4; i++) {
        const diff = (cnts[i] - remoteGuestCnts[i]) & 0xff;
        if (diff > 0 && diff < 16) {
          fighters[1].buffer[acts[i]] = gameTime + ((mask & 128) || performance.now() < hitStopUntil ? HITSTOP_BUFFER_BONUS : 0);
          if (acts[i] === 'up') fighters[1].jumpDir = inputDir(unpackInput(mask));
          if (acts[i] === 'punch') fighters[1].punchWithDown = !!(mask & 8);
          if (acts[i] === 'special') fighters[1].specialFromMotion = false;
        }
        remoteGuestCnts[i] = cnts[i];
      }
    }
  }

  function sendGuestNeutralInput() {
    if (mode === 'net-guest' && netPhase === 'match' && conn && conn.open) {
      guestPrevRawMask = 0;
      netInSeq += 1;
      netInSendTimes.set(netInSeq, performance.now());
      conn.send(encodeBinaryInput(netGen, netInSeq, netLastHostMs, 0, guestBtnCnts));
    }
  }

  function sendGuestInput(force) {
    if (!conn || !conn.open || netPhase !== 'match') return;
    const now = performance.now();
    const localInp = readLocalInput(0, true);
    const isHeld = pausedByPortrait || pausedByMenu;
    const mask = isHeld ? 0 : packInput(localInp);
    const tapped = isHeld ? {} : localInp.taps;
    const tapMask = (tapped.up ? 4 : 0) | (tapped.punch ? 16 : 0) | (tapped.kick ? 32 : 0) | (tapped.special ? 64 : 0);
    // Bitmask: 1=L, 2=R, 4=U, 8=D, 16=P, 32=K, 64=S, 128=tocco nel fermo-immagine
    // Tocco diagonale già rilasciato: manda comunque la direzione insieme al salto
    const tapDirMask = (tapped.up && !(mask & 3)) ? (tapped.upDir > 0 ? 2 : tapped.upDir < 0 ? 1 : 0) : 0;
    if (Object.values(tapped).includes('stop')) guestStopTapUntil = now + 100;
    const rising = (mask & ~guestPrevRawMask) | tapMask;
    if (rising & 16) guestBtnCnts[0] = (guestBtnCnts[0] + 1) & 0xff;
    if (rising & 32) guestBtnCnts[1] = (guestBtnCnts[1] + 1) & 0xff;
    if (rising & 64) guestBtnCnts[2] = (guestBtnCnts[2] + 1) & 0xff;
    if (rising & 4)  guestBtnCnts[3] = (guestBtnCnts[3] + 1) & 0xff;

    if ((rising & 64) && roundPhase === 'fight' && fighters[1] && fighters[1].meter < MOVES.special.cost) {
      showNoMeter(fighters[1]);
    }

    const changed = mask !== guestPrevRawMask || tapMask !== 0;
    guestPrevRawMask = mask;

    let shouldSend = !!force;
    if (changed) {
      guestRepeatLeft = 2; // 1 invio immediato + 2 ripetizioni = 3 invii totali
      shouldSend = true;
    } else if (guestRepeatLeft > 0) {
      if (now - lastGuestInSend >= GUEST_REPEAT_INTERVAL_MS) {
        guestRepeatLeft -= 1;
        shouldSend = true;
      }
    } else if (now - lastGuestInSend >= GUEST_IDLE_INTERVAL_MS) {
      shouldSend = true;
    }

    if (!shouldSend) return;
    lastGuestInSend = now;
    netInSeq += 1;
    netInSendTimes.set(netInSeq, now);
    if (netInSendTimes.size > 64) {
      const firstKey = netInSendTimes.keys().next().value;
      netInSendTimes.delete(firstKey);
    }
    conn.send(encodeBinaryInput(netGen, netInSeq, netLastHostMs, mask | tapDirMask | (now < guestStopTapUntil ? 128 : 0), guestBtnCnts));
  }

  function encodeBinarySnapshot() {
    const prCount = Math.min(255, projectiles.length);
    const evCount = Math.min(255, netEventsRing.length);
    const hasHb = healthBonus ? 1 : 0;
    const byteLen = 20 + 28 + 1 + (hasHb ? 6 : 0) + 1 + prCount * 8 + 1 + evCount * 9;
    const buf = new ArrayBuffer(byteLen);
    const dv = new DataView(buf);
    let o = 0;

    dv.setUint8(o, BIN_TAG_SNAP); o += 1;
    dv.setUint16(o, netGen & 0xffff, true); o += 2;
    dv.setUint32(o, netSnapSeq >>> 0, true); o += 4;
    const hostMs = Math.max(0, Math.round(performance.now() - netHostStartMs));
    dv.setUint32(o, hostMs >>> 0, true); o += 4;
    dv.setUint32(o, netLastInSeq >>> 0, true); o += 4;
    dv.setUint8(o, Math.max(0, Math.min(255, Math.ceil(roundTimer)))); o += 1;
    const rpIdx = Math.max(0, PHASE_LIST.indexOf(roundPhase));
    dv.setUint8(o, rpIdx); o += 1;
    dv.setUint8(o, roundNum & 0xff); o += 1;
    dv.setInt16(o, Math.round(cameraX), true); o += 2;

    for (let i = 0; i < 2; i++) {
      const f = fighters[i];
      dv.setInt16(o, Math.round(f.x), true); o += 2;
      dv.setInt16(o, Math.round(f.y), true); o += 2;
      const sIdx = Math.max(0, STATE_LIST.indexOf(f.state));
      const mIdx = Math.max(0, MOVE_LIST.indexOf(f.moveName));
      const flags = (f.facing > 0 ? 1 : 0) | ((sIdx & 0x0f) << 1) | ((mIdx & 0x07) << 5);
      dv.setUint8(o, flags); o += 1;
      dv.setUint8(o, Math.max(0, Math.min(255, Math.round(f.hp)))); o += 1;
      dv.setUint8(o, Math.max(0, Math.min(255, Math.round(f.trailHp)))); o += 1;
      dv.setUint8(o, Math.max(0, Math.min(255, Math.round(f.meter)))); o += 1;
      dv.setUint8(o, f.rounds & 0xff); o += 1;
      const stMs = Math.max(-32768, Math.min(32767, Math.round(f.stateTime * 1000)));
      dv.setInt16(o, stMs, true); o += 2;
      dv.setUint8(o, Math.max(0, Math.min(255, Math.round(f.flashTimer * 100)))); o += 1;
      dv.setUint8(o, Math.max(0, Math.min(255, f.comboCount || 0))); o += 1;
      dv.setUint8(o, Math.max(0, Math.min(255, Math.round((f.comboTimer || 0) * 100)))); o += 1;
    }

    dv.setUint8(o, hasHb); o += 1;
    if (hasHb) {
      dv.setInt16(o, Math.round(healthBonus.x), true); o += 2;
      dv.setInt16(o, Math.round(healthBonus.y), true); o += 2;
      dv.setUint16(o, Math.max(0, Math.min(65535, Math.round(healthBonus.life * 100))), true); o += 2;
    }

    dv.setUint8(o, prCount); o += 1;
    for (let i = 0; i < prCount; i++) {
      const p = projectiles[i];
      dv.setUint16(o, (p.id || 0) & 0xffff, true); o += 2;
      dv.setInt16(o, Math.round(p.x), true); o += 2;
      dv.setInt16(o, Math.round(p.y), true); o += 2;
      const kIdx = Math.max(0, PROJ_KINDS.indexOf(p.kind));
      dv.setUint8(o, kIdx); o += 1;
      dv.setUint8(o, (p.dir || 1) > 0 ? 1 : 0); o += 1;
    }

    dv.setUint8(o, evCount); o += 1;
    for (let i = 0; i < evCount; i++) {
      const ev = netEventsRing[i];
      dv.setUint16(o, ev.id & 0xffff, true); o += 2;
      dv.setUint8(o, ev.typeIdx); o += 1;
      dv.setInt16(o, ev.x, true); o += 2;
      dv.setInt16(o, ev.y, true); o += 2;
      dv.setUint8(o, ev.a); o += 1;
      dv.setUint8(o, ev.b); o += 1;
    }
    return buf;
  }

  function sendHostMetaIfNeeded(now, force) {
    if (!conn || !conn.open || netPhase !== 'match' || fighters.length < 2) return;
    const key = fighters[0].rosterKey + '|' + fighters[1].rosterKey + '|' + bannerText + '|' + bannerSub;
    if (!force && key === netLastMetaKey && (now - netLastMetaSendMs) < META_REPEAT_MS) return;
    netLastMetaKey = key;
    netLastMetaSendMs = now;
    conn.send({
      t: 'meta',
      g: netGen,
      rk: [fighters[0].rosterKey, fighters[1].rosterKey],
      bt: bannerText,
      bs: bannerSub
    });
  }

  function sendHostSnapshot(force) {
    if (!conn || !conn.open || netPhase !== 'match' || fighters.length < 2) return;
    const now = performance.now();
    if (!force && lastNetSend > 0 && (now - lastNetSend) < SNAP_INTERVAL_MS) return;
    if (force || lastNetSend === 0 || (now - lastNetSend) > SNAP_INTERVAL_MS * 3) {
      lastNetSend = now;
    } else {
      lastNetSend += SNAP_INTERVAL_MS;
    }

    sendHostMetaIfNeeded(now, force);

    netSnapSeq += 1;
    netSnapCountWindow += 1;
    const bin = encodeBinarySnapshot();
    conn.send(bin);

    // Ripeti ogni evento per 5 snapshot consecutivi
    for (let i = netEventsRing.length - 1; i >= 0; i--) {
      netEventsRing[i].ttl -= 1;
      if (netEventsRing[i].ttl <= 0) netEventsRing.splice(i, 1);
    }
  }

  function applyGuestMeta(m) {
    const g = typeof m.g === 'number' ? m.g : 0;
    if (g < netGen) return;
    if (g > netGen) {
      ensureGuestInMatch(g, m.rk);
    }
    if (Array.isArray(m.rk)) {
      m.rk.forEach((rk, idx) => {
        const safe = validRosterKey(rk, DEFAULT_ROSTER[idx]);
        if (!fighters[idx] || fighters[idx].rosterKey !== safe) {
          const prevX = fighters[idx] ? fighters[idx].x : (STAGE_W / 2 + (idx === 0 ? -190 : 190));
          const prevFc = fighters[idx] ? fighters[idx].facing : (idx === 0 ? 1 : -1);
          fighters[idx] = createFighter(idx, safe, prevX, prevFc);
        }
      });
    }
    if (typeof m.bt === 'string') bannerText = m.bt;
    if (typeof m.bs === 'string') bannerSub = m.bs;
  }

  function ensureGuestInMatch(g, rkArr) {
    netPhase = 'match';
    netGen = g;
    netLocalReady = false;
    netOppReady = false;
    resetEndPostState();
    netSnapBuf = [];
    netClockInit = false;
    healthBonus = null;
    healthBonusUsedThisRound = false;
    stopMenuMusic();
    pausedByMenu = false;
    document.getElementById('select-overlay').classList.add('hidden');
    document.getElementById('lobby-overlay').classList.add('hidden');
    document.getElementById('end-overlay').classList.add('hidden');
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('shell').classList.add('in-match');
    if (fighters.length < 2) {
      fighters = [
        createFighter(0, validRosterKey(rkArr && rkArr[0], selectedRoster[0] || DEFAULT_ROSTER[0]), STAGE_W / 2 - 190, 1),
        createFighter(1, validRosterKey(rkArr && rkArr[1], selectedRoster[1] || DEFAULT_ROSTER[1]), STAGE_W / 2 + 190, -1)
      ];
    }
    syncMobileLayout();
  }

  function handleGuestBinarySnapshot(raw) {
    if (mode !== 'net-guest') return;
    const dv = raw instanceof ArrayBuffer
      ? new DataView(raw)
      : new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    if (dv.byteLength < 51 || dv.getUint8(0) !== BIN_TAG_SNAP) return;

    let o = 1;
    const g = dv.getUint16(o, true); o += 2;
    const seq = dv.getUint32(o, true); o += 4;
    const hostMs = dv.getUint32(o, true); o += 4;
    const ackInSeq = dv.getUint32(o, true); o += 4;
    if (g < netGen) return;

    const rt = dv.getUint8(o); o += 1;
    const rp = PHASE_LIST[dv.getUint8(o)] || 'fight'; o += 1;
    const rn = dv.getUint8(o); o += 1;
    const cx = dv.getInt16(o, true); o += 2;

    const fArr = [];
    for (let i = 0; i < 2; i++) {
      const x = dv.getInt16(o, true); o += 2;
      const y = dv.getInt16(o, true); o += 2;
      const flags = dv.getUint8(o); o += 1;
      const fc = (flags & 1) ? 1 : -1;
      const s = STATE_LIST[(flags >> 1) & 0x0f] || 'idle';
      const mn = MOVE_LIST[(flags >> 5) & 0x07] || null;
      const hp = dv.getUint8(o); o += 1;
      const thp = dv.getUint8(o); o += 1;
      const mt = dv.getUint8(o); o += 1;
      const r = dv.getUint8(o); o += 1;
      const st = dv.getInt16(o, true) / 1000; o += 2;
      const fl = dv.getUint8(o) / 100; o += 1;
      const cc = dv.getUint8(o); o += 1;
      const ct = dv.getUint8(o) / 100; o += 1;
      fArr.push({ x, y, fc, hp, thp, mt, r, s, st, mn, fl, cc, ct });
    }

    const hasHb = dv.getUint8(o); o += 1;
    let hb = null;
    if (hasHb) {
      const hbx = dv.getInt16(o, true); o += 2;
      const hby = dv.getInt16(o, true); o += 2;
      const hbl = dv.getUint16(o, true) / 100; o += 2;
      hb = { x: hbx, y: hby, life: hbl, maxLife: 8.0 };
    }

    const prCount = dv.getUint8(o); o += 1;
    const pr = [];
    for (let i = 0; i < prCount; i++) {
      const id = dv.getUint16(o, true); o += 2;
      const px = dv.getInt16(o, true); o += 2;
      const py = dv.getInt16(o, true); o += 2;
      const kIdx = dv.getUint8(o); o += 1;
      const dir = dv.getUint8(o) ? 1 : -1; o += 1;
      const kind = PROJ_KINDS[kIdx] || PROJ_KINDS[0];
      const sty = PROJ_STYLE_BY_KIND[kind] || { color: '#fff', core: '#fff' };
      pr.push({ id, x: px, y: py, dir, color: sty.color, core: sty.core, kind });
    }

    const evCount = dv.getUint8(o); o += 1;
    const evs = [];
    for (let i = 0; i < evCount; i++) {
      const id = dv.getUint16(o, true); o += 2;
      const typeIdx = dv.getUint8(o); o += 1;
      const ex = dv.getInt16(o, true); o += 2;
      const ey = dv.getInt16(o, true); o += 2;
      const a = dv.getUint8(o); o += 1;
      const b = dv.getUint8(o); o += 1;
      evs.push({ id, typeIdx, x: ex, y: ey, a, b });
    }

    if (netPhase !== 'match' || g > netGen) {
      ensureGuestInMatch(g, null);
    }

    // Esegui gli eventi affidabili una volta sola (anche se lo snapshot fosse fuori ordine)
    for (let i = 0; i < evs.length; i++) executeNetEvent(evs[i]);

    // Scarta snapshot vecchi / fuori ordine
    if (seq <= netLastSnapSeq) return;
    netLastSnapSeq = seq;
    netLastHostMs = hostMs;
    netSnapCountWindow += 1;

    const now = performance.now();
    if (ackInSeq > 0 && netInSendTimes.has(ackInSeq)) {
      const rtt = now - netInSendTimes.get(ackInSeq);
      netInSendTimes.delete(ackInSeq);
      updateRttSample(rtt);
    }
    if (netLastSnapRecvMs > 0) {
      const arrivalGap = now - netLastSnapRecvMs;
      const jitterSample = Math.abs(arrivalGap - SNAP_INTERVAL_MS);
      if (netRttMs === 0) netJitterMs += (jitterSample - netJitterMs) * 0.125;
    }
    netLastSnapRecvMs = now;

    const offsetSample = now - hostMs;
    if (!netClockInit || Math.abs(offsetSample - netClockOffsetMs) > 250) {
      netClockOffsetMs = offsetSample;
      netClockInit = true;
    } else {
      netClockOffsetMs += (offsetSample - netClockOffsetMs) * 0.08;
    }

    netSnapBuf.push({ seq, hostMs, recvMs: now, rt, rp, rn, cx, f: fArr, pr, hb });
    if (netSnapBuf.length > 16) netSnapBuf.shift();

    // Applica subito le transizioni discrete di fine partita
    const prevPhase = roundPhase;
    if (rp === 'over' && prevPhase !== 'over') {
      roundPhase = 'over';
      fArr.forEach((d, idx) => { if (fighters[idx]) fighters[idx].rounds = d.r; });
      showEndScreen();
    } else if (rp !== 'over') {
      const endOv = document.getElementById('end-overlay');
      if (!endOv.classList.contains('hidden')) {
        endOv.classList.add('hidden');
        syncMobileLayout();
      }
    }
  }

  function applyDiscreteFromSnap(snap) {
    roundTimer = snap.rt;
    roundPhase = snap.rp;
    roundNum = snap.rn;
    healthBonus = snap.hb ? { x: snap.hb.x, y: snap.hb.y, life: snap.hb.life, maxLife: 8.0 } : null;
    for (let idx = 0; idx < 2; idx++) {
      const d = snap.f[idx];
      const f = fighters[idx];
      if (!f || !d) continue;
      f.facing = d.fc;
      f.hp = d.hp;
      f.trailHp = d.thp;
      f.meter = d.mt;
      f.rounds = d.r;
      f.state = d.s;
      f.moveName = d.mn;
      f.flashTimer = d.fl;
      f.comboCount = d.cc || 0;
      f.comboTimer = d.ct || 0;
    }
  }

  function renderGuestInterpolated(now) {
    if (mode !== 'net-guest' || netPhase !== 'match' || netSnapBuf.length === 0 || fighters.length < 2) return;

    const interpDelayMs = Math.max(40, Math.min(60, 40 + netJitterMs * 0.5));
    const renderHostMs = (now - netClockOffsetMs) - interpDelayMs;
    const len = netSnapBuf.length;
    const last = netSnapBuf[len - 1];

    // Caso 1: renderHostMs dentro la finestra del buffer -> interpola fra A e B
    if (len >= 2 && renderHostMs <= last.hostMs) {
      let idxB = len - 1;
      for (let i = 1; i < len; i++) {
        if (netSnapBuf[i].hostMs >= renderHostMs) { idxB = i; break; }
      }
      const A = netSnapBuf[idxB - 1];
      const B = netSnapBuf[idxB];
      applyDiscreteFromSnap(B);

      const discont = (A.rn !== B.rn) || (A.rp !== B.rp) || (B.hostMs <= A.hostMs);
      const t = discont ? 1 : Math.max(0, Math.min(1, (renderHostMs - A.hostMs) / (B.hostMs - A.hostMs)));

      cameraX = (discont || Math.abs(B.cx - A.cx) > 140) ? B.cx : (A.cx + (B.cx - A.cx) * t);

      for (let i = 0; i < 2; i++) {
        const f = fighters[i];
        const fa = A.f[i], fb = B.f[i];
        const bigJump = discont || Math.abs(fb.x - fa.x) > 110 || Math.abs(fb.y - fa.y) > 110;
        if (bigJump) {
          f.x = fb.x;
          f.y = fb.y;
          f.stateTime = fb.st;
        } else {
          f.x = fa.x + (fb.x - fa.x) * t;
          f.y = fa.y + (fb.y - fa.y) * t;
          f.stateTime = (fa.s === fb.s && fa.mn === fb.mn && fb.st >= fa.st)
            ? (fa.st + (fb.st - fa.st) * t)
            : fb.st;
        }
      }

      projectiles = B.pr.map((pb) => {
        if (!discont && pb.id) {
          const pa = A.pr.find(p => p.id === pb.id);
          if (pa && Math.abs(pb.x - pa.x) < 160 && Math.abs(pb.y - pa.y) < 120) {
            return Object.assign({}, pb, {
              x: pa.x + (pb.x - pa.x) * t,
              y: pa.y + (pb.y - pa.y) * t
            });
          }
        }
        return Object.assign({}, pb);
      });
      return;
    }

    // Caso 2: mancano snapshot nuovi -> estrapola al massimo 80 ms, poi resta fermo
    applyDiscreteFromSnap(last);
    const overMs = Math.max(0, renderHostMs - last.hostMs);
    const extrapMs = Math.min(80, overMs);
    const prev = len >= 2 ? netSnapBuf[len - 2] : null;
    const canExtrap = prev && extrapMs > 0 && prev.rn === last.rn && prev.rp === last.rp &&
      (last.hostMs - prev.hostMs) >= 10 && (last.hostMs - prev.hostMs) <= 120;

    if (!canExtrap) {
      cameraX = last.cx;
      for (let i = 0; i < 2; i++) {
        fighters[i].x = last.f[i].x;
        fighters[i].y = last.f[i].y;
        fighters[i].stateTime = last.f[i].st;
      }
      projectiles = last.pr.map(p => Object.assign({}, p));
      return;
    }

    const dtMs = last.hostMs - prev.hostMs;
    const k = extrapMs / dtMs;
    cameraX = Math.abs(last.cx - prev.cx) <= 140
      ? Math.max(0, Math.min(STAGE_W - W, last.cx + (last.cx - prev.cx) * k))
      : last.cx;

    for (let i = 0; i < 2; i++) {
      const f = fighters[i];
      const fa = prev.f[i], fb = last.f[i];
      if (Math.abs(fb.x - fa.x) <= 110 && Math.abs(fb.y - fa.y) <= 110) {
        f.x = Math.max(70, Math.min(STAGE_W - 70, fb.x + (fb.x - fa.x) * k));
        f.y = Math.min(GROUND_Y, fb.y + (fb.y - fa.y) * k);
        f.stateTime = (fa.s === fb.s && fa.mn === fb.mn) ? (fb.st + extrapMs / 1000) : fb.st;
      } else {
        f.x = fb.x; f.y = fb.y; f.stateTime = fb.st;
      }
    }

    projectiles = last.pr.map((pb) => {
      if (pb.id) {
        const pa = prev.pr.find(p => p.id === pb.id);
        if (pa && Math.abs(pb.x - pa.x) < 160 && Math.abs(pb.y - pa.y) < 120) {
          return Object.assign({}, pb, {
            x: pb.x + (pb.x - pa.x) * k,
            y: pb.y + (pb.y - pa.y) * k
          });
        }
      }
      return Object.assign({}, pb);
    });
  }

  function applyGuestSnapshot(s) {
    if (mode !== 'net-guest') return;
    const g = typeof s.g === 'number' ? s.g : 0;
    if (g < netGen) return;
    if (netPhase !== 'match' || g > netGen) {
      ensureGuestInMatch(g, s.rk);
    }
    roundTimer = s.rt;
    const prevPhase = roundPhase;
    roundPhase = s.rp;
    roundNum = s.rn;
    bannerText = s.bt;
    bannerSub = s.bs;
    cameraX = s.cx;

    s.f.forEach((d, idx) => {
      const rk = s.rk && s.rk[idx];
      if (rk && ROSTER[rk] && (!fighters[idx] || fighters[idx].rosterKey !== rk)) {
        fighters[idx] = createFighter(idx, rk, d.x, d.fc);
      }
      const f = fighters[idx];
      f.x = d.x; f.y = d.y; f.facing = d.fc;
      f.hp = d.hp; f.trailHp = d.thp; f.meter = d.mt;
      f.rounds = d.r; f.state = d.s; f.stateTime = d.st; f.moveName = d.mn;
      f.flashTimer = d.fl; f.comboCount = d.cc || 0; f.comboTimer = d.ct || 0;
    });
    projectiles = s.pr.map(p => ({ x: p.x, y: p.y, dir: p.d || 1, color: p.c, core: p.cr, kind: p.k }));
    healthBonus = s.hb ? { x: s.hb.x, y: s.hb.y, life: s.hb.l, maxLife: 8.0 } : null;

    if (s.ev && s.ev.length) {
      for (const e of s.ev) {
        if (e.type === 'hit') applyHitFeedback(e.data.tier, e.data.hx, e.data.hy, e.data.blocked, e.data.isKo);
        else if (e.type === 'special') playSfx(e.data && e.data.kind ? 'special_' + e.data.kind : 'special');
        else if (e.type === 'round') playSfx('round');
        else if (e.type === 'heal') applyHealFeedback(e.data.x, e.data.y);
      }
    }
    if (roundPhase === 'over' && prevPhase !== 'over') showEndScreen();
    if (roundPhase !== 'over') {
      const endOv = document.getElementById('end-overlay');
      if (!endOv.classList.contains('hidden')) {
        endOv.classList.add('hidden');
        syncMobileLayout();
      }
    }
  }

  // --- UI WIRING ---
  function showEndScreen() {
    const w = fighters[0].rounds >= 2 ? fighters[0] : fighters[1];
    document.getElementById('end-title').textContent = w.cfg.name + ' VINCE!';
    document.getElementById('end-score').textContent =
      fighters[0].cfg.name + ' ' + fighters[0].rounds + ' — ' + fighters[1].rounds + ' ' + fighters[1].cfg.name;
    document.getElementById('btn-end-select').style.display = '';
    resetEndPostState();
    renderEndOnlineUI();
    pausedByMenu = false;
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('end-overlay').classList.remove('hidden');
    syncMobileLayout();
  }

  // Shared portrait framing helper (used by HUD, VS preview, and Character Select cards)
  function drawHeadFramed(targetCtx, headImg, x, y, size, cfg, needFlip) {
    if (!headImg || !headImg.complete || headImg.naturalWidth <= 0) return false;
    const sw = headImg.naturalWidth;
    const sh = Math.round(headImg.naturalHeight * 0.80);
    const pad = size * 0.04;
    const inner = size - pad * 2;
    const hs = cfg.portraitScale || cfg.headScale || 1;
    const sc = Math.min(inner / sw, inner / sh) * hs;
    const drawW = sw * sc;
    const drawH = sh * sc;
    const offsetX = (size - drawW) / 2;
    // portraitOffsetY (opzionale nel ROSTER): sposta il viso in frazione di size (+ = giù, - = su)
    const offsetY = (size - drawH) / 2 + (cfg.portraitOffsetY || 0) * size;
    targetCtx.save();
    if (needFlip) {
      targetCtx.translate(x + size, y);
      targetCtx.scale(-1, 1);
      targetCtx.drawImage(headImg, 0, 0, sw, sh, offsetX, offsetY, drawW, drawH);
    } else {
      targetCtx.drawImage(headImg, 0, 0, sw, sh, x + offsetX, y + offsetY, drawW, drawH);
    }
    targetCtx.restore();
    return true;
  }

  function renderHeadToCanvas(canvasEl, key, desiredFacing) {
    if (!canvasEl) return;
    const cfg = ROSTER[key];
    const headImg = imgHeads[key];
    if (!cfg || !headImg) return;
    const draw = () => {
      const c = canvasEl.getContext('2d');
      const size = canvasEl.width;
      c.clearRect(0, 0, size, size);
      const needFlip = desiredFacing ? ((cfg.headFacing || 1) !== desiredFacing) : false;
      drawHeadFramed(c, headImg, 0, 0, size, cfg, needFlip);
    };
    if (headImg.complete && headImg.naturalWidth > 0) {
      draw();
    } else {
      headImg.addEventListener('load', draw, { once: true });
    }
  }

  // --- CHARACTER SELECT SCREEN ---
  function renderSelectUI() {
    const grid = document.getElementById('roster-grid');
    if (!grid) return;
    const keysList = Object.keys(ROSTER);
    const isNetSel = pendingMode === 'net-host' || pendingMode === 'net-guest';
    const mySlot = pendingMode === 'net-guest' ? 1 : 0;
    const p1Ready = isNetSel ? (pendingMode === 'net-host' ? netLocalReady : netOppReady) : false;
    const p2Ready = isNetSel ? (pendingMode === 'net-guest' ? netLocalReady : netOppReady) : false;

    // Update VS preview cards
    [0, 1].forEach((slot) => {
      const key = validRosterKey(selectedRoster[slot], DEFAULT_ROSTER[slot]);
      const cfg = ROSTER[key];
      const canvasEl = document.getElementById('fp-img-' + (slot + 1));
      const nameEl = document.getElementById('fp-name-' + (slot + 1));
      const specEl = document.getElementById('fp-spec-' + (slot + 1));
      const cardEl = document.getElementById('preview-p' + (slot + 1));
      if (canvasEl) {
        const desiredFacing = slot === 0 ? 1 : -1;
        renderHeadToCanvas(canvasEl, key, desiredFacing);
      }
      if (nameEl) nameEl.textContent = cfg.name;
      if (specEl) specEl.textContent = '★ ' + cfg.specialName;
      if (cardEl) {
        const isLockedSlot = isNetSel && slot !== mySlot;
        const isReadySlot = isNetSel && (slot === 0 ? p1Ready : p2Ready);
        cardEl.classList.toggle('active-slot', activeSelectSlot === slot && !isReadySlot);
        cardEl.classList.toggle('locked-slot', isLockedSlot);
        cardEl.classList.toggle('ready-slot', isReadySlot);
        cardEl.title = isNetSel
          ? (slot === mySlot ? 'La tua scelta' : 'Scelta dell\'avversario')
          : (slot === 0 ? 'Clicca per scegliere P1' : 'Clicca per scegliere P2 / CPU');
      }
    });

    const p1Label = document.querySelector('#preview-p1 .fp-slot');
    if (p1Label) {
      if (isNetSel) {
        p1Label.textContent = (pendingMode === 'net-host' ? 'TU (P1)' : 'AVVERSARIO (P1)') + (p1Ready ? ' • PRONTO ✓' : '');
      } else {
        p1Label.textContent = 'GIOCATORE 1 (P1)';
      }
    }
    const p2Label = document.getElementById('fp-slot-2');
    if (p2Label) {
      if (isNetSel) {
        p2Label.textContent = (pendingMode === 'net-guest' ? 'TU (P2)' : 'AVVERSARIO (P2)') + (p2Ready ? ' • PRONTO ✓' : '');
      } else {
        p2Label.textContent = pendingMode === 'cpu' ? 'AVVERSARIO (CPU)' : 'GIOCATORE 2 (P2)';
      }
    }

    // Online buttons & status
    const swapBtn = document.getElementById('btn-swap-picks');
    if (swapBtn) swapBtn.style.display = isNetSel ? 'none' : '';
    const startBtn = document.getElementById('btn-start-fight');
    if (startBtn) {
      if (isNetSel) {
        startBtn.textContent = netLocalReady ? 'ANNULLA' : 'PRONTO';
        startBtn.classList.toggle('btn-cpu', !netLocalReady);
        startBtn.classList.toggle('btn-2p', netLocalReady);
      } else {
        startBtn.textContent = 'COMBATTIMENTO!';
        startBtn.classList.add('btn-cpu');
        startBtn.classList.remove('btn-2p');
      }
    }
    const statusEl = document.getElementById('select-net-status');
    if (statusEl) {
      if (isNetSel) {
        statusEl.classList.remove('hidden');
        if (netLocalReady) statusEl.textContent = 'In attesa dell\'avversario...';
        else if (netOppReady) statusEl.textContent = 'Avversario pronto! Premi PRONTO per iniziare.';
        else statusEl.textContent = 'Scegli il tuo lottatore e premi PRONTO.';
      } else {
        statusEl.classList.add('hidden');
        statusEl.textContent = '';
      }
    }

    // Build dynamic roster grid
    grid.classList.toggle('locked', isNetSel && netLocalReady);
    grid.innerHTML = '';
    keysList.forEach((key) => {
      const cfg = ROSTER[key];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'roster-card';
      if (selectedRoster[0] === key) card.classList.add('sel-p1');
      if (selectedRoster[1] === key) card.classList.add('sel-p2');

      if (selectedRoster[0] === key) {
        const t1 = document.createElement('span');
        t1.className = 'rc-tag t1';
        t1.textContent = 'P1';
        card.appendChild(t1);
      }
      if (selectedRoster[1] === key) {
        const t2 = document.createElement('span');
        t2.className = 'rc-tag t2';
        t2.textContent = pendingMode === 'cpu' ? 'CPU' : 'P2';
        card.appendChild(t2);
      }

      const thumb = document.createElement('div');
      thumb.className = 'rc-thumb';
      const cv = document.createElement('canvas');
      cv.width = 136;
      cv.height = 136;
      cv.setAttribute('aria-label', cfg.name);
      renderHeadToCanvas(cv, key, 0);
      thumb.appendChild(cv);
      card.appendChild(thumb);

      const nm = document.createElement('div');
      nm.className = 'rc-name';
      nm.textContent = cfg.name;
      card.appendChild(nm);

      const tm = document.createElement('div');
      tm.className = 'rc-team';
      tm.textContent = cfg.team;
      card.appendChild(tm);

      card.onclick = () => {
        if (isNetSel && netLocalReady) return;
        ensureAudio();
        playSfx('block');
        if (isNetSel) {
          selectedRoster[mySlot] = key;
          renderSelectUI();
          sendOnlineSelectSync(true);
        } else {
          selectedRoster[activeSelectSlot] = key;
          if (activeSelectSlot === 0) activeSelectSlot = 1;
          renderSelectUI();
        }
      };
      grid.appendChild(card);
    });
  }

  function openCharacterSelect(targetMode) {
    pendingMode = targetMode;
    activeSelectSlot = targetMode === 'net-guest' ? 1 : 0;
    pausedByMenu = false;
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('shell').classList.remove('in-match');
    document.getElementById('menu-overlay').classList.add('hidden');
    document.getElementById('end-overlay').classList.add('hidden');
    document.getElementById('lobby-overlay').classList.add('hidden');
    document.getElementById('select-mode-sub').textContent =
      targetMode === 'net-host' ? 'ONLINE 1 VS 1 • SEI P1 (HOST)' :
      targetMode === 'net-guest' ? 'ONLINE 1 VS 1 • SEI P2 (OSPITE)' :
      (targetMode === 'cpu' ? '1P VS CPU' : '2P LOCALE') + ' • PIAZZALE QULO';
    renderSelectUI();
    document.getElementById('select-overlay').classList.remove('hidden');
    syncMobileLayout();
  }

  function backToMenu() {
    closeNet();
    mode = 'menu';
    healthBonus = null;
    healthBonusUsedThisRound = false;
    startMenuMusic();
    pausedByMenu = false;
    wasPausedByPortrait = false;
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('shell').classList.remove('in-match');
    document.getElementById('select-overlay').classList.add('hidden');
    document.getElementById('lobby-overlay').classList.add('hidden');
    document.getElementById('end-overlay').classList.add('hidden');
    document.getElementById('menu-overlay').classList.remove('hidden');
    document.getElementById('lobby-choice').classList.remove('hidden');
    document.getElementById('lobby-waiting').classList.add('hidden');
    setNetStatus('');
    syncMobileLayout();
  }

  document.getElementById('play-cpu').onclick = () => {
    ensureAudio();
    if (isTouchDevice) tryEnterFullscreenAndLandscape();
    openCharacterSelect('cpu');
  };
  document.getElementById('play-2p').onclick = () => {
    ensureAudio();
    openCharacterSelect('2p');
  };
  document.getElementById('preview-p1').onclick = () => {
    if (pendingMode === 'net-host' || pendingMode === 'net-guest') return;
    activeSelectSlot = 0;
    renderSelectUI();
  };
  document.getElementById('preview-p2').onclick = () => {
    if (pendingMode === 'net-host' || pendingMode === 'net-guest') return;
    activeSelectSlot = 1;
    renderSelectUI();
  };
  document.getElementById('btn-swap-picks').onclick = () => {
    if (pendingMode === 'net-host' || pendingMode === 'net-guest') return;
    ensureAudio();
    playSfx('block');
    selectedRoster = [selectedRoster[1], selectedRoster[0]];
    renderSelectUI();
  };
  document.getElementById('btn-start-fight').onclick = () => {
    ensureAudio();
    if (pendingMode === 'net-host' || pendingMode === 'net-guest') {
      playSfx('block');
      netLocalReady = !netLocalReady;
      renderSelectUI();
      sendOnlineSelectSync(true);
      if (mode === 'net-host' && netLocalReady && netOppReady) {
        startOnlineMatchFromSelect();
      }
      return;
    }
    document.getElementById('select-overlay').classList.add('hidden');
    resetMatch(pendingMode);
  };
  document.getElementById('select-back').onclick = backToMenu;
  function toggleOnlinePostVote(act) {
    if (!isNetMode() || netPhase !== 'match' || roundPhase !== 'over' || !conn || !conn.open) return;
    playSfx('block');
    if (netLocalPost === act) {
      netLocalPost = null;
      netLocalPostSince = 0;
      netPostTimedOut = false;
    } else {
      netLocalPost = act;
      netLocalPostSince = performance.now();
      netPostTimedOut = false;
    }
    renderEndOnlineUI();
    sendOnlinePostSync(true);
    if (mode === 'net-host') tryResolveHostPostConsensus();
  }

  document.getElementById('btn-end-select').onclick = () => {
    ensureAudio();
    if (isNetMode() && conn && conn.open) {
      toggleOnlinePostVote('select');
    } else {
      openCharacterSelect(mode === '2p' ? '2p' : 'cpu');
    }
  };
  document.getElementById('btn-end-wait-more').onclick = () => {
    ensureAudio();
    if (!isNetMode() || !netLocalPost) return;
    netLocalPostSince = performance.now();
    netPostTimedOut = false;
    renderEndOnlineUI();
  };
  document.getElementById('play-net').onclick = () => {
    ensureAudio();
    if (isTouchDevice) tryEnterFullscreenAndLandscape();
    document.getElementById('menu-overlay').classList.add('hidden');
    document.getElementById('lobby-overlay').classList.remove('hidden');
    syncMobileLayout();
  };
  document.getElementById('net-host').onclick = startHost;
  document.getElementById('net-join').onclick = () => joinRoom(document.getElementById('net-code-in').value);
  document.getElementById('lobby-back').onclick = backToMenu;
  document.getElementById('btn-menu-top').onclick = backToMenu;
  document.getElementById('btn-end-menu').onclick = () => {
    if (isNetMode() && conn && conn.open && netPhase === 'match' && roundPhase === 'over') {
      try { conn.send({ t: 'leave', g: netGen }); } catch (_) {}
    }
    backToMenu();
  };
  document.getElementById('btn-rematch').onclick = () => {
    ensureAudio();
    if (isNetMode() && conn && conn.open) {
      toggleOnlinePostVote('rematch');
    } else {
      document.getElementById('end-overlay').classList.add('hidden');
      resetMatch(mode);
    }
  };

  document.getElementById('copy-link-btn').onclick = () => {
    const code = document.getElementById('room-code-display').textContent;
    const url = location.origin + location.pathname + '?room=' + code;
    navigator.clipboard.writeText(url).then(() => setNetStatus('Link copiato! Invialo su WhatsApp.'))
      .catch(() => setNetStatus('Link: ' + url));
  };

  // --- MOBILE DETECTION, FULLSCREEN, ORIENTATION & TOUCH CONTROLS ---
  const _touchParam = new URLSearchParams(location.search).get('touch') === '1';
  const isTouchDevice = _touchParam ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches &&
     !window.matchMedia('(any-pointer: fine)').matches);
  document.body.classList.toggle('is-touch', isTouchDevice);

  const shellEl = document.getElementById('shell');
  const touchUiEl = document.getElementById('touch-ui');
  const portraitOverlayEl = document.getElementById('portrait-overlay');
  const pauseOverlayEl = document.getElementById('pause-overlay');
  const portraitMQ = window.matchMedia('(orientation: portrait)');

  function resetTouchInput() {
    for (const k in touchState) touchState[k] = false;
    for (const k in touchPtr) touchPtr[k] = null;
    updateDpadVisuals(0, 0);
    document.querySelectorAll('.tbtn.pressed').forEach(el => el.classList.remove('pressed'));
  }

  function vibrateShort() {
    try { if (navigator.vibrate) navigator.vibrate(10); } catch (_) {}
  }

  async function tryEnterFullscreenAndLandscape() {
    try {
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch (_) {}
    try {
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape');
      }
    } catch (_) {}
  }

  function toggleFullscreen() {
    try {
      if (!document.fullscreenEnabled) return;
      if (document.fullscreenElement) {
        fullscreenWanted = false; // uscita voluta: non rientrare da solo
        document.exitFullscreen().catch(() => {});
      } else {
        tryEnterFullscreenAndLandscape();
      }
    } catch (_) {}
  }

  function syncFullscreenLabels() {
    const active = !!document.fullscreenElement;
    const txt = active ? 'ESCI SCHERMO INTERO' : 'SCHERMO INTERO';
    ['btn-fullscreen', 'pm-fullscreen'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.style.display = document.fullscreenEnabled ? '' : 'none';
      el.textContent = txt;
      el.classList.toggle('active', active);
    });
  }
  syncFullscreenLabels();
  // Sui telefoni lo schermo intero si perde quando si esce dal browser (WhatsApp, notifiche...).
  // Se il giocatore lo stava usando, il primo tocco al rientro lo riattiva da solo:
  // niente da cercare o scorrere. Si spegne solo se lo chiude lui con il pulsante.
  let fullscreenWanted = false;
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) fullscreenWanted = true;
    syncFullscreenLabels();
    syncMobileLayout();
  });
  window.addEventListener('pointerup', () => {
    if (isTouchDevice && fullscreenWanted && document.fullscreenEnabled &&
        !document.fullscreenElement && !document.hidden) {
      tryEnterFullscreenAndLandscape();
    }
  }, true);

  // iOS Safari Add-to-Home-Screen hint (only on iOS Safari not launched as standalone PWA)
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.navigator.standalone === true;
  if (isIOS && !isStandalone) {
    try {
      if (!localStorage.getItem('qf_ios_hint_dismissed')) {
        document.getElementById('ios-a2hs-hint').classList.remove('hidden');
      }
    } catch (_) {}
  }
  document.getElementById('ios-hint-close').onclick = () => {
    document.getElementById('ios-a2hs-hint').classList.add('hidden');
    try { localStorage.setItem('qf_ios_hint_dismissed', '1'); } catch (_) {}
  };

  // Iframe fullscreen button on touch devices (opens GitHub Pages URL in new tab)
  const openTabBtn = document.getElementById('btn-open-fullscreen-tab');
  if (isTouchDevice && window.self !== window.top && openTabBtn) {
    openTabBtn.href = location.href;
    openTabBtn.classList.remove('hidden');
  }

  function openPausePanel() {
    pausedByMenu = true;
    resetTouchInput();
    sendGuestNeutralInput();
    const h2 = pauseOverlayEl.querySelector('h2');
    if (h2) h2.textContent = isNetMode() ? 'PARTITA ONLINE IN CORSO' : 'PAUSA';
    pauseOverlayEl.classList.remove('hidden');
  }

  function syncMobileLayout() {
    const inPortrait = isTouchDevice && portraitMQ.matches;
    const prevPortrait = pausedByPortrait;
    pausedByPortrait = inPortrait;
    portraitOverlayEl.classList.toggle('visible', inPortrait);

    const matchVisible =
      mode !== 'menu' &&
      document.getElementById('menu-overlay').classList.contains('hidden') &&
      document.getElementById('select-overlay').classList.contains('hidden') &&
      document.getElementById('lobby-overlay').classList.contains('hidden') &&
      document.getElementById('end-overlay').classList.contains('hidden');

    if (inPortrait) {
      if (!prevPortrait && matchVisible && mode === 'cpu') {
        wasPausedByPortrait = true;
      }
      resetTouchInput();
      sendGuestNeutralInput();
    } else if (prevPortrait && wasPausedByPortrait) {
      wasPausedByPortrait = false;
      if (mode === 'cpu' && matchVisible) {
        openPausePanel();
      }
    }

    const overlaysHidden =
      document.getElementById('menu-overlay').classList.contains('hidden') &&
      document.getElementById('select-overlay').classList.contains('hidden') &&
      document.getElementById('lobby-overlay').classList.contains('hidden') &&
      document.getElementById('end-overlay').classList.contains('hidden') &&
      pauseOverlayEl.classList.contains('hidden');

    const inActiveMatch = mode !== 'menu' && overlaysHidden && !inPortrait;

    if (isTouchDevice) {
      // Show touch controls ONLY during active gameplay in landscape
      touchUiEl.classList.toggle('visible', inActiveMatch);
      if (!inActiveMatch) resetTouchInput();

      // In active match landscape: guarantee >= 124px side bands so touch controls never cover fighters
      if (inActiveMatch) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const minBand = 126; // >= 110px per side (6px gap from 116px controls to canvas edge)
        const maxCanvasW = Math.max(320, Math.min(vw - minBand * 2, vh * (16 / 9)));
        shellEl.style.width = Math.floor(maxCanvasW) + 'px';
      } else {
        shellEl.style.width = '';
      }
    } else {
      shellEl.style.width = '';
      touchUiEl.classList.toggle('visible', opts.touch);
    }
  }

  if (portraitMQ.addEventListener) portraitMQ.addEventListener('change', syncMobileLayout);
  else if (portraitMQ.addListener) portraitMQ.addListener(syncMobileLayout);
  window.addEventListener('resize', syncMobileLayout);
  window.addEventListener('orientationchange', syncMobileLayout);

  // Sync audio/CRT toggle helpers (shared between desktop #topbar and mobile #pause-overlay)
  function syncAudioUI() {
    applyAudioSession();
    if (!opts.audio) stopMenuMusic(); else { unlockAudio(); startMenuMusic(); }
    refreshAudioLabels();
  }
  function refreshAudioLabels() {
    const txt = !opts.audio ? 'AUDIO OFF' : (HAS_AUDIO_SESSION && !audioForce) ? 'AUDIO AUTO' : 'AUDIO ON';
    ['btn-audio', 'pm-audio'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.textContent = txt; el.classList.toggle('active', opts.audio); }
    });
  }
  function syncCrtUI() {
    shellEl.classList.toggle('crt', opts.crt);
    const txt = opts.crt ? 'CRT ON' : 'CRT OFF';
    ['btn-crt', 'pm-crt'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.textContent = txt; el.classList.toggle('active', opts.crt); }
    });
  }

  // Topbar toggles (desktop + menu)
  // iPhone: AUTO (segue il silenzioso) -> ON (suona sempre) -> OFF -> AUTO. Altrove: ON <-> OFF.
  function cycleAudio() {
    if (!HAS_AUDIO_SESSION) { opts.audio = !opts.audio; }
    else if (opts.audio && !audioForce) { audioForce = true; }
    else if (opts.audio) { opts.audio = false; audioForce = false; }
    else { opts.audio = true; }
    syncAudioUI();
  }
  document.getElementById('btn-audio').onclick = cycleAudio;
  refreshAudioLabels(); // su iPhone l'etichetta iniziale è AUDIO AUTO
  document.getElementById('btn-crt').onclick = () => { opts.crt = !opts.crt; syncCrtUI(); };
  document.getElementById('btn-fullscreen').onclick = toggleFullscreen;

  // Mobile pause button & overlay
  document.getElementById('btn-mobile-pause').onclick = () => {
    openPausePanel();
    syncMobileLayout();
  };
  document.getElementById('pm-resume').onclick = () => {
    pausedByMenu = false;
    wasPausedByPortrait = false;
    pauseOverlayEl.classList.add('hidden');
    syncMobileLayout();
  };
  document.getElementById('pm-audio').onclick = cycleAudio;
  document.getElementById('pm-crt').onclick = () => { opts.crt = !opts.crt; syncCrtUI(); };
  document.getElementById('pm-fullscreen').onclick = toggleFullscreen;
  document.getElementById('pm-menu').onclick = backToMenu;

  // --- REAL CIRCULAR 8-SECTOR D-PAD (single zone + setPointerCapture + 18% deadzone + multi-touch) ---
  const dpadEl = document.getElementById('dpad');
  const dpadNub = document.getElementById('dpad-nub');
  const dpadArms = {
    up: dpadEl.querySelector('.dpad-arm.up'),
    down: dpadEl.querySelector('.dpad-arm.down'),
    left: dpadEl.querySelector('.dpad-arm.left'),
    right: dpadEl.querySelector('.dpad-arm.right')
  };

  function updateDpadVisuals(nx, ny) {
    const maxOff = 24;
    if (dpadNub) dpadNub.style.transform = `translate(${(nx * maxOff).toFixed(1)}px, ${(ny * maxOff).toFixed(1)}px)`;
    dpadArms.up.classList.toggle('lit', touchState.up);
    dpadArms.down.classList.toggle('lit', touchState.down);
    dpadArms.left.classList.toggle('lit', touchState.left);
    dpadArms.right.classList.toggle('lit', touchState.right);
  }

  function applyDpadPointer(ev) {
    const rect = dpadEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2;
    const dx = ev.clientX - cx;
    const dy = ev.clientY - cy;
    const dist = Math.hypot(dx, dy);

    const prevMask = (touchState.left ? 1 : 0) | (touchState.right ? 2 : 0) | (touchState.up ? 4 : 0) | (touchState.down ? 8 : 0);

    if (dist < radius * 0.18) {
      touchState.left = touchState.right = touchState.up = touchState.down = false;
      updateDpadVisuals(0, 0);
      return;
    }

    const deg = Math.atan2(dy, dx) * (180 / Math.PI); // -180..180 (0=right, -90=up, 90=down)
    // Verso l'alto le diagonali sono un po' più larghe: "su" puro occupa 35 gradi
    touchState.right = (deg >= -72.5 && deg <= 67.5);
    touchState.down  = (deg >= 22.5 && deg <= 157.5);
    touchState.left  = (deg >= 112.5 || deg <= -107.5);
    touchState.up    = (deg <= -22.5 && deg >= -157.5);

    const newMask = (touchState.left ? 1 : 0) | (touchState.right ? 2 : 0) | (touchState.up ? 4 : 0) | (touchState.down ? 8 : 0);
    if (touchState.up && !(prevMask & 4)) noteTap(0, 'up');
    if (newMask !== prevMask && newMask !== 0) vibrateShort();

    const clampDist = Math.min(1, dist / radius);
    updateDpadVisuals((dx / dist) * clampDist, (dy / dist) * clampDist);
  }

  dpadEl.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    ensureAudio();
    // Un tocco nuovo sostituisce sempre quello memorizzato (che potrebbe essere rimasto "appeso")
    touchPtr.dpad = ev.pointerId;
    try { dpadEl.setPointerCapture(ev.pointerId); } catch (_) {}
    applyDpadPointer(ev);
  });
  dpadEl.addEventListener('pointermove', (ev) => {
    if (ev.pointerId !== touchPtr.dpad) return;
    ev.preventDefault();
    applyDpadPointer(ev);
  });
  const releaseDpad = (ev) => {
    if (ev.pointerId !== touchPtr.dpad) return;
    if (ev.cancelable) ev.preventDefault();
    touchPtr.dpad = null;
    touchState.left = touchState.right = touchState.up = touchState.down = false;
    updateDpadVisuals(0, 0);
  };
  dpadEl.addEventListener('pointerup', releaseDpad);
  dpadEl.addEventListener('pointercancel', releaseDpad);
  dpadEl.addEventListener('lostpointercapture', releaseDpad);

  // --- ATTACK BUTTONS (setPointerCapture so slight finger slip keeps pressed + multi-touch + vibrate) ---
  document.querySelectorAll('.tbtn').forEach(btn => {
    const act = btn.dataset.act;
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ensureAudio();
      touchPtr[act] = ev.pointerId; // il tocco nuovo sostituisce sempre quello vecchio
      try { btn.setPointerCapture(ev.pointerId); } catch (_) {}
      touchState[act] = true;
      noteTap(0, act);
      btn.classList.add('pressed');
      vibrateShort();
    });
    const releaseBtn = (ev) => {
      if (ev.pointerId !== touchPtr[act]) return;
      if (ev.cancelable) ev.preventDefault();
      touchPtr[act] = null;
      touchState[act] = false;
      btn.classList.remove('pressed');
    };
    btn.addEventListener('pointerup', releaseBtn);
    btn.addEventListener('pointercancel', releaseBtn);
    btn.addEventListener('lostpointercapture', releaseBtn);
  });

  // Block double-tap zoom / long-press / rubber-band scroll on canvas & touch controls
  document.addEventListener('touchstart', (ev) => {
    if (ev.target && ev.target.closest('button, a, input, label, select, textarea, .fighter-preview')) return;
    if (ev.target && (ev.target.closest('#shell') || ev.target.closest('#touch-ui'))) {
      ev.preventDefault();
    }
  }, { passive: false });

  // Flush neutral input immediately on tab blur / background so online P2 never gets stuck
  window.addEventListener('blur', () => {
    resetTouchInput();
    sendGuestNeutralInput();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resetTouchInput();
      sendGuestNeutralInput();
    }
  });

  // Comandi touch automatici sui telefoni (niente pulsante: sul PC non servono; per provarli ?touch=1)
  if (isTouchDevice) opts.touch = true;
  syncMobileLayout();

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
