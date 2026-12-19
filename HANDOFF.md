# Qulo Fighter '96 — Riepilogo per nuova chat

## Obiettivo
Picchiaduro 2D in HTML5 (Canvas + JS) stile Street Fighter anni '90 con i personaggi della Qulo Cup 2026 (locandina: squadre Fauni Faceti = verdi, Padre Calonno = rossi, ciascuna con 5 giocatori + mascotte).
Deve girare nel browser, avere multiplayer online 1v1 e poter essere incorporato come widget HTML su https://qulocup.jimdofree.com/

## Scelte concordate con l'utente
- Multiplayer: online (widget HTML per Jimdo).
- Grafica: facce ritagliate dalla locandina su corpi animati dal codice (no sprite IA). Niente grande grafica, stile 90s.
- Prima versione: solo i due capitani (le due figure in alto nella locandina).
- Arena: **Piazzale Qulo** (foto reale con i murales delle due squadre), NON lo Stadio Alpha Sport.
- Messaggi di commit: `feat(street_fighter): ...`
- L'utente vuole la cartella del gioco in cima all'elenco (rinomina prevista: `00-qulo-fighter`, NON ancora fatta in git).

## Cosa esiste (cartella `qulo-fighter/`)
- `index.html`: menu (1P vs CPU, 2P locale, Online 1v1), lobby online, schermata di fine match, controlli touch, toggle audio/CRT/shake.
- `js/game.js`: motore di gioco (pugno, calcio, montante, parata, proiettile speciale, barra vita con scia, barra energia, round al meglio di 3, timer 99, CPU semplice, hit-stop, camera shake con trauma, particelle, audio Web Audio, input buffer 140 ms, gamepad, touch).
- `js/heads.js`, `js/arena.js`: facce dei capitani e arena in base64 (generati da `assets/src/`).
- `assets/src/`: locandina, ritagli delle teste, foto Piazzale Qulo.
- `jimdo-widget.html`: iframe da incollare in Jimdo; va sostituito `URL_DEL_TUO_GIOCO` con l'indirizzo pubblico del gioco.
- Online: WebRTC via PeerJS (CDN unpkg), host autorevole a 60 Hz, il guest invia solo gli input; codice stanza a 4 caratteri e link `?room=XXXX`.

## Controlli
- P1 (e Online/1P): W A S D, F pugno, G calcio, H speciale (anche ↓→+pugno); in 1P/Online valgono anche frecce + J K L.
- P2 (2P locale): frecce, J/1 pugno, K/2 calcio, L/3 speciale. Gamepad e touch supportati.
- Parata: tenere indietro. Montante: giù + pugno.

## Repository e git
- Cartella locale: `D:\Giorgio\PycharmProjects\video_games`.
- Repo privato dell'utente: `https://github.com/giorgioseminara/video_games.git` (remote `origin`), branch `main` (vecchio fork `awesome-gamedev-agent-skills` rimosso).
- Commit base: `feat(street_fighter): add Qulo Fighter '96 Piazzale Qulo prototype and gamedev skills (Apache 2.0)`; contiene `qulo-fighter/` e una copia di alcune skill in `skills/`.
- Clone su un altro PC: `git clone https://github.com/giorgioseminara/video_games.git`.
- Nota: il repo su GitHub è **privato**; GitHub Pages gratuito richiede un repo pubblico (alternative: Netlify Drop, itch.io).

## Stato di verifica (onesto)
- `node --check` superato su game.js, heads.js, arena.js.
- **Nessun playtest in browser eseguito**: va provato (menu, 1P vs CPU, 2P, online tra due browser, touch). Possibili bug non verificati in combattimento, sincronizzazione online e rendering delle teste.
- Dal commit risulta un `game.js` più lungo di quello scritto in chat (1481 righe): controllare che il file corrisponda a quanto atteso.

## Prossimi passi
1. Playtest in browser e correzione bug.
2. Rinominare la cartella in `00-qulo-fighter` (`git mv`), aggiornare il link in `jimdo-widget.html`, commit `feat(street_fighter): ...` e push.
3. Pubblicare il gioco su un hosting statico pubblico (GitHub Pages, Netlify Drop, itch.io) e incollare il widget in Jimdo.
4. Aggiungere gli altri personaggi (8 giocatori + 2 mascotte) con nomi, caratteristiche e mosse speciali: l'utente ha detto di essere pronto a fornire nomi e soprannomi.
5. Eventuali: schermata di selezione personaggio, più arene, rifinitura audio e animazioni.

## Note di metodo
- La repo contiene skill utili: `game-loop`, `game-feel`, `input-systems`, `create-game-assets`, `web-game-playtest`, `phaser-core`, `itch-publish`. Non esistono skill specifiche per picchiaduro o netcode web.
- Rispondere in italiano; l'utente ha una quota settimanale limitata, quindi lavorare in modo essenziale.
