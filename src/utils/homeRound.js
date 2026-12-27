const copy = require('../components/worldcup/worldcupFlowCopy.json');
const round = {
  ko:'16강', en:'Round of 16', ja:'ベスト16', zh:'16强', es:'octavos de final',
  fr:'huitièmes de finale', vi:'vòng 16', de:'Achtelfinale', ru:'1/8 финала',
  id:'babak 16 besar', pt:'oitavas de final', hi:'16 का दौर', tr:"16'lı tur",
  th:'รอบ 16', ar:'دور الـ16', bn:'১৬ জনের রাউন্ড', it:'ottavi di finale',
  pl:'1/8 finału', nl:'achtste finale', cs:'osmifinále'
};

// Only preselect the default when the listing can support it. The regular
// card and the adjacent choice link always retain the public entry URL.
function quickRound(row, lang) {
  const id = String(row.href || '').split('/').pop();
  if (!round[lang] || !(Number(row.candidateCount) >= 16) ||
      row.href !== '/' + lang + '/select-round/' + id ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return null;
  return {id, href:'/' + lang + '/match/' + id + '/16#quick',
    start:lang==='ko'?'16강 바로 시작':copy[lang].startRound.replace('{round}',round[lang]),
    choose:lang==='ko'?'다른 라운드 고르기':copy[lang].chooseRound};
}
function supportsQuickRound(candidates) {
  if (!Array.isArray(candidates)) return false;
  const unique = new Set();
  for (const item of candidates) {
    if (item?.id != null) unique.add(String(item.id));
    if (unique.size >= 16) return true;
  }
  return false;
}
function resetRoundSession(id, count) {
  try {
    sessionStorage.removeItem('match-state:' + id + ':' + count);
    sessionStorage.removeItem('match-language-switch:' + id + ':' + count);
  } catch { /* Storage restrictions must not stop a new game. */ }
}
module.exports = {quickRound, supportsQuickRound, resetRoundSession};
