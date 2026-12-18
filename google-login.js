/* Appwrite Google OAuth2: full-page redirect flow, then app.js restores the server session. */
(() => {
  'use strict';

  const LABELS = {
    tn: 'المتابعة بحساب Google',
    fr: 'Continuer avec Google',
    en: 'Continue with Google',
    arz: 'كمّل بحساب Google'
  };
  const ERRORS = {
    tn: 'تعذّر الدخول بحساب Google. جرّب مرة أخرى.',
    fr: 'La connexion Google a échoué. Réessayez.',
    en: 'Google sign-in failed. Please try again.',
    arz: 'تعذّر تسجيل الدخول بـ Google. حاول مرة أخرى.'
  };

  const currentLanguage = () => {
    try { return localStorage.getItem('app-lang') || 'tn'; }
    catch (_) { return 'tn'; }
  };

  function showOAuthError() {
    const url = new URL(window.location.href);
    if (url.searchParams.get('auth') !== 'google_failed') return;
    url.searchParams.delete('auth');
    window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
    window.setTimeout(() => {
      const lang = currentLanguage();
      if (typeof window.showToast === 'function') {
        window.showToast(ERRORS[lang] || ERRORS.tn, 'danger');
      } else {
        console.error(ERRORS[lang] || ERRORS.tn);
      }
    }, 900);
  }

  function mountGoogleButton() {
    const form = document.getElementById('login-form');
    if (!form || document.getElementById('google-login-btn')) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'google-auth-wrap';
    wrapper.innerHTML = `
      <button type="button" id="google-login-btn" class="google-auth-button" aria-label="Continue with Google">
        <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/>
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.5-4.1 7-10.2 7-17.6z"/>
          <path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/>
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
        </svg>
        <span id="google-login-label"></span>
      </button>`;
    form.insertAdjacentElement('afterend', wrapper);

    const button = wrapper.querySelector('#google-login-btn');
    const label = wrapper.querySelector('#google-login-label');
    const paintLabel = () => { label.textContent = LABELS[currentLanguage()] || LABELS.tn; };
    paintLabel();
    window.addEventListener('storage', event => {
      if (event.key === 'app-lang') paintLabel();
    });
    document.addEventListener('app:languagechange', paintLabel);

    button.addEventListener('click', async () => {
      if (button.disabled) return;
      if (typeof appwriteAccount === 'undefined' || typeof appwriteAccount.createOAuth2Session !== 'function') {
        const lang = currentLanguage();
        if (typeof window.showToast === 'function') window.showToast(ERRORS[lang] || ERRORS.tn, 'danger');
        return;
      }

      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      // Return to the exact host where the user started OAuth (custom domain or Vercel alias).
      const cleanReturnUrl = new URL(window.location.origin + window.location.pathname);
      cleanReturnUrl.searchParams.delete('auth');
      cleanReturnUrl.searchParams.delete('flow');
      const successUrl = cleanReturnUrl.origin + cleanReturnUrl.pathname + cleanReturnUrl.search + cleanReturnUrl.hash;
      const failureUrl = new URL(successUrl);
      failureUrl.searchParams.set('auth', 'google_failed');

      try {
        await appwriteAccount.createOAuth2Session('google', successUrl, failureUrl.toString());
      } catch (error) {
        console.error('Appwrite Google OAuth initialization failed:', error);
        button.disabled = false;
        button.removeAttribute('aria-busy');
        const lang = currentLanguage();
        if (typeof window.showToast === 'function') {
          window.showToast(ERRORS[lang] || ERRORS.tn, 'danger');
        }
      }
    });
  }

  function init() {
    showOAuthError();
    mountGoogleButton();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
