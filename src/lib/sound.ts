let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC() as AudioContext;
  const current: AudioContext = ctx;
  if (current.state === 'suspended') current.resume().catch(() => {});
  return current;
}

export function playTone(kind: 'buzz' | 'correct' | 'wrong' | 'reveal' | 'start' | 'final') {
  const ac = audio();
  if (!ac) return;
  const notes: Record<string, number[]> = {
    buzz: [660, 880],
    correct: [523, 659, 784, 1046],
    wrong: [300, 220],
    reveal: [440, 554, 659],
    start: [392, 523, 659, 784],
    final: [440, 523, 659, 880, 1046],
  };
  const seq = notes[kind] || [440];
  seq.forEach((freq, i) => {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = kind === 'wrong' ? 'sawtooth' : 'triangle';
    osc.frequency.value = freq;
    const t = ac.currentTime + i * 0.09;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(kind === 'buzz' ? 0.14 : 0.09, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  });
  if (kind === 'buzz' && 'vibrate' in navigator) navigator.vibrate(120);
}
