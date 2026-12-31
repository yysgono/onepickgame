// Shared by the server's first paint and the React route fallback.
// Keep this module DOM-free. No page or user data belongs in the stylesheet.
const labels = {
  ko:'월드컵 준비 중', en:'Preparing your bracket', ja:'対戦の準備中', zh:'正在准备对决',
  es:'Preparando el torneo', fr:'Préparation du tournoi', vi:'Đang chuẩn bị giải đấu',
  de:'Turnier wird vorbereitet', ru:'Подготовка турнира', id:'Menyiapkan turnamen',
  pt:'Preparando o torneio', hi:'टूर्नामेंट तैयार हो रहा है', tr:'Turnuva hazırlanıyor',
  th:'กำลังเตรียมการแข่งขัน', ar:'جارٍ تجهيز البطولة', bn:'টুর্নামেন্ট প্রস্তুত হচ্ছে',
  it:'Preparazione del torneo', pl:'Przygotowywanie turnieju', nl:'Toernooi voorbereiden',
  cs:'Příprava turnaje'
};
function roundLabel(lang) {
  return labels[String(lang).split('-')[0]] || labels.en;
}

const cup = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 88">' +
  '<g fill="none" stroke-linecap="round" stroke-linejoin="round">' +
  '<path stroke="#c1b4fc" stroke-width="2" d="M12 27h31v17h28M12 61h31V44M228 27h-31v17h-28m59 17h-31V44"/>' +
  '<path stroke="#8972ed" stroke-width="7" d="M8 27h16m192 34h16"/>' +
  '<path stroke="#d4cafa" stroke-width="7" d="M8 61h16m192-34h16"/>' +
  '<circle cx="120" cy="44" r="41" fill="#ede9ff"/><circle cx="120" cy="44" r="33" fill="#6745d8"/>' +
  '<path stroke="white" stroke-width="3" d="M108 33h-6q0 13 10 13m20-13h6q0 13-10 13m-8 5v7m-7 1h14"/>' +
  '<path fill="#ffdb77" d="M108 29h24q0 23-12 23t-12-23Z"/>' +
  '<path stroke="#ffb938" stroke-width="2.5" d="M71 11v8m-4-4h8m96 52v7m-3.5-3.5h7"/></g></svg>';

// Decorative only. No links or duplicate headings while the mobile header mounts.
const mobileHeader = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 302" preserveAspectRatio="none">' +
  '<g fill="#eff1f6"><circle cx="113" cy="29" r="19"/><rect x="142" y="21" width="150" height="16" rx="8"/>' +
  '<rect x="12" y="58" width="366" height="49" rx="9" fill="#f5f2ff"/><rect x="12" y="115" width="366" height="44" rx="9"/>' +
  '<path fill="#fff1e6" d="M0 167h78v82H0z"/>' +
  '<path stroke="#e1e5ed" d="M0 167h390M0 249h390M0 301h390"/>' +
  '<path stroke="#e8ebf2" stroke-width="12" stroke-linecap="round" stroke-dasharray="42 36" d="M18 226h360M18 275h360"/>' +
  [39,117,195,273,351].map(x => '<circle cx="'+x+'" cy="193" r="12"/>').join('') + '</g></svg>';

const roundCss = `
#root .op-round {
  box-sizing:border-box; width:100%; max-width:1060px; margin:0 auto;
  padding:clamp(24px,7vh,80px) 16px 32px; min-height:100vh; min-height:100svh;
  color:#221e3b; text-align:center; overflow-wrap:anywhere;
  font: 400 16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;
}
#root .op-round .op-card {
  box-sizing:border-box; max-width:820px; margin:auto;
  padding:clamp(32px,5vw,56px) clamp(18px,5vw,56px);
  border:1px solid #ded7fb; border-radius:24px;
  background:radial-gradient(ellipse at top,#eeeaff,transparent 65%),#fff;
  box-shadow:0 12px 38px #39258a0d;
}
#root .op-round .op-card:before {
  content:""; display:block; height:88px; margin:0 auto 20px;
  background:center / contain no-repeat url("data:image/svg+xml,${encodeURIComponent(cup)}");
}
#root .op-round h1 {
  color:#221e3b; margin:0 auto; font:800 clamp(21px,3.4vw,30px)/1.38 system-ui,sans-serif;
  letter-spacing:-.025em; text-wrap:balance; word-break:keep-all; overflow-wrap:anywhere;
}
#root .op-round .op-status {margin:20px auto 0;color:#6041bd;font-size:14px;font-weight:700}
#root .op-round .op-track {display:block;width:min(200px,85%);height:5px;overflow:hidden;margin:12px auto 0;border-radius:8px;background:#ede8fc}
#root .op-round .op-track:after {
  content:""; display:block; width:45%; height:100%; border-radius:inherit;
  background:linear-gradient(90deg,#a28af9,#6341d6); animation:op-slide 1.15s ease-in-out infinite alternate;
}
@keyframes op-slide {from{transform:translateX(0)}to{transform:translateX(122%)}}
#root .op-round .op-desc {max-width:590px;margin:24px auto 0;color:#57546c;font-size:15px;line-height:1.7;text-wrap:pretty}
#root .op-round .op-more {text-align:start;max-width:760px;margin:24px auto}
#root .op-round .op-more a {color:#5737aa}
#root .op-round .op-more li {margin-block:6px}
#root .op-round[data-static] .op-status {display:none}
@media(max-width:540px){
  #root .op-round {padding:20px 12px}
  #root .op-round .op-card {border-radius:18px}
  #root .op-round .op-card:before {height:70px}
  #root .op-round .op-desc {font-size:14px}
}
/* With the header mounted, keep the heading on the same baseline as the live
   panel across the data loader and the lazy route boundary. Leave the space
   below the preview for the round picker so the footer stays off screen. */
#root .main-content-outer .op-round {
  max-width:1060px; padding:0; min-height:100vh; min-height:100svh;
}
#root .main-content-outer .op-round .op-card {
  max-width:none; padding:79px 38px 32px; border-radius:23px;
}
#root .main-content-outer .op-round .op-card:before {display:none}
#root .main-content-outer .op-round h1 {
  max-width:850px; padding:18px 0 20px; border-bottom:2px solid #ded8ef;
  font:900 33px/1.18 'Pretendard','Noto Sans','Apple SD Gothic Neo','Malgun Gothic',Arial,sans-serif;
  letter-spacing:-1.2px; word-break:break-all; text-wrap:wrap; white-space:pre-line;
}
@media(min-width:1300px) {
  #root .main-content-outer .op-round {width:calc(100% - 360px)}
}
@media(max-width:699px) {
  #root .main-content-outer .op-round .op-card {border:0; border-radius:0; padding:83px 12px 24px}
  #root .main-content-outer .op-round h1 {font-size:25px; padding:12px 0 20px}
}
/* Reserve the header and affiliate band before React mounts. The existing
   trophy occupies that space until the real navigation is available. */
@media(min-width:601px) and (scripting:enabled){
  #root #seo-content.op-round {
    --op-nav:202px; --op-banner:168px;
    position:relative; padding:calc(var(--op-nav) + var(--op-banner)) 0 24px;
  }
  #root #seo-content.op-round .op-card {max-width:none; padding:79px 38px 32px}
  #root #seo-content.op-round .op-card:before {position:absolute; inset:calc((var(--op-nav) + var(--op-banner)) / 2 - 44px) 0 auto}
  #root #seo-content.op-round h1 {
    max-width:850px; padding:18px 0 20px; border-bottom:2px solid #ded8ef;
    font:900 33px/1.18 'Pretendard','Noto Sans','Apple SD Gothic Neo','Malgun Gothic',Arial,sans-serif;
    letter-spacing:-1.2px; word-break:break-all; text-wrap:wrap; white-space:pre-line;
  }
  @media(min-width:1300px) { #root #seo-content.op-round {width:calc(100% - 360px)} }
  @media(max-width:1200px) { #root #seo-content.op-round {--op-nav:317px} }
  @media(max-width:1100px) { #root #seo-content.op-round {--op-nav:283px} }
  @media(max-width:880px) { #root #seo-content.op-round {--op-nav:313px} }
  @media(max-width:767px) { #root #seo-content.op-round {--op-banner:0px} }
  @media(max-width:699px) {
    #root #seo-content.op-round .op-card {border:0; border-radius:0; padding:83px 12px 24px}
    #root #seo-content.op-round h1 {font-size:25px; padding:12px 0 20px}
  }
}
/* Match the mounted header and round panel. Keep the same geometry even
   if the 10s fallback switches back to the static candidate list. */
@media(max-width:600px) and (scripting:enabled){
  #root #seo-content.op-round {
    --op-mobile-header:302px;
    padding:0 0 24px;
  }
  #root #seo-content.op-round:before {
    content:""; display:block; height:var(--op-mobile-header);
    background:center / 100% 100% no-repeat url("data:image/svg+xml,${encodeURIComponent(mobileHeader)}");
  }
  #root #seo-content.op-round .op-card,
  #root .main-content-outer .op-round .op-card {
    padding:16px 12px 24px; border:1px solid transparent; border-radius:0;
  }
  #root #seo-content.op-round .op-card:before,
  #root .main-content-outer .op-round .op-card:before {display:block; height:50px; margin:0 auto 16px}
  #root #seo-content.op-round .op-more {padding:0 12px}
  #root #seo-content.op-round[data-static] .op-status {display:block; visibility:hidden}
  #root #seo-content.op-round h1,
  #root .main-content-outer .op-round h1 {
    font:900 25px/1.18 'Pretendard','Noto Sans','Apple SD Gothic Neo','Malgun Gothic',Arial,sans-serif;
    padding:12px 0 20px; border-bottom:2px solid #ded8ef; letter-spacing:-1.2px;
    word-break:break-all; text-wrap:wrap; white-space:pre-line;
  }
}
@media(prefers-reduced-motion:reduce){
  #root .op-round .op-track:after {animation:none;margin:auto}
}
`;
module.exports = { roundCss, roundLabel };
