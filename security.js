/* حساب وأمان: استرجاع وتغيير كلمة السر، تأكيد البريد، الخروج من الأجهزة، مسح بيانات الجهاز */
(() => {
const L = {
  tn: { forgot: 'نسيت كلمة السر؟', needEmail: 'اكتب بريدك في خانة البريد ثم اضغط من جديد.', sent: 'إذا البريد مسجل، باش توصلك رسالة فيها رابط.', acct: 'الأمان', oldP: 'كلمة السر الحالية', newP: 'كلمة السر الجديدة', save: 'بدّل كلمة السر', rule: '10 أحرف على الأقل فيها حروف وأرقام.', done: 'تم بنجاح.', fail: 'ما نجمتش العملية. جرّب من جديد.', verify: 'أكّد بريدك', verified: 'بريدك مؤكد.', all: 'اخرج من كل الأجهزة', wipe: 'خروج ومسح بيانات هذا الجهاز', wipeAsk: 'بيانات هذا الحساب باش تتفسخ من هذا الجهاز. تكمّل؟', guestAsk: 'بيانات الزائر باش تتفسخ نهائياً وما تترجعش. تكمّل؟', unsynced: 'فما تعديلات مازالت ما تزامنتش. اتصل بالإنترنت وعاود.', close: 'سكّر' },
  fr: { forgot: 'Mot de passe oublié ?', needEmail: 'Saisissez votre e-mail puis réessayez.', sent: 'Si cet e-mail est inscrit, un lien vous sera envoyé.', acct: 'Sécurité', oldP: 'Mot de passe actuel', newP: 'Nouveau mot de passe', save: 'Changer le mot de passe', rule: '10 caractères minimum avec lettres et chiffres.', done: 'C’est fait.', fail: 'Opération impossible. Réessayez.', verify: 'Vérifier mon e-mail', verified: 'E-mail vérifié.', all: 'Déconnecter tous les appareils', wipe: 'Sortir et effacer les données de cet appareil', wipeAsk: 'Les données de ce compte seront effacées de cet appareil. Continuer ?', guestAsk: 'Les données invité seront effacées définitivement. Continuer ?', unsynced: 'Des changements ne sont pas synchronisés. Reconnectez-vous et réessayez.', close: 'Fermer' },
  en: { forgot: 'Forgot password?', needEmail: 'Enter your email, then try again.', sent: 'If that email is registered, a link is on its way.', acct: 'Security', oldP: 'Current password', newP: 'New password', save: 'Change password', rule: 'At least 10 characters with letters and numbers.', done: 'Done.', fail: 'That didn’t work. Try again.', verify: 'Verify my email', verified: 'Email verified.', all: 'Sign out of all devices', wipe: 'Sign out and erase this device', wipeAsk: 'This account’s data will be erased from this device. Continue?', guestAsk: 'Guest data will be erased for good. Continue?', unsynced: 'Some changes aren’t synced yet. Go online and retry.', close: 'Close' },
};
L.arz = { ...L.tn, forgot: 'نسيت كلمة السر؟', close: 'اقفل' };
const t = k => { let l = 'tn'; try { l = localStorage.getItem('app-lang') || 'tn'; } catch (_) {} return (L[l] || L.tn)[k]; };
const say = (k, type) => showToast(t(k), type);

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
}
const BTN = 'w-full font-bold py-3 px-4 rounded-2xl text-sm ';
const button = (key, cls, onclick) => el('button', { type: 'button', className: BTN + cls, textContent: t(key), onclick });
const field = (key, auto) => el('input', { type: 'password', placeholder: t(key), autocomplete: auto, maxLength: 256, className: 'w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm' });

function modal(...kids) {
  const box = el('div', { className: 'bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 space-y-3' }, ...kids);
  const wrap = el('div', { className: 'fixed inset-0 bg-slate-900/60 z-40 flex items-center justify-center p-4' }, box);
  wrap.setAttribute('data-no-i18n', '');
  box.append(button('close', 'bg-slate-200 dark:bg-slate-700', () => wrap.remove()));
  document.body.append(wrap);
  return wrap;
}
const run = async (fn, ok = 'done') => {
  try { await fn(); say(ok, 'success'); return true; }
  catch (e) { console.warn(e?.message || e); say('fail', 'danger'); return false; }
};

async function forgot() {
  const email = document.getElementById('login-identifier').value.trim().toLowerCase();
  if (!email) return say('needEmail', 'warning');
  try { await appwriteAccount.createRecovery(email, location.origin + '/?flow=recovery'); }
  catch (e) { console.warn(e?.message); if (Number(e?.code) !== 404) return say('fail', 'danger'); }
  say('sent', 'info');
}

async function wipeDevice() {
  const user = state.currentUser;
  if (!user || !confirm(t(user.isGuest ? 'guestAsk' : 'wipeAsk'))) return;
  if (!user.isGuest) {
    await lastLocalWrite;
    await syncCloudNow();
    const local = await idbGet('userData', user.id);
    if (local?.dirty) return say('unsynced', 'warning');
  }
  await logoutUser();
  await idbDelete('userData', user.id);
  await idbDelete('meta', 'history_' + user.id);
  await idbDelete('meta', 'homeTools_' + user.id);
  if (user.isGuest) await idbDelete('meta', 'guestUser');
  location.reload();
}

async function panel() {
  const user = state.currentUser;
  if (!user) return;
  const kids = [el('h3', { className: 'text-lg font-extrabold text-center', textContent: t('acct') })];
  let wrap;
  if (!user.isGuest) {
    let account = null;
    try { account = await appwriteAccount.get(); } catch (_) {}
    if (account) {
      kids.push(account.emailVerification
        ? el('p', { className: 'text-xs text-center', textContent: t('verified') })
        : button('verify', 'bg-amber-500 text-slate-950', () => run(() => appwriteAccount.createVerification(location.origin + '/?flow=verify'), 'sent')));
      const oldP = field('oldP', 'current-password');
      const newP = field('newP', 'new-password');
      kids.push(oldP, newP, button('save', 'bg-blue-700 text-white', async () => {
        if (!isStrongPassword(newP.value)) return say('rule', 'warning');
        // حسابات Google ما عندهاش كلمة سر قديمة
        if (await run(() => appwriteAccount.updatePassword(newP.value, oldP.value || undefined))) wrap.remove();
      }));
      kids.push(button('all', 'bg-slate-800 text-white', async () => {
        if (await run(() => appwriteAccount.deleteSessions())) { wrap.remove(); await logoutUser(); }
      }));
    }
  }
  kids.push(button('wipe', 'bg-rose-600 text-white', () => { wrap.remove(); wipeDevice().catch(() => say('fail', 'danger')); }));
  wrap = modal(...kids);
}

function handleLink() {
  const q = new URLSearchParams(location.search);
  const flow = q.get('flow'), userId = q.get('userId'), secret = q.get('secret');
  if (!flow || !userId || !secret) return;
  history.replaceState(null, '', location.pathname); // السر ما يبقاش في العنوان
  if (flow === 'verify') run(() => appwriteAccount.updateVerification(userId, secret));
  if (flow === 'recovery') {
    const pass = field('newP', 'new-password');
    const wrap = modal(el('p', { className: 'text-xs text-center', textContent: t('rule') }), pass,
      button('save', 'bg-blue-700 text-white', async () => {
        if (!isStrongPassword(pass.value)) return say('rule', 'warning');
        if (await run(() => appwriteAccount.updateRecovery(userId, secret, pass.value))) wrap.remove();
      }));
  }
}

function init() {
  const form = document.getElementById('login-form');
  if (form) {
    const link = el('button', { type: 'button', className: 'w-full text-xs font-bold text-blue-700 dark:text-blue-300', textContent: t('forgot'), onclick: forgot });
    link.setAttribute('data-no-i18n', '');
    form.append(link);
  }
  const out = document.getElementById('logout-btn');
  if (out) {
    const b = el('button', { type: 'button', className: 'bg-white/10 text-white border border-white/20 text-xs font-bold px-3 py-1.5 rounded-xl', textContent: '🔐', onclick: panel });
    b.setAttribute('aria-label', 'Security');
    out.parentElement.insertBefore(b, out);
  }
  document.addEventListener('change', e => {
    if (e.target.classList?.contains('lang-select') && form) form.lastElementChild.textContent = t('forgot');
  });
  handleLink();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
