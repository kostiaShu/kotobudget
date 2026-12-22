// Два справжні «мяу», різна висота для різних кнопок. Файли лежать поруч, мережа не потрібна.
let ctx, last, on = true;
const bufs = [], raw = ['meow.wav', 'meow2.wav'].map(f => fetch(f).then(r => r.arrayBuffer()).catch(() => null));
export const setSound = v => { on = v; };
// Айфон дозволяє звук лише з дотику, тому контекст створюємо в самому натисканні
export async function meow(rate = 1, { gain = .7, len = 1, n = 0 } = {}) {
  if (!on) return;
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state !== 'running') ctx.resume();
  if (!bufs[n]) { const a = await raw[n]; if (!a) return; bufs[n] ||= await ctx.decodeAudioData(a.slice(0)); }
  const buf = bufs[n];
  const t = ctx.currentTime, end = t + buf.duration / rate * len;
  if (last) { last.g.gain.cancelScheduledValues(t); last.g.gain.setTargetAtTime(0, t, .012); last.s.stop(t + .08); }
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf; s.playbackRate.value = rate; g.gain.setValueAtTime(gain, t);
  if (len < 1) g.gain.setTargetAtTime(0, end - .05, .02);
  s.connect(g).connect(ctx.destination); s.start(t); s.stop(end + .06); last = { s, g };
}
const DO = { add: .86, put: 1, card: 1.35, tab: 1.3, del: .7, wipe: .62, edit: 1.15 };
const NOTES = [.98, 1.1, 1.18, 1.26, 1.34, 1.44, 1.54, 1.65, 1.78, 1.92];
export function meowFor(name, v) {
  if (name === 'key') return meow(/\d/.test(v) ? NOTES[v] : v === ',' ? 2.05 : .8, { gain: .5, len: .62 });
  if (name === 'put') { const i = Math.max(0, ['food', 'transport', 'home', 'tech', 'health', 'clothes', 'fun', 'gifts', 'other'].indexOf(v)); return meow([1, 1.1, .9, 1.25, 1.4, 1.15, 1.5, .82, .74][i], { n: i % 2 }); }
  meow(DO[name] || 1.2, { gain: name === 'add' ? .8 : .45 });
}
