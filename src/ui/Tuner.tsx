import { useMemo, useRef, useState } from 'react';
import { useMicListener } from '../audio/useMicListener';
import { guitarStringNumber, type Tuning } from '../domain/fretboard';
import { centsOff, midiToFrequency, midiToLabel } from '../domain/pitch';

export interface TunerProps {
  readonly tuning: Tuning;
  readonly onPlayReference: (midi: number) => void;
}

const IN_TUNE_CENTS = 5;

interface Reading {
  readonly frequency: number;
  readonly confidence: number;
}

export function Tuner({ tuning, onPlayReference }: TunerProps) {
  const [reading, setReading] = useState<Reading | null>(null);
  const [manualString, setManualString] = useState<number | null>(null);
  const smoothedRef = useRef<number | null>(null);

  const mic = useMicListener({
    frameIntervalMs: 90,
    onFrame: (frame) => {
      if (!frame) {
        smoothedRef.current = null;
        setReading(null);
        return;
      }
      // Media mobile: riduce il tremolio dell'ago senza nascondere la deriva reale.
      const previous = smoothedRef.current;
      const frequency =
        previous !== null && Math.abs(frame.frequency - previous) / previous < 0.05
          ? previous * 0.7 + frame.frequency * 0.3
          : frame.frequency;
      smoothedRef.current = frequency;
      setReading({ frequency, confidence: frame.confidence });
    },
  });

  const target = useMemo(() => {
    if (!reading) return null;
    if (manualString !== null) {
      const midi = tuning.strings[manualString];
      return {
        index: manualString,
        midi,
        cents: centsOff(reading.frequency, midi),
        label: midiToLabel(midi),
      };
    }
    const candidates = tuning.strings
      .map((midi, index) => ({
        index,
        midi,
        cents: centsOff(reading.frequency, midi),
        label: midiToLabel(midi),
      }))
      .filter((candidate) => Math.abs(candidate.cents) <= 600)
      .sort((a, b) => Math.abs(a.cents) - Math.abs(b.cents));
    return candidates[0] ?? null;
  }, [reading, manualString, tuning]);

  const cents = target ? Math.max(-50, Math.min(50, Math.round(target.cents))) : 0;
  const inTune = target !== null && Math.abs(target.cents) <= IN_TUNE_CENTS;
  const needlePosition = ((cents + 50) / 100) * 100;

  return (
    <section className="page">
      <header className="page__header">
        <div>
          <p className="eyebrow">Accordatura</p>
          <h2>Accordatore</h2>
          <p className="page__lede">
            Rilevamento YIN sul segnale del microfono, con correzione dell’ottava. Scegli la corda a
            mano oppure lascia che l’app riconosca la più vicina.
          </p>
        </div>
      </header>

      {mic.error ? <p className="alert">{mic.error}</p> : null}

      <div className="tuner">
        <div className="panel tuner__display">
          <div className="tuner__note">
            <span className={inTune ? 'tuner__name is-tuned' : 'tuner__name'}>
              {manualString !== null && !target
                ? midiToLabel(tuning.strings[manualString])
                : target
                  ? target.label
                  : '—'}
            </span>
            <span className="tuner__hint">
              {mic.status !== 'ready'
                ? 'Microfono spento'
                : !reading
                  ? 'Suona una corda'
                  : inTune
                    ? 'Accordata'
                    : target
                      ? target.cents > 0
                        ? 'Troppo crescente: allenta'
                        : 'Troppo calante: tendi'
                      : 'Fuori dall’accordatura'}
            </span>
          </div>

          <div className="gauge" role="img" aria-label={`Scarto di ${cents} centesimi`}>
            <div className="gauge__track">
              <div className="gauge__center" />
              <div className="gauge__zone" />
              <div
                className={inTune ? 'gauge__needle is-tuned' : 'gauge__needle'}
                style={{ left: `${needlePosition}%` }}
              />
            </div>
            <div className="gauge__scale">
              <span>−50</span>
              <span>0</span>
              <span>+50</span>
            </div>
          </div>

          <div className="tuner__numbers">
            <span>{reading ? `${reading.frequency.toFixed(1)} Hz` : '— Hz'}</span>
            <span>
              {target
                ? `${target.cents > 0 ? '+' : ''}${Math.round(target.cents)} cent`
                : '— cent'}
            </span>
          </div>

          {mic.status !== 'ready' ? (
            <button type="button" className="button button--primary" onClick={mic.enable}>
              Attiva microfono
            </button>
          ) : (
            <p className="fineprint">
              {reading
                ? `Confidenza del rilevamento: ${Math.round(reading.confidence * 100)}%`
                : 'Pizzica la corda con il plettro e lascia risuonare: il rilevatore ha bisogno di segnale stabile.'}
            </p>
          )}
        </div>

        <div className="panel tuner__strings">
          <p className="eyebrow">Corde · {tuning.label}</p>
          <ul>
            {tuning.strings.map((midi, index) => {
              const isTarget = target?.index === index;
              const stringCents = reading ? Math.round(centsOff(reading.frequency, midi)) : null;
              const tuned = stringCents !== null && Math.abs(stringCents) <= IN_TUNE_CENTS;
              return (
                <li
                  key={`${midi}-${index}`}
                  className={isTarget ? 'string-row is-target' : 'string-row'}
                >
                  <button
                    type="button"
                    className={manualString === index ? 'string-row__select is-active' : 'string-row__select'}
                    onClick={() => setManualString(manualString === index ? null : index)}
                    aria-pressed={manualString === index}
                    aria-label={`Accorda la ${guitarStringNumber(index)}ª corda, ${midiToLabel(midi)}`}
                  >
                    <span className="string-row__number">{guitarStringNumber(index)}ª</span>
                    <span className="string-row__note">{midiToLabel(midi)}</span>
                    <span className="string-row__freq">{midiToFrequency(midi).toFixed(1)} Hz</span>
                    {tuned ? <span className="status status--ok">ok</span> : null}
                  </button>
                  <button
                    type="button"
                    className="button button--tiny"
                    onClick={() => onPlayReference(midi)}
                    aria-label={`Suona il riferimento ${midiToLabel(midi)}`}
                  >
                    ♪
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="fineprint">
            {manualString !== null
              ? 'Corda bloccata: lo scarto è calcolato solo su quella nota.'
              : 'Modalità automatica: viene scelta la corda con lo scarto minore entro 6 semitoni.'}
          </p>
        </div>
      </div>
    </section>
  );
}
