/* الدخول بحساب Google عبر Appwrite OAuth2. الجلسة ترجع للتطبيق وتتكمل بنفس مسار الدخول العادي. */
(() => {
function add() {
  const form = document.getElementById('login-form');
  if (!form || document.getElementById('google-login-btn')) return;
  const wrap = document.createElement('div');
  wrap.className = 'mt-4';
  wrap.innerHTML = `
    <button type="button" id="google-login-btn" class="w-full bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 active:scale-95 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-600 font-bold py-3 px-4 rounded-2xl transition flex items-center justify-center gap-2.5 text-sm">
      <svg class="w-5 h-5" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.5-4.1 7-10.2 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.600 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.900-5.8l-7.6-5.900c-2.1 1.400-4.900 2.300-8.300 2.300-6.300 0-11.600-4.100-13.500-9.800l-7.9 6.1C6.5 42.600 14.600 48 24 48z"/></svg>
      <span id="google-login-label">المتابعة بحساب Google</span>
    </button>`;
  form.parentNode.insertBefore(wrap, form.nextSibling);
  const LBL = { tn: 'المتابعة بحساب Google', fr: 'Continuer avec Google', en: 'Continue with Google', arz: 'كمّل بحساب Google' };
  const ERR = { tn: 'تعذر الدخول عبر Google. جرّب من جديد.', fr: 'Connexion Google impossible. Réessayez.', en: 'Google sign-in failed. Try again.', arz: 'معرفناش ندخّلك بـ Google. جرّب تاني.' };
  const cur = () => { try { return localStorage.getItem('app-lang') || 'tn'; } catch (_) { return 'tn'; } };
  const paint = () => { const l = document.getElementById('google-login-label'); if (l) l.textContent = LBL[cur()] || LBL.tn; };
  paint();
  setInterval(paint, 500);
  document.getElementById('google-login-btn').addEventListener('click', () => {
    try {
      const base = location.origin + location.pathname;
      appwriteAccount.createOAuth2Session('google', base, base + '?auth=failed');
    } catch (e) {
      console.error(e);
      showToast(ERR[cur()] || ERR.tn, 'danger');
    }
  });
  if (new URLSearchParams(location.search).get('auth') === 'failed') {
    history.replaceState(null, '', location.pathname);
    setTimeout(() => showToast(ERR[cur()] || ERR.tn, 'danger'), 600);
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();
