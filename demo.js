// ?demo=ok|rich|low|over|food|broke|empty : вигадані дані для перегляду. Нічого не зберігає.
import { newState, keyOf } from './calc.js';

export function demoState(mood) {
  const s = newState(), now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 9);
  s.ready = true; s.quietOk = +now; s.debt = 2000000; s.debtPeriod = keyOf(start);
  s.settings.payday = start.getDate();
  s.settings.bills = [{ name: 'Оренда', amount: 600000 }];
  s.checks = { mono: { balance: 0, ts: +now }, privat: { balance: 0, ts: +now } };
  // [днів тому, грн, категорія, назва, картка]; вільних грошей 30 000, тобто близько 1000 на день
  const base = [[8, 900, 'food', 'Сільпо', 'mono'], [7, 1400, 'tech', 'Ремонт ноутбука', 'mono'], [6, 700, 'food', 'АТБ', 'mono'],
    [5, 160, 'transport', '', 'cash'], [4, 850, 'food', 'Сільпо', 'mono'], [3, 1300, 'clothes', '', 'privat'],
    [2, 780, 'food', 'Сільпо', 'mono'], [1, 1900, 'gifts', '', 'privat']];
  const extra = {
    ok: [[0, 240, 'food', 'АТБ', 'mono']], low: [[0, 860, 'fun', '', 'privat']], over: [[0, 2400, 'tech', '', 'privat']],
    food: [[2, 3600, 'food', 'Сільпо', 'mono']], broke: [[1, 24000, 'tech', '', 'privat']], rich: [], empty: [],
  }[mood] || [[0, 240, 'food', 'АТБ', 'mono']];
  const list = mood === 'empty' ? [] : mood === 'rich' ? base.slice(0, 3) : base;
  s.tx = [...extra, ...list].map(([d, uah, cat, note, src], i) => ({
    id: 'd' + i, src, cat, note, amount: uah * 100,
    ts: d ? +new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, 12) : +now,
  })).sort((a, b) => b.ts - a.ts);
  return s;
}
