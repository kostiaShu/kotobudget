// Розрахунки без екрана й мережі. Усі суми в копійках (цілі числа).

export const CATS = {
  food: 'Їжа', transport: 'Транспорт', home: 'Дім', tech: 'Техніка',
  health: 'Здоров’я', clothes: 'Одяг', fun: 'Розваги', gifts: 'Подарунки', other: 'Інше',
  unknown: 'Невідоме', bill: 'Обов’язковий платіж', debt: 'Погашення боргу', income: 'Прийшли гроші',
};
// Ці категорії не зменшують «можна сьогодні»: вони вже враховані в плані.
export const NOT_SPEND = new Set(['bill', 'debt', 'income']);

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

// Дата запису з календаря. Минулий день ставимо на його кінець, щоб він рахувався після запуску й звірки того дня
export function stampFor(key, now) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(key);
  if (!m) return null;
  if (key === keyOf(now)) return +now;
  const d = new Date(+m[1], m[2] - 1, +m[3], 23, 59);
  return keyOf(d) === key && d < now ? +d : null;
}

// Анкета: вільні гроші до зарплати = що є зараз мінус ще не оплачене
export function startPlan(money, unpaid, credit, payday, now) {
  const free = money - unpaid, pot = free > 0 ? free : credit;
  return { free, pot, perDay: Math.floor(pot / daysBetween(now, periodOf(now, payday).end)) };
}

// ---------- бюджет ----------
const sum = (list, f = t => t.amount) => list.reduce((s, t) => s + f(t), 0);
export const billsTotal = s => sum(s.bills);

// Борг: названа сума мінус погашення, записані після неї
// extra: підробіток, що одразу пішов у борг. Борг меншає, а план погашення й вільні гроші не змінюються
const paid = (state, from, extra = true) => sum(state.tx.filter(t => t.cat === 'debt' && (extra || !t.extra) && t.ts > (state.debtTs || 0) && t.ts >= from));
export const debtNow = state => Math.max(0, state.debt - paid(state, 0));
// Борг на день зарплати: погашення цього місяця ще не відняті
export const debtAtStart = (state, start, extra = true) => Math.max(0, state.debt - paid(state, 0) + paid(state, +start, extra));

// Скільки повних днів минуло без жодного запису
export function quietDays(state, now) {
  const last = state.tx.reduce((m, t) => Math.max(m, t.ts), Math.max(state.quietOk || 0, state.first?.ts || 0));
  return last ? Math.max(0, daysBetween(new Date(last), now) - 1) : 0;
}

// Місяць від зарплати до зарплати, back місяців тому
export function monthOf(state, now, back = 0) {
  const { payday } = state.settings, cur = periodOf(now, payday).start;
  const start = addPaydays(cur, -back, payday), end = addPaydays(cur, 1 - back, payday);
  return { start, end, list: state.tx.filter(t => t.ts >= +start && t.ts < +end), older: state.tx.some(t => t.ts < +start) };
}

export function budget(state, now) {
  const s = state.settings;
  const { start, end } = periodOf(now, s.payday);
  const total = daysBetween(start, end);
  const daysLeft = daysBetween(now, end); // разом із сьогодні
  // Перший неповний місяць рахуємо від суми, яку людина назвала при запуску
  const partial = state.first && state.first.period === keyOf(start) ? state.first : null;
  const from = partial ? partial.ts : +start;
  const planDays = partial ? daysBetween(new Date(partial.ts), end) : total;
  // На борг відкладено debtMonthly; якщо погашено більше, різниця береться з вільних грошей
  const forDebt = Math.max(debtAtStart(state, start, false) > 0 ? s.debtMonthly : 0, paid(state, +start, false));
  const plan = partial ? partial.pot : s.income - billsTotal(s) - forDebt;
  // Підробіток ділиться на всі дні, що лишились, а не на один сьогоднішній
  const got = -sum(state.tx.filter(t => t.cat === 'income' && t.ts >= from && t.ts < +end)), pot = plan + got;

  const inPeriod = state.tx.filter(t => t.ts >= +start && t.ts < +end);
  const counted = inPeriod.filter(t => t.ts >= from && !NOT_SPEND.has(t.cat));
  const today0 = +new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const spentToday = sum(counted.filter(t => t.ts >= today0));
  const spentBefore = sum(counted.filter(t => t.ts < today0));

  const daily = Math.floor((pot - spentBefore) / daysLeft);
  const canToday = daily - spentToday;
  const left = pot - spentBefore - spentToday;

  const foodPlan = Math.round(s.foodLimit * planDays / total), foodLimit = Math.min(foodPlan, Math.max(0, pot));
  const foodSpent = sum(counted.filter(t => t.cat === 'food'));
  // У мисці не може бути більше, ніж вільних грошей узагалі
  const foodLeft = Math.min(foodLimit - foodSpent, Math.max(0, left)), foodCut = foodLeft < foodPlan - foodSpent;
  const passed = planDays - daysLeft + 1;
  const foodPace = foodLimit * Math.min(1, (passed + 3) / planDays);
  const foodFast = s.foodLimit > 0 && foodSpent > foodPace; // 0 означає «без ліміту»

  const base = plan / planDays, quiet = quietDays(state, now);
  let mood = 'ok';
  if (left <= 0) mood = 'broke';
  else if (canToday <= -100) mood = 'over'; // копійки перебором не лякають
  else if (foodFast) mood = 'food';
  else if (quiet >= 2) mood = 'quiet';
  else if (!counted.length) mood = 'empty';
  else if (canToday < daily * 0.3) mood = 'low';
  else if (daily - got / daysLeft > base * 1.15 && !quiet) mood = 'rich';

  return { start, end, total, daysLeft, partial: !!partial, pot, got, daily, canToday, left,
    spentToday, spent: spentBefore + spentToday, foodLimit, foodSpent, foodLeft, foodCut, foodFast, quiet, mood, inPeriod, counted };
}

// Як ділиться повний місяць: платежі, борг, їжа й решта. free < 0: план не сходиться
export function monthPlan(state) {
  const s = state.settings, bills = billsTotal(s), debt = debtNow(state) > 0 ? s.debtMonthly : 0;
  const free = s.income - bills - debt, food = Math.min(s.foodLimit, Math.max(0, free));
  return { bills, debt, free, food, rest: Math.max(0, free - food) };
}

// Попередній місяць до того самого дня, щоб порівнювати рівне з рівним. null: порівнювати нема з чим
export function sameDaysBefore(state, now, back) {
  const cur = monthOf(state, now, back), was = monthOf(state, now, back + 1);
  if (state.first && state.first.ts > +was.start + 3 * 864e5) return null; // той місяць вели не з початку
  const days = daysBetween(cur.start, now) + 1;
  const list = back ? was.list : was.list.filter(t => daysBetween(was.start, new Date(t.ts)) < days);
  return was.list.length ? list : null;
}

// Зарплата, з якої борг стане нулем. null: боргу немає; undefined: погашення не задане.
export function debtFreeDate(state, now) {
  const debt = debtNow(state);
  if (debt <= 0) return null;
  const { debtMonthly, payday } = state.settings;
  if (debtMonthly <= 0) return undefined;
  const { start } = periodOf(now, payday);
  const partial = state.first && state.first.period === keyOf(start);
  // Цього місяця гасимо debtMonthly (або вже погасили більше), решта припадає на наступні зарплати
  const rest = partial ? debt : Math.max(0, Math.min(debt, debtAtStart(state, start, false) - debtMonthly));
  return addPaydays(start, Math.ceil(rest / debtMonthly), payday);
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
  return last.balance - sum(state.tx.filter(t => t.src === card && t.ts > last.ts), t => t.extra ? -t.amount : t.amount) - balanceNow;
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
  const left = b.foodLeft;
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
    `Борг: ${money(debtNow(state))}, гашу по ${money(s.debtMonthly)} на місяць.`,
    ...(b.got ? [`Додатково прийшло: ${money(b.got)}.`] : []),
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
    v: 1, ready: false, first: null, debt: 0, debtTs: 0, quietOk: 0, debtPeriod: null, checks: {}, snooze: {}, backupTs: 0,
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
  st.settings.bills = s.bills.map(b => int(b.amount) && b.amount >= 0 ? { name: String(b.name), amount: b.amount } : bad());
  st.tx = o.tx.map(t => int(t.ts) && int(t.amount) && Object.hasOwn(CATS, t.cat) && ['mono', 'privat', 'cash'].includes(t.src)
    ? { id: String(t.id), src: t.src, ts: t.ts, amount: t.amount, cat: t.cat, note: String(t.note || ''), ...(t.extra === true && { extra: true }) } : bad());
  st.debt = int(o.debt) ? Math.max(0, o.debt) : 0;
  st.debtTs = int(o.debtTs) ? o.debtTs : Date.now(); // стара копія: сума боргу вже остаточна
  st.quietOk = int(o.quietOk) ? o.quietOk : 0;
  st.debtPeriod = typeof o.debtPeriod === 'string' ? o.debtPeriod : null;
  if (o.first && int(o.first.pot) && int(o.first.ts)) st.first = { period: String(o.first.period), pot: o.first.pot, ts: o.first.ts };
  for (const k of ['mono', 'privat']) {
    const x = o.checks?.[k];
    if (x && int(x.balance) && int(x.ts)) st.checks[k] = { balance: x.balance, ts: x.ts };
  }
  if (['mono', 'privat', 'cash'].includes(o.lastCard)) st.lastCard = o.lastCard;
  st.mute = o.mute === true;
  st.backupTs = Date.now();
  st.ready = true;
  return st;
}
