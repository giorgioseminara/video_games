# Qulo Fighter — Piazzale Qulo — Riepilogo per nuova chat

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
- Repo dell'utente: `https://github.com/giorgioseminara/video_games.git` (remote `origin`), branch `main` (vecchio fork `awesome-gamedev-agent-skills` rimosso).
- Commit base: `feat(street_fighter): add Qulo Fighter '96 Piazzale Qulo prototype and gamedev skills (Apache 2.0)`; contiene `qulo-fighter/` e una copia di alcune skill in `skills/`.
- Clone su un altro PC: `git clone https://github.com/giorgioseminara/video_games.git`.
- Gioco pubblicato su GitHub Pages: `https://giorgioseminara.github.io/video_games/qulo-fighter/index.html` (si aggiorna a ogni push su `main`). Il widget in `jimdo-widget.html` punta già lì; al 19/12/2026 non risulta ancora incollato nella home di qulocup.jimdofree.com.

## Stato di verifica (onesto)
- **Verificato in browser (`http://localhost:8765`, modalità `2P LOCALE`, 1280×720, zero errori in console):**
  - Ritagli teste da `locandina.jpg` rigenerati con `py qulo-fighter/assets/src/make_heads.py` (`head_verde_cut.png` 148×209, `head_rosso_cut.png` 142×212): margini trasparenti >= 4 px, nessun bordo tagliato né alone colorato, contorno `#111` con anti-alias (~577–578 px semitrasparenti) e collo prolungato con sfumatura del colore pelle campionato (non più righe verticali ripetute). Parità visiva confermata in browser rispetto ai ritagli precedenti.
  - Asse del viso allineato all'asse del busto: nel poster il viso del rosso è inclinato di circa 14,5°, quello del verde (di 3/4) è già quasi verticale. `ROSTER` in `game.js` ha per ogni personaggio `headAxisDeg` (inclinazione fronte-mento nel PNG, + = cima verso destra), `chinU` (aggancio orizzontale: per un viso di 3/4 usare il baricentro del cranio, non il mento, che sta più avanti) e `chinV` (altezza del mento): la testa viene raddrizzata attorno a quel punto, appoggiato allo scollo. Per i nuovi personaggi vanno misurati questi tre valori e controllati a occhio in gioco: sui visi di 3/4 la linea degli occhi inganna (per il verde dava 6,5° che in gioco facevano pendere la testa indietro).
  - Proporzioni ~1:4 (testa 44 px, spalle 58 px, busto allungato), pivot di rotazione alla base del collo, compensazione inversa dello squash & stretch al salto/atterraggio (volto indeformato).
  - Stati verificati con screenshot: idle, camminata, accovacciata, salto, pugno, calcio, montante (colpo alla testa a segno), speciale, parata (0 danno), hitstun, scambio di lato dopo salto oltre l'avversario, K.O. con stelline orbitanti e posa vittoria.
  - Pushbox (`minSep = 82`): nessun compenetramento dei volti nel corpo a corpo; hurtbox estesa fino alla cima della testa.
  - HUD e barra utilità: ritratti completi fronte-mento, barre vita non coperte. In partita la barra utilità (MENU/AUDIO/CRT/SHAKE/TOUCH) sta in basso al centro, sempre visibile, su una riga sola e più piccola. Provata una tendina ⚙: scartata dall'utente perché costa un clic in più. Da controllare su telefono con i comandi touch attivi, perché i pulsanti negli angoli in basso potrebbero toccarsi.
  - Note minori osservate: se il K.O. avviene al bordo sinistro, lo scivolamento può spingere parzialmente la testa del K.O. fuori schermo; il sottotitolo del banner vittoria può sovrapporsi al pugno alzato se P1 è al centro.
- **Verificato dopo refactoring data-driven (`http://localhost:8766`, 1280×720, zero errori in console):**
  - `1P vs CPU`: selezione, avvio, lancio speciale (blatta), uscita al menu.
  - `2P LOCALE` con `SCAMBIA P1 ↔ P2`: `CAP. CALONNO` su P1 (banana) vs `CAP. FAUNI` su P2 (blatta), partita completa (2–0), `RIVINCITA` con personaggi scambiati mantenuti, uscita al menu.
  - **Online 1v1 (due schede via PeerJS con `?room=`):** host + guest connessi con personaggi scambiati sincronizzati sul guest (`rk`), partita completa (2–0), `RIVINCITA` sincronizzata su entrambe le schede, uscita pulita.
  - Menu e box controlli aggiornati (`QULO FIGHTER / ★ PIAZZALE QULO ★`, `GIOCATORE 1 (P1)` / `GIOCATORE 2 (P2)`).
- **Limiti noti dell'online:** canale non affidabile (`reliable: false`: eventi e richiesta di rivincita possono perdersi); se la scheda dell'host va in secondo piano la partita si ferma; il guest vede i propri comandi con il ritardo di andata e ritorno, senza interpolazione; un terzo giocatore con lo stesso codice prende il posto del guest.
- **Non ancora verificato:** online tra due dispositivi su reti diverse, partita completa fino al K.O. in `1P vs CPU`, touch su telefono, gamepad fisico, ascolto effettivo dell'audio Web Audio.

## Come aggiungere un nuovo personaggio
1. Aggiungi una voce in `qulo-fighter/assets/src/heads.json` (`key`, riquadro `crop` in `locandina.jpg`, `bg_mode`, `head_facing`, eventuale `rotate_deg`, `neck_cut_y` / `cut_lines`).
2. Esegui `py qulo-fighter/assets/src/make_heads.py` (puoi usare `--dry-run --out-dir ...` per un'anteprima): salva `assets/src/head_<key>_cut.png`, rigenera `js/heads.js` e stampa stime iniziali di `headAxisDeg`, `chinU`, `chinV`.
3. Aggiungi la voce in `ROSTER` dentro `qulo-fighter/js/game.js` usando `makeRosterEntry(id, teamKey, { name, specialName, projKind, projColor, projCore, accessories, headFacing, headAxisDeg, chinU, chinV })`.
4. Aggiorna le versioni `?v=` in `qulo-fighter/index.html` e controlla l'allineamento in gioco (`py -m http.server 8766 --directory qulo-fighter`), rifinendo a occhio `headAxisDeg`, `chinU`, `chinV`.

## Prossimi passi
1. Completare il playtest: `1P vs CPU`, online tra due browser, touch su telefono, audio (il `2P LOCALE` è già stato provato).
2. Rinominare la cartella in `00-qulo-fighter` (`git mv`), aggiornare il link in `jimdo-widget.html`, commit `feat(street_fighter): ...` e push.
3. Incollare il widget (`jimdo-widget.html`) in Jimdo e provare l'online tra due dispositivi reali.
4. Aggiungere gli altri personaggi (8 giocatori + 2 mascotte) con nomi, caratteristiche e mosse speciali: l'utente ha detto di essere pronto a fornire nomi e soprannomi.
5. Eventuali: schermata di selezione personaggio, più arene, rifinitura audio e animazioni.

## Note di metodo
- La repo contiene skill utili: `game-loop`, `game-feel`, `input-systems`, `create-game-assets`, `web-game-playtest`, `phaser-core`, `itch-publish`. Non esistono skill specifiche per picchiaduro o netcode web.
- Rispondere in italiano; l'utente ha una quota settimanale limitata, quindi lavorare in modo essenziale.
