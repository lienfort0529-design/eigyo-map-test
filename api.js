// 地図の画面（google.script.run の書き方のまま）を、新しいサーバーにつなぐ。返す形は今の mPins・mData・mVisits と同じ
let UID = '';
try { UID = JSON.parse(localStorage.getItem('sv_auth')).user.id; } catch (e) {}
if (!UID || localStorage.getItem('sv_pw')) location.replace('login.html');
const within = (ms, p) => Promise.race([p, new Promise((_, ng) => setTimeout(() => ng(new Error('timeout')), ms))]);

// 国土地理院に、場所の町丁目までの住所を聞く。取れない時は空
let MUNI = null;
async function gsiAddress(lat, lng) {
  try {
    MUNI = MUNI || await fetch('muni.json').then(r => r.json());
    const r = (await within(3000, fetch(`https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress?lat=${lat}&lon=${lng}`).then(x => x.json()))).results;
    return r ? (MUNI[String(Number(r.muniCd))] || '') + (r.lv01Nm === '－' ? '' : r.lv01Nm || '') : '';
  } catch (e) { return ''; }
}
// 写真は非公開の置き場へ先に入れる。送り直しで「もうある」なら、入っているのでそのまま進む
async function putPhoto(a) {
  if (!a.photo) return '';
  const path = UID + '/' + a.id + '.jpg', bytes = Uint8Array.from(atob(a.photo), c => c.charCodeAt(0));
  const { error } = await sb.storage.from('photos').upload(path, new Blob([bytes], { type: 'image/jpeg' }), { contentType: 'image/jpeg' });
  if (error && !(String(error.statusCode) === '409' || /exists|duplicate/i.test(error.message))) throw error;
  return path;
}
async function record(a) {
  const [photo, address] = await Promise.all([putPhoto(a), a.pinId ? '' : gsiAddress(a.lat, a.lng)]);
  const v = Object.assign({}, a, { photo, address }); delete v.name; delete v.photoKey; return v; // 名前はサーバーが決める
}
const API = {
  mConfig: () => rpc('m_config'),
  mPins: keys => rpc('m_pins', { keys }),
  mPing: (me, pos, since) => rpc('m_ping', { pos, since }),
  mClock: (me, is_on, pos) => rpc('m_clock', { is_on, pos }),
  mAddPin: async (a, me, since) => rpc('m_add_pin', { p: await record(a), since }),
  mAddVisit: async (a, me, since) => rpc('m_add_visit', { v: await record(a), since }),
  mDeletePin: (a, me, since) => rpc('m_delete_pin', { pin_id: a.id, since }),
  mVisits: async id => {
    const l = await rpc('m_visits', { pin_id: id }), ps = l.map(v => v.photo).filter(Boolean);
    if (!ps.length) return l;
    const { data } = await sb.storage.from('photos').createSignedUrls(ps, 3600); // 1時間だけ見られるリンク
    const m = Object.fromEntries((data || []).map(x => [x.path, x.signedUrl]));
    return l.map(v => Object.assign(v, { photoUrl: m[v.photo] || '' }));
  },
  mSetAddress: async p => { const a = await gsiAddress(p.lat, p.lng); if (a) await rpc('m_set_address', { pin_id: p.id, address: a }); return a; },
  mFindCust: q => rpc('m_find_cust', { q }),
  // 地名・住所は国土地理院（探した言葉が外へ出るので、お客様名で見つからない時だけ使う）
  mSearch: async q => {
    const g = await within(8000, fetch('https://msearch.gsi.go.jp/address-search/AddressSearch?q=' + encodeURIComponent(q)).then(r => r.json())).catch(() => []);
    return { results: (g || []).slice(0, 15).map(x => ({ name: x.properties.title, sub: '国土地理院', lat: x.geometry.coordinates[1], lng: x.geometry.coordinates[0] })) };
  } };
// 同じスマホで別の人がログインし直していたら、前の人の画面からは何も送らず、開き直す
let again = () => location.reload();
window.addEventListener('pageshow', e => { if (e.persisted) again(); });
const run = async (fn, ...a) => {
  try {
    const { data } = await sb.auth.getSession();
    if (data.session && data.session.user.id !== UID) { again(); throw new Error('ログインした人が変わりました。画面を開き直します'); }
    return await API[fn](...a);
  } catch (e) {
    const m = ja(e);
    if (m === '使えない人です') { ['sv_mPins', 'sv_cfg'].forEach(k => localStorage.removeItem(k)); window.dispatchEvent(new Event('sv-stopped')); } // 止めた人のスマホに、覚えたピンを残さない
    throw new Error(m);
  }
};
