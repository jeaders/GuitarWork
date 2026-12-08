/**
 * Ingresso microfono. Le costrizioni disattivano le elaborazioni del browser
 * (AGC, riduzione rumore, cancellazione eco): alterano l'altezza e rendono
 * l'accordatore inutilizzabile.
 */

export interface MicInput {
  readonly stream: MediaStream;
  readonly analyser: AnalyserNode;
  readonly sampleRate: number;
  close(): void;
}

export const ANALYSER_FFT_SIZE = 4096;

export async function openMicInput(
  context: AudioContext,
  fftSize: number = ANALYSER_FFT_SIZE,
): Promise<MicInput> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Questo browser non espone l’accesso al microfono (getUserMedia).');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
    },
  });

  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = fftSize;
  analyser.smoothingTimeConstant = 0;

  // Il ramo a guadagno zero verso la destinazione mantiene attivo il grafo
  // audio senza produrre feedback dagli altoparlanti.
  const mute = context.createGain();
  mute.gain.value = 0;
  source.connect(analyser);
  analyser.connect(mute).connect(context.destination);

  return {
    stream,
    analyser,
    sampleRate: context.sampleRate,
    close() {
      source.disconnect();
      analyser.disconnect();
      mute.disconnect();
      for (const track of stream.getTracks()) track.stop();
    },
  };
}
