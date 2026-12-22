// Server ICE per il gioco online (WebRTC via PeerJS).
//
// STUN basta quando i due giocatori sono sulla stessa rete o su reti domestiche "normali".
// TURN (Metered, piano gratuito) fa da ponte tra reti che non si vedono direttamente,
// es. telefono in 4G e PC sul Wi-Fi. Dettagli in TURN-SETUP.md.
//
// Nota: queste credenziali finiscono nel sito pubblico. Il piano gratuito si ferma a
// 500 MB al mese senza addebiti. Qui NON va mai messa la Secret key di Metered.
window.QF = window.QF || {};
(function () {
  const TURN_USER = 'f846becfbf4e5bcb7a0535bf';
  const TURN_PASS = '1XRlVi0pf8FqtBwP';

  const turn = (urls) => ({ urls, username: TURN_USER, credential: TURN_PASS });

  QF.ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ];
  // Senza password si resta sul solo STUN, come prima.
  if (TURN_PASS && TURN_PASS !== 'INCOLLA_QUI_LA_PASSWORD') {
    QF.ICE_SERVERS.push(
      turn('turn:global.relay.metered.ca:80'),
      turn('turn:global.relay.metered.ca:80?transport=tcp'),
      turn('turn:global.relay.metered.ca:443'),
      turn('turns:global.relay.metered.ca:443?transport=tcp')
    );
  }
})();
