import React, { useState } from 'react';
import { supabase } from '../utils/supabaseClient';
import sitePaths from '../seo/sitePaths';
import messages from '../locales/verifiedVotes.json';

// NAVER's ID token has no email. Let the member opt in to an Auth confirmation.
// Never accept an editable profile field as proof of mailbox ownership.
const canAddEmail = user => Boolean(user?.id && !user.email &&
  user.identities?.some(i => i.provider === 'custom:naver'));

export default function VoteEmail({ user, lang, label, inputStyle, buttonStyle }) {
  const [status, setStatus] = useState('idle');
  const copy = messages[lang] || messages.en;
  if (!canAddEmail(user)) return null;

  async function verify(event) {
    event.preventDefault();
    if (status === 'sending' || status === 'sent') return;
    const email = event.currentTarget.elements.email.value.trim().toLowerCase();
    setStatus('sending');
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error || data?.user?.id !== user.id || !canAddEmail(data.user)) throw Error('Account changed');
      const result = await supabase.auth.updateUser({email}, {
        emailRedirectTo: window.location.origin + sitePaths.siteHome(lang)
      });
      setStatus(result.error ? 'error' : 'sent');
    } catch {
      setStatus('error');
    }
  }

  return <form onSubmit={verify} style={{marginBottom:16}}>
    <p style={{fontSize:14,lineHeight:1.5}}>{copy.rule}</p>
    {status === 'sent' ? <p role="status">{copy.sent}</p> : <>
      <input style={{...inputStyle,width:'100%',boxSizing:'border-box'}} type="email" name="email"
        autoComplete="email" aria-label={label} placeholder={label} required maxLength={254} />
      <button type="submit" disabled={status === 'sending'} style={{...buttonStyle,height:'auto',whiteSpace:'normal'}}>
        {status === 'sending' ? '…' : copy.verify}
      </button>
      {status === 'error' && <p role="alert">{copy.error}</p>}
    </>}
  </form>;
}
