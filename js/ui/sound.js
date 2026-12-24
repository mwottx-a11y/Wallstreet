// A few synthesised sounds: an exchange bell, a till, a thud. No samples, no dependencies.
let ctx = null; export const snd = { on: true };
const ac = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());
function tone(f, t, d, g = .08, type = 'sine') { const a = ac(), o = a.createOscillator(), v = a.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(0, a.currentTime + t); v.gain.linearRampToValueAtTime(g, a.currentTime + t + .006); v.gain.exponentialRampToValueAtTime(.0001, a.currentTime + t + d); o.connect(v).connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + d + .05); }
export function play(n) {
  if (!snd.on) return; try { if (ac().state === 'suspended') ac().resume();
    if (n === 'bell') for (let i = 0; i < 5; i++) { tone(1318, i * .16, .7, .05); tone(2637, i * .16, .4, .025); tone(3520, i * .16, .25, .012); }
    if (n === 'till') { tone(1568, 0, .12, .05, 'triangle'); tone(2093, .07, .35, .06, 'triangle'); }
    if (n === 'tick') tone(900, 0, .035, .02, 'square');
    if (n === 'letter') { tone(660, 0, .14, .05); tone(880, .11, .25, .05); }
    if (n === 'thud') { tone(110, 0, .3, .12); tone(82, .05, .4, .1); }
    if (n === 'fanfare') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .12, .5, .05, 'triangle'));
  } catch { /* audio is optional */ }
}
