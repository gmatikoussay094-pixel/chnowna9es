/* ميزات مضحكة + زر الضبط على الصفر. النصوص بالتونسي، والترجمة في lang.js */
(() => {
const TIPS = [
  '😂 النصيحة: ما تمشيش للسوق وانت جيعان، الجيب يخرج وحدو.',
  '🤣 الميزانية كيما الحمية: نبداو الإثنين ونوقفو الثلاثاء.',
  '😅 اللي يقول "نشري برك حاجة وحدة" يرجع بكيس كامل.',
  '🧅 البصلة تبكي وانت تشري، والسوم يبكي أكثر.',
  '🛒 القفة الفارغة تقولك: "توا نعاود نبدا من جديد!"',
  '🥖 الخبز اللي تشري عليه اليوم يتحول لغدوة "كرسي" في الدار.',
  '💸 الفلوس مش تضيع، تمشي تتعرف على ناس جدد في السوق.',
  '☕ قهوة زايدة اليوم، ميزانية ناقصة غدوة. القرار ليك!'
];
const MOODS = [
  [0,'😎','جيبك مرتاح، كمّل بحكمة'],
  [50,'🤔','نص الميزانية مشى، حط بالك'],
  [80,'😬','جيبك يتنفس بصعوبة'],
  [100,'😱','الجيب يصرخ: كفاية!']
];
const pick = a => a[Math.floor(Math.random() * a.length)];

function build() {
  const anchor = document.getElementById('category-stats-panel');
  if (!anchor || document.getElementById('fun-row')) return;
  const row = document.createElement('div');
  row.id = 'fun-row';
  row.innerHTML = `
    <p id="mood-line" class="mt-3 text-center text-xs font-bold text-slate-500 dark:text-slate-400"></p>
    <div class="grid grid-cols-2 gap-2 mt-2.5">
      <button type="button" id="fun-tip-btn" class="bg-pink-50 hover:bg-pink-100 dark:bg-pink-500/15 border border-pink-200/70 dark:border-pink-500/30 active:scale-95 text-pink-800 dark:text-pink-300 font-bold py-2.5 px-2.5 rounded-2xl text-[11px] sm:text-xs">😂 نصيحة مضحكة</button>
      <button type="button" id="reset-zero-btn" class="bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-500/30 active:scale-95 text-rose-800 dark:text-rose-300 font-bold py-2.5 px-2.5 rounded-2xl text-[11px] sm:text-xs">⭕ ضبط على الصفر</button>
    </div>`;
  anchor.parentNode.insertBefore(row, anchor);

  document.getElementById('fun-tip-btn').addEventListener('click', () => showToast(pick(TIPS), 'info'));
  document.getElementById('reset-zero-btn').addEventListener('click', () => {
    showConfirmModal('ضبط على الصفر',
      'باش نرجّعو الميزانية صفر ونفسخو القائمة كاملة. القوالب المحفوظة تبقى. تكمّل؟',
      () => {
        state.budget = 0;
        state.items = [];
        const b = document.getElementById('budget-input');
        if (b) b.value = (0).toFixed(3);
        syncApp();
        showToast('رجعنا للصفر، بداية جديدة! 🧼', 'success');
      });
  });
  updateMood();
}

function updateMood() {
  const el = document.getElementById('mood-line');
  if (!el || typeof state === 'undefined') return;
  const budget = Number(state.budget) || 0;
  const total = state.items.reduce((s, i) => s + (parseFloat(i.price) || 0), 0);
  if (budget <= 0) { el.textContent = '🙂 حط ميزانيتك باش نشوفو مزاج الجيب'; return; }
  const pct = total / budget * 100;
  let m = MOODS[0];
  for (const x of MOODS) if (pct >= x[0]) m = x;
  el.textContent = `${m[1]} ${m[2]}`;
}

function start() {
  const gs = document.createElement('script'); gs.src = './google-login.js'; document.body.appendChild(gs);
  build();
  const orig = window.updateBudgetDashboard;
  if (typeof orig === 'function') {
    window.updateBudgetDashboard = function (...a) { const r = orig.apply(this, a); build(); updateMood(); return r; };
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
