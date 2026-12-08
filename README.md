<p align="center">
  <img src="docs/banner.png" alt="GuitarWork — palestra interattiva per chitarra acustica ed elettrica" />
</p>

<h1 align="center">GuitarWork</h1>

<p align="center">
  Palestra web per chitarra acustica ed elettrica: accordi, scale, ritmo, orecchio e progressi.<br />
  Corde suonabili con un tap, col trascinamento o con la tastiera del computer — nessuna chitarra richiesta per iniziare.
</p>

<p align="center">
  <img src="docs/screenshots/chords.png" alt="Vista Accordi: chitarra suonabile, barra delle sei corde e libreria degli accordi" width="880" />
</p>

---

## Indice

- [Funzioni](#funzioni)
- [Screenshot](#screenshot)
- [Stack](#stack)
- [Avvio rapido](#avvio-rapido)
- [Script](#script)
- [Deploy](#deploy)
- [Struttura del progetto](#struttura-del-progetto)
- [Comandi di gioco](#comandi-di-gioco)
- [Test](#test)
- [Privacy](#privacy)
- [Copyright](#copyright)

## Funzioni

| Area | Cosa fa |
| --- | --- |
| **Pratica guidata** | Esercizi con valutazione in tempo reale di note, accordi e ritmo, con percorso a difficoltà crescente. |
| **Suona** | Play-along con base ritmica: la chitarra segue la progressione e segnala colpi e cambi. |
| **Accordi** | Libreria di accordi con diteggiatura, diagrammi e chitarra animata che mostra le dita sulla tastiera. |
| **Accordatore** | Rilevamento dell'intonazione dal microfono locale, con indicazione di calante e crescente. |
| **Metronomo** | Tempo, suddivisione e accenti, oltre al controllo della latenza audio. |
| **Progressi** | Storico degli esercizi, punti deboli e suggerimenti su cosa ripassare. |

Altri dettagli:

- **Chitarra disegnata in SVG** (acustica ed elettrica) con corde pizzicabili, animazione della pennata e dita sugli accordi.
- **Quattro modi per suonare le corde**: tap sulla corda, trascinamento sulla chitarra, barra delle sei corde sotto lo strumento, tastiera del computer.
- **Suono sintetizzato** con la Web Audio API: nessun campione da scaricare, nessun file audio nel repository.
- **Salvataggio locale** di impostazioni e progressi, senza account né servizi esterni.
- **Layout responsive** pensato prima per il telefono: navigazione a barra in basso e aree di tocco da 44 px.
- **Installabile sul telefono (PWA)**: manifest, icone e service worker; dopo la prima visita accordi, metronomo e accordatore si aprono anche senza rete.
- **Schermo sempre acceso** durante esercizi e metronomo, con la Screen Wake Lock dove il browser la supporta.

## Screenshot

<p align="center">
  <img src="docs/screenshots/desktop.png" alt="Vista Pratica su desktop: esercizi, microfono e chitarra" width="49%" />
  <img src="docs/screenshots/mobile.png" alt="La scheda delle corde su telefono: chitarra, barra delle sei corde e tasti" width="24%" />
</p>

## Stack

- **React 19** con TypeScript in modalità `strict`, nessuna libreria di stato esterna.
- **Vite 6** per il dev server e la build.
- **Vitest 2** per i test di dominio, audio e geometria degli accordi.
- **CSS unico** (`src/styles.css`) con variabili e tema scuro indaco, accenti lime, viola e teal, chitarra animata in SVG.
- Nessuna dipendenza di runtime oltre a React: audio, diagrammi e animazioni sono scritti a mano.

## Avvio rapido

Serve **Node.js 18.18 o superiore**.

```bash
git clone https://github.com/jeaders/GuitarWork.git
cd GuitarWork
npm install
npm run dev
```

Il dev server espone l'app su `http://127.0.0.1:5173/`.

Per la build di produzione:

```bash
npm run build    # typecheck + build in dist/
npm run preview  # anteprima della build
```

## Script

| Comando | Descrizione |
| --- | --- |
| `npm run dev` | Dev server Vite con hot reload. |
| `npm run build` | TypeScript in controllo stretto, poi build in `dist/`. |
| `npm run preview` | Serve la build di `dist/`. |
| `npm run typecheck` | Solo controllo dei tipi (`tsc --noEmit`). |
| `npm test` | Suite Vitest completa, una volta. |
| `npm run test:watch` | Vitest in watch mode. |

## Deploy

Il progetto produce una build statica: nessun backend, nessuna variabile d'ambiente, nessun segreto da configurare.

Su [Netlify](https://www.netlify.com/) il repository è già pronto: le impostazioni stanno in `netlify.toml`.

1. Netlify → **Add new site** → **Import an existing project** → GitHub → `jeaders/GuitarWork`.
2. Build command (`npm run build`) e publish directory (`dist`) vengono lette da `netlify.toml`, insieme a Node 22.
3. **Deploy site**. Da quel momento ogni push su `main` aggiorna la produzione e ogni pull request genera una Deploy Preview.

La build esegue anche `tsc --noEmit`, quindi un errore di tipo blocca il deploy invece di pubblicare una versione rotta.

Le anteprime social (`og:image` e `og:url`) usano l'indirizzo che Netlify passa alla build tramite `URL` e `DEPLOY_PRIME_URL`: ogni deploy, comprese le preview, condivide la card giusta senza toccare i file. In locale puntano al dev server.

## Struttura del progetto

```
GuitarWork/
├── public/                  # icone, manifest, card social e service worker
├── src/
│   ├── audio/               # sintesi, metronomo, base, microfono e rilevamento intonazione
│   ├── domain/              # accordi, scale, armonia, curriculum, punteggi, storage
│   ├── state/               # stato applicativo e persistenza locale
│   ├── ui/                  # viste (Pratica, Accordi, PlayAlong, Tuner…) e componenti
│   ├── App.tsx              # layout e navigazione
│   ├── styles.css           # tema completo
│   └── main.tsx
├── docs/                    # sorgenti SVG di banner, icona e card social, screenshot
└── index.html
```

## Comandi di gioco

Sulla chitarra disegnata:

- **Tap** su una corda: suona la corda più vicina al dito.
- **Trascinamento**: con mouse o penna la corda segue il puntatore; con il dito si contano i pixel di spostamento dal punto di partenza (circa 26 px per corda), così non serve mirare al pixel.
- **Barra delle corde**: sei celle da 44 px con nota e numero di corda, comode anche su schermo piccolo.

Con la tastiera fisica (funziona per posizione del tasto, quindi anche su AZERTY e QWERTZ):

| Tasto | Azione |
| --- | --- |
| `A` `S` `D` `F` `G` `H` | Sesta, quinta, quarta, terza, seconda e prima corda. |
| `Spazio` | Pennata, solo con la chitarra a fuoco o sotto il puntatore. |

## Test

```bash
npm test
```

La suite copre la teoria degli accordi, le scale, il curriculum, i punteggi, la geometria dei diagrammi, la sintesi audio, il metronomo, il rilevamento dell'intonazione e la mappatura della tastiera della chitarra.

## Privacy

Tutto gira nel browser: l'audio è sintetizzato in locale, il microfono serve solo all'accordatore e non viene inviato da nessuna parte, impostazioni e progressi sono salvati in `localStorage`. Non ci sono backend, analytics o tracciamenti.

## Copyright

© 2026 **[Alex Mirici — Web Developer](https://github.com/jeaders)**. Tutti i diritti riservati.

Il codice è pubblicato a scopo di consultazione e portafoglio; marchio, grafica e contenuti restano di proprietà dell'autore. Per usi diversi vedi [LICENSE](LICENSE).
