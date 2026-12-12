import React, { useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { changeRecoveredPassword, recoveryLanguage, verifyRecovery, watchRecoveryExpiry } from '../utils/passwordRecovery';
import paths from '../seo/sitePaths';
import copy from './passwordResetCopy.json';
import './passwordReset.css';

export default function ResetPasswordPage() {
  const { i18n } = useTranslation();
  const lang = recoveryLanguage || paths.language(i18n.language);
  const t = i18n.getFixedT(lang);
  const words = copy[lang];
  const [status, setStatus] = useState('checking');
  const [error, setError] = useState('');
  const submitting = useRef(false);

  useEffect(() => {
    if (status !== 'checking') return;
    let active = true;
    verifyRecovery().then(result => { if (active) setStatus(result); });
    return () => { active = false; };
  }, [status]);

  useEffect(() => {
    if (status === 'ready') return watchRecoveryExpiry(() => setStatus('invalid'));
  }, [status]);

  async function save(event) {
    event.preventDefault();
    if (submitting.current || status !== 'ready') return;
    const { password, confirmPassword } = event.currentTarget.elements;
    if (password.value.length < 6) return setError(t('auth.signup.passwordMin'));
    if (password.value !== confirmPassword.value) {
      confirmPassword.focus();
      return setError(words.mismatch);
    }
    submitting.current = true;
    setError('');
    setStatus('saving');
    const result = await changeRecoveredPassword(password.value);
    submitting.current = false;
    if (result === 'done' || result === 'invalid') {
      setStatus(result);
    } else {
      setError(result === 'different' ? words.different : t('auth.common.temporaryError'));
      setStatus('ready');
    }
  }

  const saving = status === 'saving';
  return (
    <main className="password-reset" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <Helmet>
        <html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} />
        <title>{`${words.save} | OnePickGame`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Helmet>
      <a href={paths.siteHome(lang)} className="password-reset-brand">One Pick Game</a>
      <h1>{words.save}</h1>
      {status === 'checking' && <p role="status">{t('loading', '…')}</p>}
      {status === 'retry' && <>
        <p role="alert">{t('auth.common.temporaryError')}</p>
        <button onClick={() => setStatus('checking')}>{t('retry', '↻')}</button>
      </>}
      {status === 'invalid' && <>
        <p role="alert">{words.invalid}</p>
        <a className="password-reset-action" href={`/${lang}/find-pw`}>{t('auth.findPw.submit')}</a>
      </>}
      {(status === 'ready' || saving) &&
        <form onSubmit={save}>
          <label>{words.password}
            <input name="password" type="password" autoComplete="new-password" required
              aria-describedby="reset-hint" disabled={saving} />
          </label>
          <small id="reset-hint">{t('auth.signup.passwordMin')}</small>
          <label>{words.confirm}
            <input name="confirmPassword" type="password" autoComplete="new-password" required disabled={saving} />
          </label>
          {error && <p role="alert">{error}</p>}
          <button type="submit" disabled={saving}>{saving ? '…' : words.save}</button>
        </form>}
      {status === 'done' && <p role="status">{words.done}</p>}
      {status !== 'checking' && !saving &&
        <a href={`/${lang}/login`} className={status === 'done' ? 'password-reset-action' : ''}>
          {t('auth.common.backToLogin')}
        </a>}
    </main>
  );
}
