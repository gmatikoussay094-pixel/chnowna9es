/* المساعد الذكي، الإضافة بالصوت، إضافة برشة حاجات مرة وحدة، وأرشيف القضيات */
(() => {
const h = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const BTN = 'font-bold py-2.5 px-3 rounded-2xl text-xs active:scale-95 ';
const btn = (text, cls, onclick) => h('button', { type: 'button', className: BTN + cls, textContent: text, onclick });
const INPUT = 'w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm';

function sheet(title, ...kids) {
  const wrap = h('div', { className: 'fixed inset-0 bg-slate-900/60 z-40 flex items-center justify-center p-4' });
  const box = h('div', { className: 'bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-5 space-y-3 max-h-[88vh] overflow-y-auto' },
    h('h3', { className: 'text-lg font-extrabold text-center', textContent: title }), ...kids,
    btn('سكّر', 'w-full bg-slate-200 dark:bg-slate-700', () => wrap.remove()));
  wrap.setAttribute('data-no-i18n', '');
  wrap.append(box);
  document.body.append(wrap);
  return wrap;
}
const total = list => list.reduce((s, i) => s + (parseFloat(i.price) || 0), 0);

// اقتراحات بسيطة من القوالب الجاهزة، تخدم دون ذكاء اصطناعي
function localSuggest() {
  const have = new Set(state.items.map(i => i.name));
  let left = (Number(state.budget) || 20) - total(state.items);
  return TUNISIAN_PRESETS.filter(p => !have.has(p.name) && p.price <= left && (left -= p.price) >= 0).slice(0, 6);
}

function assistant() {
  const guest = state.currentUser?.isGuest;
  const q = h('textarea', { className: INPUT, rows: 2, maxLength: 500, placeholder: 'مثلاً: عشاء لـ4 بـ 15 دينار' });
  const out = h('div', { className: 'space-y-2 text-sm' });
  const show = (text, items) => {
    out.replaceChildren(h('p', { className: 'font-semibold whitespace-pre-line', textContent: text }));
    for (const i of items) {
      const add = btn('+ زيد', 'bg-emerald-600 text-white', () => { addItem(i.name, i.price, i.category, i.priority); add.disabled = true; add.textContent = '✓'; });
      out.append(h('div', { className: 'flex items-center justify-between gap-2' }, h('span', { textContent: `${i.name} · ${Number(i.price).toFixed(3)} د.ت` }), add));
    }
  };
  const local = why => { const s = localSuggest(); show(why + (s.length ? ' هاذي اقتراحات بسيطة حسب ميزانيتك:' : ' وما فماش اقتراح يدخل في الميزانية.'), s); };
  const ask = btn('اسأل', 'w-full bg-blue-700 text-white', async () => {
    const message = q.value.trim();
    if (!message) return;
    ask.disabled = true;
    out.textContent = 'لحظة...';
    try {
      const { jwt } = await appwriteAccount.createJWT();
      const r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-appwrite-jwt': jwt }, body: JSON.stringify({ message, budget: state.budget, items: state.items.map(i => ({ name: i.name, price: i.price })) }) });
      if (r.status === 429) return local('وصلت للحد متاع الساعة هاذي.');
      if (!r.ok) return local('المساعد الذكي موش متوفر توا.');
      const data = await r.json();
      show(data.reply, data.items);
    } catch (e) { console.warn(e?.message); local('ما فماش اتصال بالمساعد.'); }
    finally { ask.disabled = false; }
  });
  sheet('🤖 مساعد القفة', ...(guest
    ? [h('p', { className: 'text-xs text-center', textContent: 'المساعد الذكي للحسابات المسجلة.' }), btn('اقترحلي', 'w-full bg-blue-700 text-white', () => local('')), out]
    : [h('p', { className: 'text-xs text-slate-500 text-center', textContent: 'سؤالك وميزانيتك وقائمتك يتبعثو لخدمة ذكاء اصطناعي من Google، وتنجم تستعملهم لتحسين خدماتها. ما تكتبش معلومات خاصة. الأسوام تقديرية.' }), q, ask, out]));
}

function bulk() {
  const area = h('textarea', { className: INPUT, rows: 6, maxLength: 3000, placeholder: 'كل حاجة في سطر، والسوم اختياري:\nحليب 1.4\nخبز 0.25\nطماطم' });
  const wrap = sheet('📝 زيد برشة حاجات', area, btn('زيدهم الكل', 'w-full bg-emerald-600 text-white', () => {
    for (const line of area.value.split('\n').slice(0, 50)) {
      const m = line.trim().match(/^(.*?)(?:\s+(\d+(?:[.,]\d+)?))?$/);
      if (m && m[1]) addItem(m[1].slice(0, 80), m[2] ? m[2].replace(',', '.') : 0);
    }
    wrap.remove();
  }));
}

function voice() {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const field = document.getElementById('item-name');
  if (!Rec || !field) return showToast('المتصفح هذا ما يدعمش الإضافة بالصوت.', 'warning');
  const rec = new Rec();
  rec.lang = 'ar-TN';
  rec.onresult = e => { field.value = e.results[0][0].transcript; field.focus(); };
  rec.onerror = () => showToast('ما سمعتكش. جرّب من جديد.', 'warning');
  rec.start();
  showToast('تكلّم...', 'info');
}

async function history() {
  if (!state.currentUser) return;
  const key = 'history_' + state.currentUser.id;
  const past = (await idbGet('meta', key))?.value || [];
  const month = new Date().toISOString().slice(0, 7);
  const spent = past.filter(p => p.date.startsWith(month)).reduce((s, p) => s + p.total, 0);
  const wrap = sheet('📊 أرشيف القضيات',
    h('p', { className: 'text-center font-extrabold', textContent: `مصروف الشهر هذا: ${spent.toFixed(3)} د.ت` }),
    btn('سجّل اللي تشرا توا', 'w-full bg-blue-700 text-white', async () => {
      const bought = state.items.filter(i => i.purchased);
      if (!bought.length) return showToast('علّم الحاجات اللي شريتها قبل.', 'warning');
      await idbPut('meta', { key, value: [{ date: new Date().toISOString(), count: bought.length, total: total(bought) }, ...past].slice(0, 200) });
      state.items = state.items.filter(i => !i.purchased);
      syncApp();
      wrap.remove();
      showToast('تسجلت القضية.', 'success');
    }),
    ...past.slice(0, 15).map(p => h('p', { className: 'text-xs flex justify-between' }, h('span', { textContent: `${p.date.slice(0, 10)} · ${p.count} حاجات` }), h('b', { textContent: `${p.total.toFixed(3)} د.ت` }))),
    h('p', { className: 'text-xs text-slate-500 text-center', textContent: 'الأرشيف محفوظ في هذا الجهاز فقط.' }));
}

function init() {
  const form = document.getElementById('add-item-form');
  if (!form || document.getElementById('extras-row')) return;
  const row = h('div', { id: 'extras-row', className: 'grid grid-cols-2 gap-2 mb-3' },
    btn('🤖 المساعد الذكي', 'bg-blue-700 text-white', assistant),
    btn('🎤 زيد بالصوت', 'bg-slate-100 dark:bg-slate-800', voice),
    btn('📝 برشة حاجات', 'bg-slate-100 dark:bg-slate-800', bulk),
    btn('📊 أرشيف ومصروف', 'bg-slate-100 dark:bg-slate-800', () => history().catch(e => console.warn(e))));
  row.setAttribute('data-no-i18n', '');
  form.parentNode.insertBefore(row, form);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
