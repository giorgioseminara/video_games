# Server TURN per il gioco online

## Perché serve
Il gioco online usa WebRTC tramite PeerJS 1.5.4, con il solo DataChannel e senza un backend nostro: il sito è statico su GitHub Pages.

- Se i due giocatori stanno sulla stessa rete, o su reti che si vedono direttamente, basta STUN.
- Tra reti che non si vedono (telefono in 4G e PC sul Wi-Fi, reti aziendali o scolastiche) serve un server **TURN** che faccia da ponte.

I server TURN gratuiti inclusi in PeerJS (`eu-0`/`us-0.turn.peerjs.com`) e `openrelay.metered.ca` non esistono più: il loro nome non risolve (verificato il 20/12/2026).
Senza TURN, dopo 15 secondi il guest vede il messaggio «le due reti non si vedono direttamente».

## Scelta: Metered TURN, piano gratuito
- **Credenziali fisse:** si possono mettere nel JavaScript pubblico.
  - Cloudflare richiede un backend che generi credenziali temporanee.
  - Su Xirsys le credenziali statiche durano solo il periodo di prova.
- **Porte 80 e 443, anche TLS (`turns:`)**, incluse nel piano gratuito: servono per il 4G e per i firewall.
- **500 MB al mese**, con blocco al superamento della quota. Va verificato nella dashboard (vedi sotto).

### Consumo stimato
L'host manda circa 55 aggiornamenti al secondo, quindi una partita consuma alcuni MB.
In totale, **un centinaio di partite al mese** che passano dal server ponte (stima, non misurata).
Le partite con connessione diretta, tramite STUN, non consumano quota. Se la quota non bastasse, si può ridurre la frequenza degli aggiornamenti in `sendHostSnapshot`.

## Procedura
1. Creare un account gratuito su metered.ca.
2. Controllare nella dashboard:
   - il blocco al superamento della quota sia attivo;
   - **non** ci sia una carta collegata.

   Così le credenziali, che sono visibili nel sito pubblico, non possono generare costi.
3. Nella sezione TURN della dashboard, copiare `username` e `credential`, più gli indirizzi se sono diversi da `global.relay.metered.ca`.
4. Inserirli in `js/net-config.js`:

```js
QF.ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'turn:global.relay.metered.ca:80',                username: 'USERNAME', credential: 'PASSWORD' },
  { urls: 'turn:global.relay.metered.ca:80?transport=tcp',  username: 'USERNAME', credential: 'PASSWORD' },
  { urls: 'turn:global.relay.metered.ca:443',               username: 'USERNAME', credential: 'PASSWORD' },
  { urls: 'turns:global.relay.metered.ca:443?transport=tcp', username: 'USERNAME', credential: 'PASSWORD' }
];
```

5. Aumentare la versione dello script in `index.html` (`net-config.js?v=N`) per superare la cache del browser.
6. Verificare il collegamento costringendolo a passare dal ponte (`iceTransportPolicy: 'relay'`): deve comparire almeno un candidato `relay`, e la partita deve partire tra due schede.
7. Fare commit e push.

## Note
- Il codice usa già `QF.ICE_SERVERS`: se contiene un server `turn:`, il messaggio di errore smette di suggerire «stessa rete Wi-Fi» e propone di riprovare (funzioni `peerOptions()` e `hasTurn()` in `js/game.js`).
- Attenzione: `stun:https://google.com`, suggerito da un altro assistente, **non è valido**. Non va usato.
