import { LATENCY_LIMIT_MS } from '../domain/scoring';

export interface LatencyControlProps {
  readonly value: number;
  readonly onChange: (value: number) => void;
}

/**
 * Compensazione della latenza di ascolto.
 * Positivo = il segnale arriva in ritardo e va anticipato nel confronto.
 */
export function LatencyControl({ value, onChange }: LatencyControlProps) {
  return (
    <details className="latency">
      <summary>
        Calibrazione latenza{' '}
        <span className="latency__value">
          {value > 0 ? `+${value}` : value} ms
        </span>
      </summary>
      <label className="field field--range">
        <span>Anticipo del confronto</span>
        <input
          type="range"
          min={-LATENCY_LIMIT_MS}
          max={LATENCY_LIMIT_MS}
          step={10}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-label="Compensazione latenza in millisecondi"
        />
      </label>
      <p className="fineprint">
        Se il risultato dice sempre che sei in ritardo (cuffie Bluetooth, uscita HDMI, scheda audio
        esterna), aumenta questo valore di 20 ms alla volta finché lo scarto medio non si avvicina a
        zero. Vale solo per il punteggio sul tempo: l’audio non viene ritardato.
      </p>
      <div className="button-row">
        <button type="button" className="button button--tiny" onClick={() => onChange(0)}>
          Azzera
        </button>
      </div>
    </details>
  );
}
