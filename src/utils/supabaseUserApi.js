import { supabase } from './supabaseClient';

// Signup may require email confirmation. In that case there is no session
// yet, and the returned user may even be an obfuscated duplicate. Never
// write a profile for a signup response: the signed-in listener owns that.
export async function signupUser(email, password) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(), password,
  });
  if (error) return { error };
  if (!data?.user) return { error: { code: 'signup_failed' } };
  return { user: data.user };
}

// (참고) Supabase Edge Function 호출로 회원탈퇴(서버리스)
// 실제 도메인은 본인 프로젝트에 맞게 변경 필요
export async function deleteUser(userId) {
  const response = await fetch(
    'https://YOURPROJECT.functions.supabase.co/delete-user',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId })
    }
  );
  if (!response.ok) throw new Error('회원탈퇴 실패');
  return await response.json();
}
