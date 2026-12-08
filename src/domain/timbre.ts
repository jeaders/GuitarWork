/** Timbro del sintetizzatore: due preset pensati per acustica ed elettrica. */
export type Timbre = 'acustica' | 'elettrica';

export const TIMBRE_LABEL: Record<Timbre, string> = {
  acustica: 'Acustica',
  elettrica: 'Elettrica',
};

export function isTimbre(value: unknown): value is Timbre {
  return value === 'acustica' || value === 'elettrica';
}
