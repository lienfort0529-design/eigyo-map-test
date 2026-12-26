// ログインとサーバーの呼び出し。スマホに残す名前は全部 sv_ で始める（今のマップと混ざらないように）
const $ = id => document.getElementById(id);
const sb = SV.key && supabase.createClient(SV.url, SV.key, { auth: { storageKey: 'sv_auth', detectSessionInUrl: false } });
const JA = [[/jwt|session|not authenticated|unauthorized|permission denied for function/i, 'ログインし直してください'], // 「JWT expired」がリンク切れと言われないように、先に見る
  [/invalid login credentials/i, 'メールアドレスかパスワードが違います'], [/expired|invalid.*(token|link|otp)|otp_/i, 'このリンクは使えません。使い終わったか、期限が切れています。管理者に新しいリンクをもらってください'],
  [/different from the old/i, '前と違うパスワードにしてください'], [/weak|at least|password should/i, 'パスワードが簡単すぎます。長くするか、文字と数字を混ぜてください'],
  [/rate limit|too many/i, '回数が多すぎます。しばらく待ってからやり直してください'],
  [/fetch|network|load failed|timeout/i, '電波が届きません。つながる所でもう一度押してください']];
function ja(e) {
  const m = String(e && (e.message || e) || '');
  if (/[ぁ-んァ-ヶ一-龠]/.test(m)) return m;
  const h = JA.find(x => x[0].test(m)); return h ? h[1] : 'うまくいきませんでした。もう一度押してください';
}
async function rpc(name, args) { const { data, error } = await sb.rpc(name, args); if (error) throw error; return data; }
// ボタンを押している間は2回押せないようにし、失敗は out に日本語で出す
async function press(btn, out, f) {
  if (btn.disabled) return; btn.disabled = true; out.textContent = '';
  try { await f(); } catch (e) { out.textContent = ja(e); out.className = 'err'; } finally { btn.disabled = false; }
}
// 画面をスマホに覚えさせる（sw.js）。新しい版は裏で取り、次に開いた時に替わる。このMacで直している間（8773）は使わない
if ('serviceWorker' in navigator && location.port !== '8773') window.addEventListener('load', () => {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch(() => {}); // 使えないスマホでは、今までどおりネットから開く
});
