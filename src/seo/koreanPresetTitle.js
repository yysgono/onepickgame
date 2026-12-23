// Public Korean preset labels only. Keep creator titles, translations and other languages intact.
// Each row pairs a subject with a commonly used name, not a substring search
// (notably 롤 must never match 브롤스타즈). Use at most one pair per title.
const subjects = [
  ['리그 오브 레전드','롤'], ['브롤스타즈','브롤'], ['냥코대전쟁','냥코'],
  ['치이카와','먼작귀'], ['동물의 숲','동숲'], ['마인크래프트','마크'],
  ['블루 아카이브','블아'], ['젠레스 존 제로','젠존제'], ['쿠키런 킹덤','쿠킹덤'],
  ['나의 히어로 아카데미아','나히아'], ['귀멸의 칼날','귀칼'],
  ['여자 아이돌','여돌'], ['남자 아이돌','남돌'], ['한국 힙합','국힙'],
  ['외국 힙합','외힙'], ['무한도전','무도'], ['나는 솔로','나솔'],
  ['미국 드라마','미드'], ['일본 드라마','일드'], ['영국 드라마','영드'],
  ['로맨스 판타지','로판'], ['던전앤파이터','던파'], ['로스트아크','로아'],
  ['오버워치','옵치'], ['메이플스토리','메이플'], ['배틀그라운드','배그'],
  ['우마무스메','말딸'], ['스타크래프트 2','스타2'], ['스타크래프트 1','스타1'],
  ['로블록스','로블'], ['세븐나이츠 리버스','세나 리버스']
];
const word = term => new RegExp('(?:^|[^가-힣A-Za-z0-9])('+term+')(?=$|[^가-힣A-Za-z0-9])');
const pairs = subjects.map(([full,short])=>({full,short,longForm:word(full),shortForm:word(short)}));

function koreanPresetTitle(title) {
  const text=title.replace(/\s+/g,' ').trim();
  // Never infer a subject from an ambiguous abbreviation such as 미드 or 마크.
  for (const {full,short,longForm,shortForm} of pairs) {
    if (!longForm.test(text)) continue;
    if (shortForm.test(text)) return text;
    const expanded=text.replace(longForm,match=>match.replace(full,full+'('+short+')'));
    return expanded.length<=48 ? expanded : text;
  }
  if (word('롤').test(text) && /챔피언|프로팀|프로게이머|스트리머/.test(text)) return text+' – 리그 오브 레전드';
  if (word('로판').test(text) && /웹툰/.test(text)) return text+' – 로맨스 판타지';
  return text;
}
module.exports={koreanPresetTitle};
