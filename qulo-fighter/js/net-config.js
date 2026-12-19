// Server ICE per il gioco online (WebRTC via PeerJS).
//
// STUN basta quando i due giocatori sono sulla stessa rete o su reti domestiche "normali".
// Per collegare reti che non si vedono direttamente (es. telefono in 4G e PC sul Wi-Fi,
// reti aziendali o scolastiche) serve anche un server TURN, che fa da ponte.
//
// I server TURN gratuiti inclusi in PeerJS (eu-0/us-0.turn.peerjs.com) e openrelay.metered.ca
// non esistono più (verificato il 20/12/2026). Per aggiungerne uno, crea un account gratuito
// presso un fornitore TURN e incolla qui le credenziali, ad esempio:
//
//   { urls: 'turn:<host-del-fornitore>:3478', username: '<utente>', credential: '<password>' },
//   { urls: 'turns:<host-del-fornitore>:443?transport=tcp', username: '<utente>', credential: '<password>' },
//
// Nota: queste credenziali finiscono nel sito pubblico. Usa un account dedicato al gioco,
// con un limite di traffico.
window.QF = window.QF || {};
QF.ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' }
];
