<p align="center">
  <img src="docs/banner.png" alt="GuitarWork — palestra interattiva per chitarra acustica ed elettrica" />
</p>

<p align="center">
  <a href="#funzioni"><img src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=white" alt="React 19" /></a>
  <a href="#stack"><img src="https://img.shields.io/badge/TypeScript-5-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5" /></a>
  <a href="#stack"><img src="https://img.shields.io/badge/Vite-6-646cff?style=flat-square&logo=vite&logoColor=white" alt="Vite 6" /></a>
  <a href="#test"><img src="https://img.shields.io/badge/Vitest-2-6da544?style=flat-square&logo=vitest&logoColor=white" alt="Vitest 2" /></a>
  <a href="#copyright"><img src="https://img.shields.io/badge/licenza-tutti%20i%20diritti%20riservati-8f7dff?style=flat-square" alt="Licenza" /></a>
</p>

<h1 align="center">GuitarWork</h1>

<p align="center">
  Palestra web per chitarra acustica ed elettrica: accordi, scale, ritmo, orecchio e progressi.<br />
  Corde suonabili con un tap, col trascinamento o con la tastiera del computer — nessuna chitarra richiesta per iniziare.
</p>

<p align="center">
  <img src="docs/screenshots/chords.png" alt="Vista Accordi di GuitarWork con chitarra animata e diagrammi" width="880" />
</p>

---

## Indice

- [Funzioni](#funzioni)
- [Screenshot](#screenshot)
- [Stack](#stack)
- [Avvio rapido](#avvio-rapido)
- [Script](#script)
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
- **Three modi per suonare le corde**: tap sulla corda, trascinamento sulla chitarra o barra delle corde sotto lo strumento, tastiera del computer.
- **Suono sintetizzato** con la Web Audio API: nessun campione da scaricare, nessun file audio nel repository.
- **Salvataggio locale** di impostazioni e progressi, senza account né servizi esterni.
- **Layout responsive** pensato prima per il telefono: aree di tocco da 44 px e nessun overflow orizzontale.

## Screenshot

<p align="center">
  <img src="docs/screenshots/desktop.png" alt="Vista Pratica su desktop" width="49%" />
  <img src="docs/screenshots/mobile.png" alt="Vista della chitarra su telefono" width="24%" />
</p>

## Stack

- **React 19** con TypeScript in modalità `strict`, nessuna libreria di stato esterna.
- **Vite 6** per il dev server e la build.
- **Vitest 2** per i test di dominio, audio e geometria degli accordi.
- **CSS unico** (`src/styles.css`) con variabili, tema scuro "neon studio" e chitarra animata in SVG.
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

## Struttura del progetto

```
GuitarWork/
├── public/                  # immagini statiche
├── src/
│   ├── audio/               # sintesi, metronomo, base, microfono e rilevamento intonazione
│   ├── domain/              # accordi, scale, armonia, curriculum, punteggi, storage
│   ├── state/               # stato applicativo e persistenza locale
│   ├── ui/                  # viste (Pratica, Accordi, PlayAlong, Tuner…) e componenti
│   ├── App.tsx              # layout e navigazione
│   ├── styles.css           # tema completo
│   └── main.tsx
├── docs/                    # banner e screenshot per questo README
└── index.html
```

## Comandi di gioco

Sulla chitarra disegnata:

- **Tap** su una corda: suona la corda più vicina al dito.
- **Trascinamento** verticale: cambia corda mentre il dito scorre; su touch il passo è di circa 26 px per corda, così non serve mirare al pixel.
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

© 2026 **Alex Mirici — Web Developer**. Tutti i diritti riservati.

Il codice è pubblicato a scopo di consultazione e portafoglio; marchio, grafica e contenuti restano di proprietà dell'autore. Per usi diversi vedi [LICENSE](LICENSE) o scrivi all'autore tramite il repository.
