(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const saveTheme = (theme) => {
    const dark = theme === 'dark';
    document.documentElement.classList.toggle('dark', dark);
    document.body.classList.toggle('dark', dark);
    document.querySelectorAll('.theme-label').forEach((el) => {
      el.textContent = el.closest('#auth-theme-toggle') ? (dark ? 'الوضع النهاري' : 'الوضع الليلي') : (dark ? 'نهاري' : 'ليلي');
    });
    document.querySelectorAll('.theme-icon-sun').forEach(el => el.classList.toggle('hidden', !dark));
    document.querySelectorAll('.theme-icon-sun').forEach(el => el.classList.toggle('inline', dark));
    document.querySelectorAll('.theme-icon-moon').forEach(el => el.classList.toggle('hidden', dark));
    document.querySelectorAll('.theme-icon-moon').forEach(el => el.classList.toggle('inline', !dark));
    try { localStorage.setItem('chnia_n9os_theme_v1', theme); } catch (_) {}
  };
  const showAuth = (signup) => {
    $('login-form')?.classList.toggle('hidden', signup);
    $('signup-form')?.classList.toggle('hidden', !signup);
    $('tab-login')?.classList.toggle('is-active', !signup);
    $('tab-signup')?.classList.toggle('is-active', signup);
    $('tab-login')?.setAttribute('aria-pressed', String(!signup));
    $('tab-signup')?.setAttribute('aria-pressed', String(signup));
  };
  const showRecoveryForm = (userId, secret) => {
    const authCard = $('auth-screen')?.querySelector('.max-w-md');
    if (!authCard) return;
    $('login-form')?.classList.add('hidden');
    $('signup-form')?.classList.add('hidden');
    $('forgot-password-btn')?.classList.add('hidden');
    $('tab-login')?.parentElement?.classList.add('hidden');
    let form = $('password-recovery-form');
    if (!form) {
      form = document.createElement('form');
      form.id = 'password-recovery-form';
      form.className = 'space-y-4 p-2';
      form.innerHTML = '<h2 class="text-lg font-extrabold text-center">تعيين كلمة سر جديدة</h2><label class="block text-xs font-bold">كلمة السر الجديدة<input id="recovery-password" type="password" minlength="10" required autocomplete="new-password" class="w-full mt-2 bg-slate-50 border rounded-2xl px-4 py-3 text-sm"></label><label class="block text-xs font-bold">عاود كلمة السر<input id="recovery-password-confirm" type="password" minlength="10" required autocomplete="new-password" class="w-full mt-2 bg-slate-50 border rounded-2xl px-4 py-3 text-sm"></label><button class="w-full bg-blue-700 text-white font-bold py-3 rounded-2xl" type="submit">حفظ كلمة السر الجديدة</button>';
      $('auth-screen').querySelector('.p-6.sm\\:p-7')?.appendChild(form) || authCard.appendChild(form);
    }
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const password = $('recovery-password').value;
      if (password.length < 10 || password !== $('recovery-password-confirm').value) {
        alert('تأكد من تطابق كلمتي السر وأن تحتوي كلمة السر على 10 أحرف على الأقل.');
        return;
      }
      try {
        const client = new Appwrite.Client().setEndpoint('https://fra.cloud.appwrite.io/v1').setProject('6b2013690036c5b60e87');
        await new Appwrite.Account(client).updateRecovery(userId, secret, password);
        alert('تم تغيير كلمة السر بنجاح. تنجم توّا تسجّل الدخول.');
        history.replaceState({}, '', location.pathname);
        location.reload();
      } catch (error) {
        console.error('Recovery completion failed:', error);
        alert('رابط الاسترجاع غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً.');
      }
    }, { once: true });
  };
  const init = () => {
    let theme = 'light';
    try { theme = localStorage.getItem('chnia_n9os_theme_v1') || 'light'; } catch (_) {}
    saveTheme(theme);
    document.addEventListener('click', async (event) => {
      const target = event.target.closest('button, a');
      if (!target) return;
      if (target.id === 'auth-theme-toggle' || target.id === 'theme-toggle-btn') {
        event.preventDefault(); event.stopImmediatePropagation();
        const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
        saveTheme(next);
      } else if (target.id === 'tab-signup' || target.id === 'tab-login') {
        event.preventDefault(); event.stopImmediatePropagation();
        showAuth(target.id === 'tab-signup');
      } else if (target.id === 'forgot-password-btn') {
        event.preventDefault(); event.stopImmediatePropagation();
        const email = (($('login-identifier')?.value || '').trim() || (window.prompt('اكتب البريد الإلكتروني المرتبط بحسابك:') || '').trim()).toLowerCase();
        if (!email) return;
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { alert('اكتب بريداً إلكترونياً صحيحاً.'); return; }
        try {
          const client = new Appwrite.Client().setEndpoint('https://fra.cloud.appwrite.io/v1').setProject('6b2013690036c5b60e87');
          await new Appwrite.Account(client).createRecovery(email, location.origin + location.pathname + '?flow=recovery');
          alert('بعثنالك رابط استرجاع كلمة السر في بريدك الإلكتروني.');
        } catch (error) {
          console.error('Password recovery request failed:', error);
          alert('تعذّر إرسال رابط الاسترجاع. تأكد من البريد وحاول مرة أخرى.');
        }
      }
    }, true);
    const params = new URLSearchParams(location.search);
    if (params.get('flow') === 'recovery' && params.get('userId') && params.get('secret')) {
      showRecoveryForm(params.get('userId'), params.get('secret'));
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();