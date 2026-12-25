import * as C from './calc.js';
import { demoState } from './demo.js';
import { makeHead } from './head3d.js';
import { meowFor, setSound } from './sound.js';

const KEY = 'budget';
const $ = s => document.querySelector(s);
const PICKS = ['food', 'transport', 'home', 'tech', 'health', 'clothes', 'fun', 'gifts', 'other'];
const face = k => `<img src="cats/${k === 'income' ? 'cash' : C.NOT_SPEND.has(k) ? 'c-pay' : 'c-' + (PICKS.includes(k) ? k : 'other')}.webp" alt="">`;
const view = $('#view'), tabs = $('#tabs'), sheet = $('#sheet'), toastEl = $('#toast');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const cat = (n, alt = '') => `<img src="cats/${n}.webp" alt="${alt}">`;
const m = v => `<span class="num">${C.money(v)}</span>`;
const plain = kop => kop ? String(kop / 100).replace('.', ',') : '';

const demo = new URLSearchParams(location.search).get('demo');
let state = demo === null ? load() : demoState(demo);
let tab = 'home', back = 0, skipInstall = false, shown = '';

function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return C.newState();
  // Старі записи без debtTs: борг там уже остаточний, старі погашення вдруге не віднімаємо
  try { return { ...C.newState(), debtTs: Date.now(), ...JSON.parse(raw) }; }
  catch { localStorage.setItem(KEY + '-broken', raw); return C.newState(); }
}
function save() {
  if (demo !== null) return;
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { toast('broke', 'Не вдалося зберегти: у телефона бракує місця'); }
}
const commit = () => { state.tx.sort((a, b) => b.ts - a.ts); save(); render(); };

// ---------- екрани ----------
const MOODS = {
  rich: 'Живеш економніше за план. Так тримати.',
  ok: 'Усе йде за планом.',
  low: 'На сьогодні лишилось небагато.',
  over: 'Забагато на сьогодні. Завтра буде менше.',
  food: 'Їжа йде швидше, ніж місяць.',
  broke: 'Вільні гроші цього місяця скінчились.',
  quiet: 'Давно без записів. Цифра може бути завелика.',
  empty: 'Щось купиш, тисни на кота з плюсом.',
};
const day = d => d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });

function render() {
  shown = C.keyOf(new Date());
  const inst = needsInstall();
  tabs.hidden = !state.ready;
  if (!state.ready) { view.innerHTML = inst ? installView() : startView(); if (!inst) { goStep(1); startSum(); } }
  else {
    tabs.innerHTML = `
      <button data-do="tab" data-v="home" ${tab === 'home' ? 'aria-current="page"' : ''}>Сьогодні</button>
      <button data-do="tab" data-v="month" ${tab === 'month' ? 'aria-current="page"' : ''}>Місяць</button>
      <button data-do="tab" data-v="settings" ${tab === 'settings' ? 'aria-current="page"' : ''}>План</button>
      <button class="plus" data-do="add" aria-label="Додати витрату"><b></b></button>`;
    view.innerHTML = { home: homeView, month: monthView, settings: settingsView }[tab]();
  }
  widths();
  view.querySelectorAll('[data-i]').forEach(e => e.style.setProperty('--i', e.dataset.i));
  view.querySelectorAll('[data-k]').forEach(e => e.style.setProperty('--k', e.dataset.k + 'px'));
  document.documentElement.dataset.mood = state.ready ? C.budget(state, new Date()).mood : 'ok';
  $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  setSound(!state.mute);
  layout(); placeHead();
}

const widths = () => view.querySelectorAll('[data-w]').forEach(e => { e.style.width = Math.max(0, Math.min(100, e.dataset.w)) + '%'; });

// Кіт і цифра живуть разом: що менше лишилось на сьогодні, то коротший кіт і нижча цифра
function layout() {
  const st = view.querySelector('.stage'); if (!st) return;
  const W = st.clientWidth, H = st.clientHeight, top = $('.days').offsetTop, part = +st.dataset.part, long = $('img.long'), say = $('.say'), big = $('.big');
  const chin = W * .775, head = 26;
  let x = 20, y, w = W - 40, h;
  if (st.dataset.kind === 'belly') {
    const room = H - 26 - head - (top + chin + 38); h = room * (1 - (1 - part) * 1.1);
    const catTop = top + 30 + room - h; long.style.top = catTop + 'px'; x = W * .125; w = W * .73; y = catTop + chin + 8;
  } else { y = top + 40; h = Math.min(170, H * .27); if (long) long.style.top = y + head + h + 24 + (1 - part * 2) * 110 + 'px'; }
  say.style.left = x + 'px'; say.style.top = y + 'px';
  big.style.transform = 'none';
  const sx0 = w / big.offsetWidth, sy = h / big.offsetHeight, sx = Math.min(sx0, sy * 1.5);
  big.style.transform = `scale(${sx}, ${Math.min(sy, sx * 1.75)})`;
  if (st.dataset.kind === 'belly') { say.style.width = w + 'px'; say.style.textAlign = 'center'; big.style.marginLeft = (w - big.offsetWidth * sx) / 2 + 'px'; say.querySelector('p').style.whiteSpace = 'nowrap'; }
}
document.fonts?.ready.then(layout); addEventListener('resize', layout);

// Одна морда на весь додаток: сидить на кнопці, а під час запису переїжджає в шторку
const canvas = Object.assign(document.createElement('canvas'), { className: 'head', width: 444, height: 444 });
let head = null;
function placeHead() { const at = (sheet.open && sheet.querySelector('.slot')) || tabs.querySelector('.plus'); if (at && canvas.parentNode !== at) { at.prepend(canvas); head?.rest(); } }
const flatHead = () => canvas.replaceWith(Object.assign(new Image(), { src: 'cats/head.webp', className: 'flathead', alt: '' }));
for (const k of [...PICKS, 'pay']) new Image().src = `cats/c-${k}.webp`;
makeHead(canvas).then(h => { head = h; if (!h) flatHead(); }, flatHead);
canvas.addEventListener('lost', () => { head = null; });
let held = false;
document.addEventListener('pointerdown', e => {
  if (!head) return;
  if (e.target.closest('.plus')) { held = true; head.down(e.clientX, e.clientY); } else head.look(e.clientX, e.clientY);
});
for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => { if (held) { held = false; head?.up(); } });

// На айфоні дані в Safari й дані іконки зберігаються окремо, тому починати треба з іконки
function needsInstall() {
  return demo === null && !skipInstall && /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
}
const installView = () => `
  <div class="hero">${cat('hello', 'Кіт махає лапою')}<h1>Спершу постав іконку</h1></div>
  <div class="card"><p>1. Відкрий це посилання в Safari, не всередині Telegram, і натисни «Поділитися».</p><p>2. Обери «На екран Додому».</p><p>3. Відкрий додаток з іконки.</p></div>
  <p class="dim small">Записане тут, у Safari, в іконку не перейде.</p>
  <button class="link" data-do="skip">Усе одно продовжити тут</button>`;

const field = (id, label, value, hint = '', pic = '') => `
  <label class="field">${pic ? cat(pic) : ''}<span>${label}${hint ? `<small>${hint}</small>` : ''}</span>
  <input id="${id}" inputmode="decimal" autocomplete="off" value="${esc(value)}" placeholder="0"></label>`;

const startView = () => `
  <section class="step" data-step="1">
  <div class="hero">${cat('hello', 'Кіт махає лапою')}<h1>Скільки можна витратити сьогодні?</h1>
  <p class="dim">Два кроки, і кіт порахує сам. Спершу звичайний місяць.</p></div>
  <div class="list">
    ${field('f-income', 'Дохід на місяць', '40000', 'Звичайний, без разових сум', 'cash')}
    ${field('f-payday', 'День зарплати', '1', 'Число від 1 до 31', 'c-gifts')}
    ${field('f-bills', 'Обов’язкові платежі', '', 'Оренда, зв’язок, підписки разом', 'c-home')}
    ${field('f-food', 'Ліміт на їжу', '14000', 'Супермаркет, кафе, доставка', 'c-food')}
  </div>
  <button class="btn wide" data-do="next">Далі</button>
  <button class="link" data-do="restore">Відновити з копії</button>
  </section>
  <section class="step" data-step="2" hidden>
  <div class="hero">${cat('check')}<h1>А що є зараз?</h1>
  <p class="dim">Глянь у банк. Точність до сотні вистачить.</p></div>
  <div class="list">
    ${field('f-debt', 'Мінус на картках', '', 'Скільки треба, щоб вийти в нуль', 'c-tech')}
    ${field('f-money', 'Свої гроші', '', 'На картках і готівкою, без кредитного ліміту. Нема, то 0', 'cash')}
    ${field('f-unpaid', 'Ще не оплачено', '', 'З обов’язкових платежів, до зарплати', 'c-pay')}
    <div id="f-own" hidden>${field('f-credit', 'Візьмеш із кредитки', '', 'Скільки до зарплати. На стільки виросте мінус', 'c-other')}</div>
  </div>
  <div class="card" id="f-sum" role="status"></div>
  <button class="btn wide" data-do="start">Почати</button>
  <button class="link" data-do="next" data-v="1">Назад</button>
  </section>`;
const goStep = n => view.querySelectorAll('.step').forEach(e => { e.hidden = e.dataset.step !== String(n); });

// Анкета рахує «вільні гроші» на очах, поки людина вводить цифри
function startSum() {
  const v = id => C.parseMoney($('#' + id).value) ?? 0, day = Number($('#f-payday').value);
  const known = $('#f-money').value.trim() !== '', ok = Number.isInteger(day) && day >= 1 && day <= 31;
  const p = C.startPlan(v('f-money'), v('f-unpaid'), v('f-credit'), ok ? day : 1, new Date());
  $('#f-own').hidden = !known || p.free > 0;
  $('#f-sum').innerHTML = !known || !ok ? '<p class="dim">Впиши «Свої гроші», і тут з’явиться, скільки можна витратити.</p>'
    : (p.free < 0 ? `<p>На платежі бракує ${C.money(-p.free)}, це окремо.</p>` : '') + (p.pot > 0 ? `<p>До зарплати можна витратити</p><p class="total">${C.money(p.pot)}</p><p class="dim">Це ${C.money(p.perDay)} на день.</p>`
    : '<p>Своїх вільних грошей немає. Впиши, скільки готовий взяти з кредитки.</p>');
  return p;
}

function homeView() {
  const now = new Date(), b = C.budget(state, now);
  const title = b.mood === 'broke' ? 'До зарплати лишилось' : b.mood === 'over' ? 'Перебір сьогодні' : 'Можна сьогодні';
  const value = b.mood === 'broke' ? b.left : b.mood === 'over' ? -b.canToday : Math.max(0, b.canToday);
  const free = C.debtFreeDate(state, now);
  // Довжина кота = яка частка сьогоднішніх грошей ще є
  const gone = b.mood === 'broke' || b.mood === 'over';
  const part = gone ? 0 : Math.max(0, Math.min(1, b.canToday / (b.daily || 1)));
  const belly = part >= .5;
  const pieces = Math.min(45, Math.max(1, Math.round(b.foodLimit / 1e5))), left = Math.max(0, Math.min(pieces, Math.round(b.foodLeft / b.foodLimit * pieces) || 0));
  const debt = C.debtNow(state);
  // Сходів не більше дванадцяти, а в тексті справжня кількість зарплат
  const pays = state.settings.debtMonthly > 0 ? Math.ceil(debt / state.settings.debtMonthly) : 0, steps = Math.min(12, pays);
  const rest = i => Math.max(0, pays > 12 ? debt * (1 - (i + 1) / 12) : debt - state.settings.debtMonthly * (i + 1)) / 1e5;
  const [n, uah] = C.money(Math.floor(value / 100) * 100).split(/\s(?=₴)/);
  return `
  <section class="stage" data-kind="${gone ? 'gone' : belly ? 'belly' : 'short'}" data-part="${part}">
    <p class="days">До зарплати ${b.daysLeft} ${C.plural(b.daysLeft, 'день', 'дні', 'днів')}</p>
    ${gone ? `<img class="flat" src="cats/${b.mood === 'broke' ? 'broke' : 'over'}.webp" alt="">` : '<img class="long" src="cats/long.webp" alt="">'}
    <div class="say"><p>${title}</p><div class="big">${n}<small>${uah || '₴'}</small></div></div>
  </section>
  <p class="mood">${MOODS[b.mood]}</p>
  ${prompts(b, now)}
  <button class="got" data-do="income"><span>Прийшли гроші</span>${cat('cash')}</button>
  ${state.settings.foodLimit ? `<h2>Миска на місяць</h2>
  <div class="bowl">${pile(left, pieces)}
    <svg class="dish back" viewBox="0 0 350 112" aria-hidden="true"><ellipse cx="175" cy="17" rx="172" ry="15" fill="#1c2f9e"/></svg>
    <svg class="dish" viewBox="0 0 350 112" aria-hidden="true"><path d="M3 17a172 15 0 0 0 344 0l-26 76q-5 17-24 17H53q-19 0-24-17Z" fill="#2b46d9"/></svg>
    <b>${C.money(b.foodLeft)}</b></div>
  <p>${b.foodLeft <= 0 ? 'Миска порожня.' : b.foodCut ? `З’їдено ${m(b.foodSpent)}. У мисці всі вільні гроші до зарплати, більше немає.` : `З’їдено ${m(b.foodSpent)} з ${m(b.foodLimit)}.`}</p>` : ''}
  <button class="thing" data-do="debt"><span class="row"><strong class="h">Борг</strong><span class="sum">${m(debt)}</span></span>
    ${steps ? `<span class="steps ${steps > 7 ? 'many' : ''}"><img src="cats/walk.webp" alt="">${Array.from({ length: steps }, (_, i) => `<i data-i="${steps > 1 ? i / (steps - 1) : 1}">${rest(i) < 1 ? 0 : Math.round(rest(i)) + 'к'}</i>`).join('')}</span>` : ''}
    <span>${free ? `Ще ${pays} ${C.plural(pays, 'зарплата', 'зарплати', 'зарплат')} по ${m(state.settings.debtMonthly)}, і нуль ${day(free)}${free.getFullYear() === now.getFullYear() ? '' : ` ${free.getFullYear()} року`}.` : debt ? 'Вкажи в «Плані», скільки гасити на місяць.' : 'Боргу немає.'}</span></button>
  <h2>Останні</h2>${txList(state.tx.slice(0, 6))}`;
}

// Сухарики складаються гіркою; верхні з'їдаються першими
function pile(left, all) {
  let base = 1; while (base * (base + 1) / 2 < all) base++;
  const rows = []; for (let w = base, n = left; n > 0 && w > 0; w--) { rows.unshift(Math.min(w, n)); n -= w; }
  return `<div class="pile" data-k="${Math.min(52, 300 / base)}">${rows.map(n => `<div>${'<i></i>'.repeat(n)}</div>`).join('')}</div>`;
}

function prompts(b, now) {
  if (b.quiet >= 2) return `
    <div class="card ask">${cat('check')}<div><strong>${b.quiet} ${C.plural(b.quiet, 'день', 'дні', 'днів')} тиші</strong>
    <p class="small dim">Були покупки? Без них цифра вгорі завелика.</p>
    <div class="btns"><button class="btn" data-do="add">Записати</button><button class="btn soft" data-do="nothing">Не було</button></div></div></div>`;
  if (!b.partial && state.debtPeriod !== C.keyOf(b.start)) return `
    <div class="card ask">${cat('check')}<div><strong>Новий місяць</strong>
    <p class="small dim">Який мінус був на картках перед зарплатою?</p>
    <div class="btns"><button class="btn" data-do="debt" data-v="start">Вказати</button>${state.debtPeriod && state.debtPeriod !== state.first?.period ? '<button class="btn soft" data-do="debtsame">Як у додатку</button>' : ''}</div></div></div>`;
  // Перший залишок просимо вже наступного дня: що раніше точка відліку, то раніше знайдеться загублене
  const calm = k => now - (state.snooze[k] || 0) > 7 * 864e5;
  const card = Object.keys(CARDS).find(k => { const own = state.tx.filter(t => t.src === k), last = state.checks[k]; return own.length && calm(k) && (last ? now - last.ts > 7 * 864e5 : C.daysBetween(new Date(Math.min(...own.map(t => t.ts))), now) >= 1); });
  if (card) return `
    <div class="card ask">${cat('check')}<div><strong>${state.checks[card] ? 'Звіримо' : 'Скільки зараз на'} ${CARDS[card]}?</strong>
    <p class="small dim">${state.checks[card] ? 'Введи залишок, а я скажу, чи щось загубилось.' : 'Запам’ятаю, а за тиждень скажу, чи щось загубилось.'}</p>
    <div class="btns"><button class="btn" data-do="check" data-v="${card}">${state.checks[card] ? 'Звірити' : 'Вказати'}</button><button class="btn soft" data-do="snooze" data-v="${card}">Не зараз</button></div></div></div>`;
  if (state.tx.length >= 15 && calm('backup') && now - Math.max(state.backupTs, state.tx.at(-1).ts) > 30 * 864e5) return `
    <div class="card ask">${cat('check')}<div><strong>Збережемо копію?</strong>
    <p class="small dim">Записи є лише на цьому телефоні. Загубиш його, загубиш і їх.</p>
    <div class="btns"><button class="btn" data-do="backup">Зберегти</button><button class="btn soft" data-do="snooze" data-v="backup">Не зараз</button></div></div></div>`;
  return '';
}

const CARDS = { mono: 'mono', privat: 'Приват' };
function txList(list) {
  if (!list.length) return `<div class="list"><p class="dim">Тут з’являться витрати.</p></div>`;
  const src = { ...CARDS, cash: 'Готівка' };
  return `<div class="list">${list.map(t => `
    <button class="item" data-do="edit" data-v="${esc(t.id)}">${face(t.cat)}<span>${esc(t.note || C.CATS[t.cat])}
    <small>${t.note ? C.CATS[t.cat] + ', ' : ''}${src[t.src]}, ${day(new Date(t.ts))}</small></span>
    <span class="sum ${C.NOT_SPEND.has(t.cat) ? 'dim' : ''}">${t.amount < 0 ? '+' : ''}${C.money(Math.abs(t.amount))}</span></button>`).join('')}</div>`;
}

function monthView() {
  const now = new Date(), mon = C.monthOf(state, now, back), cats = C.byCategory(mon.list), tips = back ? [] : C.insights(state, now);
  const sumOf = list => C.byCategory(list).reduce((s, c) => s + c[1], 0), total = sumOf(mon.list);
  if (!back) { const b = C.budget(state, now); if (b.got) tips.push(`Додатково прийшло ${C.money(b.got)}.`); }
  const before = C.sameDaysBefore(state, now, back), wasBy = before && Object.fromEntries(C.byCategory(before));
  if (before) { const diff = total - sumOf(before); tips.unshift(Math.abs(diff) < 100 ? 'Стільки ж, як місяцем раніше.' : `На ${C.money(Math.abs(diff))} ${diff < 0 ? 'менше' : 'більше'}, ніж ${back ? 'місяцем раніше' : 'на цей день минулого місяця'}.`); }
  else if (mon.older) { const was = sumOf(C.monthOf(state, now, back + 1).list); if (was) tips.push(`Місяцем раніше записано ${C.money(was)}.`); }
  return `<div class="months"><button data-do="month" data-v="1" aria-label="Попередній місяць" ${mon.older ? '' : 'disabled'}>‹</button>
    <strong>${day(mon.start)} – ${day(new Date(+mon.end - 1))}</strong>
    <button data-do="month" data-v="-1" aria-label="Наступний місяць" ${back ? '' : 'disabled'}>›</button></div>
  <h1>${m(total)}<br>за місяць</h1>
  ${tips.length ? `<div class="card">${tips.map(t => `<p>${esc(t)}</p>`).join('')}</div>` : ''}
  ${cats.length ? `<div class="race">${cats.map(([c, v]) => `<div><p>${C.CATS[c]} <b class="sum">${C.money(v)}</b>${wasBy?.[c] ? `<small>було ${C.money(wasBy[c])}</small>` : ''}</p><span><i data-w="${v / cats[0][1] * 78}"></i>${face(c)}</span></div>`).join('')}</div>` : ''}
  ${back ? '' : `<button class="btn wide" data-do="chat">Скопіювати для чату</button>
  <p class="dim small">Встав текст у ШІ-чат і питай про свої витрати. Сам додаток нічого не надсилає.</p>`}
  <h2>Усі витрати</h2>${txList(mon.list)}`;
}

function settingsView() {
  const s = state.settings, b = C.budget(state, new Date());
  return `<h1>План</h1>
  <div id="cut">${cutView()}</div>
  <div class="list">
    ${b.partial ? field('s-pot', 'Лишилось до зарплати', plain(b.left), 'Вільні гроші зараз', 'c-other') : ''}
    ${field('s-income', 'Дохід на місяць', plain(s.income), '', 'cash')}
    ${field('s-payday', 'День зарплати', s.payday, '', 'c-gifts')}
    ${field('s-foodLimit', 'Ліміт на їжу', plain(s.foodLimit), '0, якщо без ліміту', 'c-food')}
    ${field('s-debtMonthly', 'Гасити борг, на місяць', plain(s.debtMonthly), '', 'c-tech')}
  </div>
  ${b.partial ? `<p class="dim small">Дохід, погашення й платежі запрацюють із ${day(b.end)}. До того кіт рахує від суми «Лишилось до зарплати».</p>` : ''}
  <h2>Обов’язкові платежі</h2>
  <div class="list">${s.bills.map((b, i) => `<button class="item" data-do="bill" data-v="${i}">${cat('c-pay')}<span>${esc(b.name)}</span><span class="sum">${C.money(b.amount)}</span></button>`).join('')}
    <div class="item"><button class="link" data-do="bill">Додати платіж</button></div></div>
  <h2>Звірити картку</h2>
  <div class="card"><p class="dim small">Порівняй залишок у банку із записами, щоб знайти загублене.</p>
  <div class="btns">${Object.entries(CARDS).map(([k, n]) => `<button class="btn soft" data-do="check" data-v="${k}">${n}</button>`).join('')}</div></div>
  <h2>Нявчання</h2>
  <label class="field"><span>Кнопки нявчать<small>Не чути? Перевір гучність і беззвучний режим</small></span><input type="checkbox" id="mute" ${state.mute ? '' : 'checked'}></label>
  <h2>Резервна копія</h2>
  <div class="card"><p class="dim small">Дані є лише на цьому телефоні: без реєстрації, банків та інтернету. Збережи копію у «Файли» раз на місяць.</p>
  <div class="btns"><button class="btn" data-do="backup">Зберегти</button><button class="btn soft" data-do="restore">Відновити</button></div></div>
  <button class="link bad" data-do="wipe">Стерти всі дані</button>`;
}

// Куди розходиться звичайний місяць: видно одразу, чи план узагалі сходиться
function cutView() {
  const p = C.monthPlan(state), inc = state.settings.income || 1, bad = p.free <= 0;
  const parts = [['Платежі', p.bills, 'bills'], ['Борг', p.debt, 'debt'], ['Їжа', p.food, 'food'], ['Решта', p.rest, 'rest']].filter(x => x[1] > 0);
  return `<div class="cut">${cat(bad ? 'broke' : 'walk')}<p>${bad ? 'План не сходиться, бракує' : 'На життя щомісяця'}</p><p class="total">${C.money(Math.abs(p.free))}</p>
    <p class="small">${bad ? 'Платежі й борг з’їдають увесь дохід. Зменш погашення або платежі.' : `Приблизно ${C.money(p.free / 30)} на день.`}</p>
    ${bad ? '' : `<div class="bar">${parts.map(([, v, k]) => `<i class="${k}" data-w="${v / inc * 100}"></i>`).join('')}</div>
    <div class="legend">${parts.map(([n, v, k]) => `<span><i class="${k}"></i>${n}<b>${C.money(v)}</b></span>`).join('')}</div>`}</div>`;
}

// ---------- шторки ----------
function open(html) { sheet.innerHTML = html + '<button class="grip" data-do="close" aria-label="Закрити"></button>'; sheet.scrollTop = 0; if (!sheet.open) sheet.showModal(); placeHead(); }
const close = () => sheet.open && sheet.close();
// Опівночі або після довгої паузи цифра має бути вже сьогоднішня
const fresh = () => { if (state.ready && !sheet.open && tab !== 'settings' && shown !== C.keyOf(new Date())) render(); };
setInterval(fresh, 60000);
sheet.addEventListener('close', () => { placeHead(); fresh(); });
// Незбережене поле спершу віддає значення: айфон не знімає фокус, коли тиснуть кнопку
const leaveField = () => { const a = document.activeElement; if (a?.tagName === 'INPUT') a.blur(); };
sheet.addEventListener('cancel', leaveField);
// Закриваємо лише дотиком повз шторку: її власні поля теж приходять сюди з target === sheet
sheet.addEventListener('click', e => { const r = sheet.getBoundingClientRect(); if (e.target === sheet && (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right)) { leaveField(); close(); } });
let from = null;
sheet.addEventListener('touchstart', e => { from = sheet.scrollTop <= 0 && e.target.tagName !== 'INPUT' ? e.touches[0] : null; }, { passive: true });
sheet.addEventListener('touchend', e => { const t = e.changedTouches[0]; if (from && t.clientY - from.clientY > 90 && t.clientY - from.clientY > 2 * Math.abs(t.clientX - from.clientX)) { leaveField(); close(); } from = null; }, { passive: true });

let typed = '', ago = 0;
const agoDate = n => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - n); };
const agoName = n => ['Сьогодні', 'Вчора', 'Позавчора'][n] || agoDate(n).toLocaleDateString('uk-UA', { weekday: 'short', day: 'numeric', month: 'short' });
const srcSeg = (act, on, id = '') => `<div class="seg">${[['mono', 'mono'], ['privat', 'Приват'], ['cash', 'Готівка']].map(([k, n]) => `<button data-do="${act}" data-v="${k}" ${id} aria-pressed="${k === on}">${n}</button>`).join('')}</div>`;
function addSheet(mode) {
  typed = ''; ago = 0;
  open(`${srcSeg('card', state.lastCard)}
    <div class="till"><span class="slot"></span><button class="ago" data-do="ago">Сьогодні</button><div class="amount" id="amount">0 ₴</div></div>
    ${mode === 'in' ? `<p class="small">Підробіток, подарунок, повернення. Зарплату кіт уже рахує: прийшло більше, то запиши лише різницю.</p>
    <div class="chips two off"><button data-do="put" data-v="income">На життя</button>${C.debtNow(state) ? '<button data-do="put" data-v="repay">Одразу в борг</button>' : ''}</div>` : `<div class="chips cats off">${PICKS.map(k => `<button data-do="put" data-v="${k}"><img src="cats/c-${k}.webp" alt="">${C.CATS[k]}</button>`).join('')}<button data-do="pay"><img src="cats/c-pay.webp" alt="">Платежі</button></div>`}
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, ',', 0, '⌫'].map(k => `<button data-do="key" data-v="${k}" ${k === '⌫' ? 'aria-label="Стерти цифру"' : ''}>${k}</button>`).join('')}</div>`);
}
function key(k) {
  head?.meow(170);
  if (k === '⌫') typed = typed.slice(0, -1);
  else if (k === ',') { if (!typed.includes(',')) typed = (typed || '0') + ','; }
  else if (typed.includes(',') ? typed.split(',')[1].length < 2 : typed.length < 6) typed = typed === '0' ? k : typed + k;
  const el = $('#amount'); el.textContent = (typed || '0') + ' ₴'; el.style.transform = 'none';
  el.style.transform = `scaleX(${Math.min(1, ($('.till').clientWidth - 128) / el.offsetWidth)})`;
  $('.chips').classList.toggle('off', !C.parseMoney(typed));
}
function put(c) {
  const amount = C.parseMoney(typed);
  if (!amount) return toast('low', 'Спершу набери суму');
  const repay = c === 'repay', got = c === 'income';
  if (repay) c = 'debt';
  const big = !C.NOT_SPEND.has(c) && amount > Math.max(50000, C.budget(state, new Date()).daily * 2);
  const now = new Date(), when = agoDate(ago);
  const t = { id: `h:${+now}`, src: state.lastCard, ts: C.stampFor(C.keyOf(when), now), amount: got ? -amount : amount, cat: c, note: '' };
  if (repay) t.extra = true;
  const owed = C.debtNow(state);
  state.tx.unshift(t);
  close(); commit();
  const debt = C.debtNow(state), won = owed > 0 && !debt;
  toast(won ? 'free' : big ? 'big' : 'saved', won ? 'Борг закрито!' : c === 'debt' ? `Борг: лишилось ${C.money(debt)}` : got ? `Прийшло ${C.money(amount)}` : `${C.CATS[c]}: ${C.money(amount)}`, () => { state.tx = state.tx.filter(x => x !== t); commit(); });
}
function editSheet(t) {
  const all = [...PICKS, 'bill', 'debt'];
  const id = `data-id="${esc(t.id)}"`;
  open(`<h1 tabindex="-1" autofocus>Виправити</h1>
    <div class="list"><label class="field"><span>Сума</span><input id="e-sum" ${id} inputmode="decimal" autocomplete="off" value="${plain(Math.abs(t.amount))}"></label>
    <label class="field"><span>Дата</span><input id="e-day" ${id} type="date" max="${C.keyOf(new Date())}" value="${C.keyOf(new Date(t.ts))}"></label></div>
    ${srcSeg('setsrc', t.src, id)}
    <input class="long" id="note" maxlength="60" autocomplete="off" placeholder="Нотатка, якщо треба" aria-label="Нотатка" data-id="${esc(t.id)}" value="${esc(t.note)}">
    ${t.cat === 'income' ? '' : `<div class="chips cats four">${all.map(k => `<button class="${t.cat === k ? 'on' : ''}" data-do="setcat" ${id} data-v="${k}">${face(k)}${k === 'bill' ? 'Платіж' : k === 'debt' ? 'Борг' : C.CATS[k]}</button>`).join('')}</div>`}
    <div class="row"><button class="link bad" data-do="del" data-v="${esc(t.id)}">Видалити</button><button class="btn" data-do="done">Готово</button></div>`);
}
const form = (title, text, body, action, more = '') => open(`<h1>${title}</h1><p class="dim">${text}</p><br>
  <div class="list">${body}</div><br><button class="btn wide" data-do="${action}">Зберегти</button>${more}`);

function read(id, { min = 0, empty = null } = {}) {
  const e = $('#' + id), v = e.value.trim() === '' ? empty : C.parseMoney(e.value);
  const ok = v !== null && v >= min;
  e.classList.toggle('wrong', !ok);
  if (!ok && !view.querySelector('.wrong:focus')) e.focus();
  return ok ? v : null;
}
function readPayday(id) {
  const e = $('#' + id), n = Number(e.value), ok = Number.isInteger(n) && n >= 1 && n <= 31;
  e.classList.toggle('wrong', !ok);
  if (!ok && !view.querySelector('.wrong:focus')) e.focus();
  return ok ? n : null;
}

let toastTimer;
function toast(c, text, undo) {
  // Поки відкрита шторка, вона лежить поверх сторінки, тож повідомлення кладемо в неї
  (sheet.open ? sheet : document.body).append(toastEl);
  toastEl.innerHTML = `${cat(c)}<span>${esc(text)}</span>${undo ? '<button>Скасувати</button>' : ''}`;
  if (undo) toastEl.querySelector('button').onclick = () => { toastEl.classList.remove('on'); undo(); };
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), undo ? 5000 : 3000);
}

// ---------- дії ----------
let sign = 1, card = 'mono', debtFrom = 0, billAt = -1;
const saved = () => { state.backupTs = Date.now(); commit(); toast('saved', 'Копію збережено'); };
const later = () => { if (C.budget(state, new Date()).partial) toast('saved', 'Збережено. Запрацює з наступної зарплати'); };
const actions = {
  month(v) { back = Math.max(0, back + Number(v)); render(); scrollTo(0, 0); },
  close,
  snooze(k) { state.snooze[k] = Date.now(); commit(); },
  debtsame() { state.debtPeriod = C.keyOf(C.periodOf(new Date(), state.settings.payday).start); commit(); },
  next(v) {
    if (v) goStep(1);
    else if ([read('f-income', { min: 1 }), readPayday('f-payday'), read('f-bills', { empty: 0 }), read('f-food', { empty: 0 })].includes(null)) return toast('low', 'Перевір виділені поля');
    else goStep(2);
    scrollTo(0, 0);
  },
  nothing() { state.quietOk = Date.now(); commit(); },
  ago(v, el) { ago = (ago + 1) % 7; el.textContent = agoName(ago); },
  pay() {
    if (!C.parseMoney(typed)) return toast('low', 'Спершу набери суму');
    open(`<h1>${C.money(C.parseMoney(typed))}</h1><p class="dim">Ці гроші вже враховані в плані, тому денну суму не зменшать.</p><br>
      <button class="btn wide" data-do="put" data-v="bill">Обов’язковий платіж</button>
      <button class="btn wide" data-do="put" data-v="debt">Погашення боргу</button>`);
  },
  tab(v) { tab = v; back = 0; render(); scrollTo(0, 0); },
  skip() { skipInstall = true; render(); },
  add() { addSheet(); }, income() { addSheet('in'); }, key, put,
  card(v) { state.lastCard = v; save(); sheet.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); },
  edit(id) { editSheet(state.tx.find(t => t.id === id)); },
  setcat(v, el) { const t = state.tx.find(x => x.id === el.dataset.id); if (v !== t.cat) delete t.extra; t.cat = v; sheet.querySelectorAll('.cats button').forEach(b => b.classList.toggle('on', b === el)); commit(); },
  setsrc(v, el) { state.tx.find(x => x.id === el.dataset.id).src = v; sheet.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', b === el)); commit(); },
  done() { if (!sheet.querySelector('.wrong')) close(); },
  del(id) { const old = state.tx; state.tx = old.filter(t => t.id !== id); close(); commit(); toast('saved', 'Видалено', () => { state.tx = old; commit(); }); },
  start() {
    const income = read('f-income', { min: 1 }), payday = readPayday('f-payday');
    const bills = read('f-bills', { empty: 0 }), debt = read('f-debt', { empty: 0 });
    const foodLimit = read('f-food', { empty: 0 }), money = read('f-money'), unpaid = read('f-unpaid', { empty: 0 });
    const { pot } = startSum(), credit = $('#f-own').hidden ? 0 : read('f-credit');
    if ([income, payday, bills, debt, foodLimit, money, unpaid, credit].includes(null)) return toast('low', 'Перевір виділені поля');
    const now = new Date(), period = C.keyOf(C.periodOf(now, payday).start);
    Object.assign(state.settings, { income, payday, foodLimit, bills: bills ? [{ name: 'Усі разом', amount: bills }] : [] });
    Object.assign(state, { debt, debtTs: +now, debtPeriod: period, first: { period, pot, ts: +now }, ready: true });
    navigator.storage?.persist?.();
    commit(); scrollTo(0, 0);
  },
  // Відповідь на «перед зарплатою»: погашення цього місяця віднімуться від названої суми
  debt(v) { debtFrom = v === 'start' ? +C.periodOf(new Date(), state.settings.payday).start - 1 : 0; form('Мінус на картках', 'Скільки треба покласти, щоб усі картки були в нулі. Кредитний ліміт не рахуй.', field('d-debt', 'Мінус', plain(debtFrom ? C.debtAtStart(state, debtFrom + 1) : C.debtNow(state))), 'debtsave'); },
  debtsave() {
    const v = read('d-debt', { empty: 0 }); if (v === null) return;
    const won = C.debtNow(state) > 0 && v === 0;
    state.debt = v; state.debtTs = debtFrom || Date.now(); state.debtPeriod = C.keyOf(C.periodOf(new Date(), state.settings.payday).start);
    close(); commit(); if (won) toast('free', 'Борг закрито!');
  },
  bill(i) {
    billAt = i === undefined ? -1 : Number(i); const b = state.settings.bills[billAt];
    form('Обов’язковий платіж', 'Те, що платиш щомісяця.', `<label class="field"><span>Назва</span><input id="b-name" autocomplete="off" maxlength="40" value="${esc(b?.name || '')}"></label>${field('b-sum', 'Сума', b ? plain(b.amount) : '')}`, 'billsave', b ? '<button class="link bad" data-do="billdel">Прибрати платіж</button>' : '');
  },
  billsave() {
    const amount = read('b-sum', { min: 1 }); if (amount === null) return;
    state.settings.bills[billAt < 0 ? state.settings.bills.length : billAt] = { name: $('#b-name').value.trim() || 'Платіж', amount }; close(); commit(); later();
  },
  billdel() { const old = state.settings.bills; state.settings.bills = old.filter((_, i) => i !== billAt); close(); commit(); toast('saved', 'Платіж прибрано', () => { state.settings.bills = old; commit(); }); },
  check(v) {
    card = v; sign = state.checks[v]?.balance < 0 ? -1 : 1;
    open(`<h1>Залишок: ${CARDS[card]}</h1><p class="dim">Свої гроші, без кредитного ліміту.</p><br>
      <div class="seg"><button data-do="sign" data-v="1" aria-pressed="${sign > 0}">У плюсі</button><button data-do="sign" data-v="-1" aria-pressed="${sign < 0}">У мінусі</button></div><br>
      <div class="list">${field('p-sum', 'Сума', '')}</div><br><button class="btn wide" data-do="checksave">Звірити</button>`);
  },
  sign(v) { sign = Number(v); sheet.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); },
  checksave() {
    const v = read('p-sum'); if (v === null) return;
    const now = Date.now(), balance = v * sign, gap = C.cardGap(state, card, balance);
    if (gap > 0) {
      open(`<div class="hero">${cat('big')}<h1>Не записано ${C.money(gap)}</h1><p class="dim">З картки пішло більше, ніж є в додатку.</p></div>
        <button class="btn wide" data-do="gap" data-v="${gap}" data-b="${balance}">Додати як «Невідоме»</button>
        <button class="link" data-do="gapno" data-b="${balance}">Не додавати</button>`);
      return;
    }
    state.checks[card] = { balance, ts: now }; close(); commit();
    toast('saved', gap === null ? 'Запам’ятав. Звіримо за тиждень' : gap < 0 ? `Збережено. Надійшло незаписаних ${C.money(-gap)}` : 'Усе сходиться');
  },
  gap(v, el) {
    const now = Date.now();
    state.tx.unshift({ id: `h:${now}`, src: card, ts: now, amount: Number(v), cat: 'unknown', note: '' });
    state.checks[card] = { balance: Number(el.dataset.b), ts: now }; close(); commit();
  },
  gapno(_, el) { state.checks[card] = { balance: Number(el.dataset.b), ts: Date.now() }; close(); commit(); },
  async chat() {
    try { await navigator.clipboard.writeText(C.chatText(state, new Date())); toast('saved', 'Скопійовано. Встав у чат'); }
    catch { toast('low', 'Телефон не дав скопіювати'); }
  },
  async backup() {
    const file = new File([JSON.stringify(state)], `kotobudget-${C.keyOf(new Date())}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { return; /* закрили вікно */ } return saved(); }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); saved();
  },
  restore() {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
    i.onchange = async () => {
      try {
        const next = C.readBackup(await i.files[0].text());
        if (state.ready && !confirm('Замінити поточні дані копією?')) return;
        state = next; commit(); toast('saved', 'Дані відновлено');
      } catch { toast('low', 'Цей файл не схожий на копію додатка'); }
    };
    i.click();
  },
  wipe() {
    if (!confirm('Стерти всі дані? Повернути їх можна буде лише з копії.')) return;
    state = C.newState(); tab = 'home'; commit();
  },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-do]');
  if (el) leaveField();
  if (el) meowFor(el.dataset.do, el.dataset.v);
  if (el) actions[el.dataset.do](el.dataset.v, el);
});
// «Готово» на клавіатурі: зберегти поле, а в шторці з однією дією ще й натиснути її
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'checkbox') return;
  e.preventDefault(); e.target.blur(); if (sheet.open) sheet.querySelector('.btn.wide')?.click();
});
// Додаток відкрито ще в одній вкладці: беремо свіжі записи, щоб не затерти їх старими
addEventListener('storage', e => { if (e.key === KEY && demo === null) { state = load(); render(); } });
view.addEventListener('input', e => { if (e.target.id.startsWith('f-')) startSum(); });
view.addEventListener('change', e => {
  const { id } = e.target;
  if (id === 'mute') { state.mute = !e.target.checked; setSound(!state.mute); save(); if (!state.mute) meowFor('add'); return; }
  if (!id.startsWith('s-')) return;
  const k = id.slice(2), v = k === 'payday' ? readPayday(id) : read(id, { empty: 0 });
  if (v === null) return toast('low', 'Перевір число');
  if (k === 'payday') {
    // Новий день зарплати не має скидати перший неповний місяць
    const now = new Date(), old = C.keyOf(C.periodOf(now, state.settings.payday).start), next = C.keyOf(C.periodOf(now, v).start);
    if (state.first?.period === old) state.first.period = next;
    if (state.debtPeriod === old) state.debtPeriod = next;
  }
  if (k === 'pot') { state.first.pot += v - C.budget(state, new Date()).left; save(); return toast('saved', 'Збережено'); }
  state.settings[k] = v; save(); $('#cut').innerHTML = cutView(); widths(); toast('saved', 'Збережено');
  if (k === 'income' || k === 'debtMonthly') later();
});

sheet.addEventListener('change', e => {
  const { id, value } = e.target, t = state.tx.find(x => x.id === e.target.dataset.id);
  if (!t) return;
  if (id === 'note') t.note = value.trim();
  else {
    const v = id === 'e-sum' ? C.parseMoney(value) : C.stampFor(value, new Date()), ok = v > 0;
    e.target.classList.toggle('wrong', !ok);
    if (!ok) return toast('low', id === 'e-sum' ? 'Перевір суму' : 'Обери сьогодні або минулий день');
    if (id === 'e-sum') t.amount = t.amount < 0 ? -v : v;
    else if (value !== C.keyOf(new Date(t.ts))) t.ts = v;
  }
  commit();
});
// Відкрили зранку: новий день, нова цифра. Поки щось вводять, екран не чіпаємо
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.ready && !sheet.open && tab !== 'settings') render(); });

render();
if (demo === null && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* спробуємо наступного разу */ });
