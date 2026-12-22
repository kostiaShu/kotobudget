// Розрахунки без екрана й мережі. Усі суми в копійках (цілі числа).

export const CATS = {
  food: 'Їжа', transport: 'Транспорт', home: 'Дім', tech: 'Техніка',
  health: 'Здоров’я', clothes: 'Одяг', fun: 'Розваги', gifts: 'Подарунки', other: 'Інше',
  unknown: 'Невідоме', bill: 'Обов’язковий платіж', debt: 'Погашення боргу',
};
// Ці категорії не зменшують «можна сьогодні»: вони вже враховані в плані.
export const NOT_SPEND = new Set(['bill', 'debt']);

// ---------- дати ----------
const dayNum = d => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
export const daysBetween = (a, b) => dayNum(b) - dayNum(a);
// 31-ше число в короткому місяці стає останнім днем місяця
function paydayIn(year, month, payday) {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(payday, last));
}
export function addPaydays(start, n, payday) {
  return paydayIn(start.getFullYear(), start.getMonth() + n, payday);
}
export function periodOf(date, payday) {
  const y = date.getFullYear(), m = date.getMonth();
  let start = paydayIn(y, m, payday);
  if (dayNum(date) < dayNum(start)) start = paydayIn(y, m - 1, payday);
  return { start, end: addPaydays(start, 1, payday) };
}
export const keyOf = d =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ---------- бюджет ----------
const sum = (list, f = t => t.amount) => list.reduce((s, t) => s + f(t), 0);
export const billsTotal = s => sum(s.bills);

export function budget(state, now) {
  const s = state.settings;
  const { start, end } = periodOf(now, s.payday);
  const total = daysBetween(start, end);
  const daysLeft = daysBetween(now, end); // разом із сьогодні
  // Перший неповний місяць рахуємо від суми, яку людина назвала при запуску
  const partial = state.first && state.first.period === keyOf(start) ? state.first : null;
  const from = partial ? partial.ts : +start;
  const planDays = partial ? daysBetween(new Date(partial.ts), end) : total;
  const pot = partial ? partial.pot : s.income - billsTotal(s) - (state.debt > 0 ? s.debtMonthly : 0);

  const inPeriod = state.tx.filter(t => t.ts >= +start && t.ts < +end);
  const counted = inPeriod.filter(t => t.ts >= from && !NOT_SPEND.has(t.cat));
  const today0 = +new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const spentToday = sum(counted.filter(t => t.ts >= today0));
  const spentBefore = sum(counted.filter(t => t.ts < today0));

  const daily = Math.floor((pot - spentBefore) / daysLeft);
  const canToday = daily - spentToday;
  const left = pot - spentBefore - spentToday;

  const foodLimit = Math.round(s.foodLimit * planDays / total);
  const foodSpent = sum(counted.filter(t => t.cat === 'food'));
  const passed = planDays - daysLeft + 1;
  const foodPace = foodLimit * Math.min(1, (passed + 3) / planDays);
  const foodFast = foodSpent > foodPace;

  const base = pot / planDays;
  let mood = 'ok';
  if (left <= 0) mood = 'broke';
  else if (canToday < 0) mood = 'over';
  else if (foodFast) mood = 'food';
  else if (!counted.length) mood = 'empty';
  else if (canToday < daily * 0.3) mood = 'low';
  else if (daily > base * 1.15) mood = 'rich';

  return { start, end, total, daysLeft, partial: !!partial, pot, daily, canToday, left,
    spentToday, spent: spentBefore + spentToday, foodLimit, foodSpent, foodFast, mood, inPeriod, counted };
}

// Зарплата, з якої борг стане нулем. null: боргу немає; undefined: погашення не задане.
export function debtFreeDate(state, now) {
  if (state.debt <= 0) return null;
  const { debtMonthly, payday } = state.settings;
  if (debtMonthly <= 0) return undefined;
  const { start } = periodOf(now, payday);
  const partial = state.first && state.first.period === keyOf(start);
  const n = Math.ceil(state.debt / debtMonthly);
  return addPaydays(start, n - 1 + (partial ? 1 : 0), payday);
}

export function byCategory(list) {
  const m = {};
  for (const t of list) if (!NOT_SPEND.has(t.cat)) m[t.cat] = (m[t.cat] || 0) + t.amount;
  return Object.entries(m).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]);
}

// ---------- звірка картки ----------
// Різниця між очікуваним і справжнім залишком. Плюс: щось не записано.
export function cardGap(state, card, balanceNow) {
  const last = state.checks[card];
  if (!last) return null;
  return last.balance - sum(state.tx.filter(t => t.src === card && t.ts > last.ts)) - balanceNow;
}

// ---------- текст ----------
export function money(kop) {
  const n = Math.round(Math.abs(kop) / 100);
  return (kop < 0 && n ? '−' : '') + String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0₴';
}
export function parseMoney(text) {
  const s = String(text).replace(/[\s\u00a0₴]/g, '').replace(',', '.').replace('−', '-');
  return /^-?\d{1,9}(\.\d{0,2})?$/.test(s) ? Math.round(parseFloat(s) * 100) : null;
}
export function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}

export function insights(state, now) {
  const b = budget(state, now), out = [];
  if (!b.counted.length) return out;
  const cats = byCategory(b.counted), all = sum(cats, c => c[1]);
  if (all > 0) out.push(`Найбільше пішло на «${CATS[cats[0][0]]}»: ${money(cats[0][1])}, це ${Math.round(cats[0][1] / all * 100)}% витрат.`);
  const left = b.foodLimit - b.foodSpent;
  if (left < 0) out.push(`Ліміт на їжу перевищено на ${money(-left)}.`);
  else if (b.foodFast) out.push(`Щоб вкластися в ліміт, на їжу лишається ${money(Math.floor(left / b.daysLeft))} на день.`);
  const food = b.counted.filter(t => t.cat === 'food');
  if (food.length >= 3) out.push(`На їжу ${food.length} ${plural(food.length, 'покупка', 'покупки', 'покупок')}, у середньому ${money(b.foodSpent / food.length)}.`);
  return out.slice(0, 3);
}

export function chatText(state, now) {
  const b = budget(state, now), s = state.settings;
  const d = x => x.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });
  const big = b.counted.filter(t => t.amount > 0).sort((a, c) => c.amount - a.amount).slice(0, 10);
  const name = t => CATS[t.cat] + (t.note ? `, ${t.note}` : '');
  return [
    'Ось мої витрати. Поясни просто, куди йдуть гроші, і дай 3 конкретні поради, як витрачати менше.',
    '',
    `Період: ${d(b.start)} – ${d(new Date(+b.end - 1))}. До зарплати днів: ${b.daysLeft}.`,
    `Дохід на місяць: ${money(s.income)}. Обов’язкові платежі: ${money(billsTotal(s))}.`,
    `Борг: ${money(state.debt)}, гашу по ${money(s.debtMonthly)} на місяць.`,
    `Лишилось вільних до зарплати: ${money(b.left)}. Можна сьогодні: ${money(b.canToday)}.`,
    `Їжа: ${money(b.foodSpent)} з ${money(b.foodLimit)}.`,
    '', 'За категоріями:',
    ...byCategory(b.counted).map(([c, v]) => `- ${CATS[c]}: ${money(v)}`),
    '', 'Найбільші витрати:',
    ...big.map(t => `- ${d(new Date(t.ts))}: ${name(t)}, ${money(t.amount)}`),
  ].join('\n');
}

// ---------- стан і резервна копія ----------
export function newState() {
  return {
    v: 1, ready: false, first: null, debt: 0, debtPeriod: null, checks: {},
    settings: { income: 4000000, payday: 1, bills: [], debtMonthly: 400000, foodLimit: 1400000 },
    tx: [], lastCard: 'mono',
  };
}
// Файл копії може бути зіпсований: беремо лише поля правильного типу.
export function readBackup(text) {
  const o = JSON.parse(text), int = Number.isSafeInteger, bad = () => { throw new Error('Це не копія додатка'); };
  if (!o || o.v !== 1 || !o.settings || !Array.isArray(o.tx) || !Array.isArray(o.settings.bills)) bad();
  const st = newState(), s = o.settings;
  for (const k of ['income', 'debtMonthly', 'foodLimit']) int(s[k]) && s[k] >= 0 ? st.settings[k] = s[k] : bad();
  int(s.payday) && s.payday >= 1 && s.payday <= 31 ? st.settings.payday = s.payday : bad();
  st.settings.bills = s.bills.map(b => int(b.amount) ? { name: String(b.name), amount: b.amount } : bad());
  st.tx = o.tx.map(t => int(t.ts) && int(t.amount) && Object.hasOwn(CATS, t.cat) && ['mono', 'privat', 'cash'].includes(t.src)
    ? { id: String(t.id), src: t.src, ts: t.ts, amount: t.amount, cat: t.cat, note: String(t.note || '') } : bad());
  st.debt = int(o.debt) ? Math.max(0, o.debt) : 0;
  st.debtPeriod = typeof o.debtPeriod === 'string' ? o.debtPeriod : null;
  if (o.first && int(o.first.pot) && int(o.first.ts)) st.first = { period: String(o.first.period), pot: o.first.pot, ts: o.first.ts };
  for (const k of ['mono', 'privat']) {
    const x = o.checks?.[k];
    if (x && int(x.balance) && int(x.ts)) st.checks[k] = { balance: x.balance, ts: x.ts };
  }
  st.ready = true;
  return st;
}
