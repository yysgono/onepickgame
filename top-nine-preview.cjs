// Critical styles live in the template response because the editor CSS is lazy.
// Scope everything to the transient article, including when route CSS arrives early.
const style = `<style id="tn-first-style">
.tn-first,.tn-first *{box-sizing:border-box}
.tn-first{max-width:1440px;margin:auto;padding:38px 24px 64px;text-align:center;overflow-wrap:anywhere;color:#28203a;font:16px/1.5 Pretendard,"Noto Sans","Apple SD Gothic Neo","Malgun Gothic",Arial,sans-serif}
.tn-first .tn-shell{margin:-38px -24px 38px;height:370px;border-bottom:1px solid #dce1ec;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding-bottom:56px}
.tn-first .tn-bar{width:100%;display:grid;grid-template-columns:1fr 2.2fr 1fr;align-items:center;border-bottom:1px solid #edf0f6;padding:0 24px;gap:16px;min-height:138px}
.tn-first .tn-brand{display:flex;align-items:center;gap:8px;font-weight:900;font-style:italic;font-size:clamp(18px,1.85vw,30px);letter-spacing:-.035em;color:#111;white-space:nowrap}
.tn-first .tn-brand:before{content:"";width:76px;height:76px;border-radius:50%;background:center/cover no-repeat url(/ui/onepick-logo-v78.webp)}
.tn-first .tn-tabs{display:grid;grid-template-columns:repeat(5,1fr);height:100%}
.tn-first .tn-tabs i{display:grid;place-content:center;justify-items:center;gap:10px;border-inline-start:1px solid #edf0f6}
.tn-first .tn-tabs i:before,.tn-first .tn-tabs i:after,.tn-first .tn-tools:before,.tn-first .tn-tools:after,.tn-first .tn-menu{content:"";border-radius:8px;background:#edf0f6}
.tn-first .tn-tabs i:before{width:28px;height:28px}
.tn-first .tn-tabs i:after{width:clamp(40px,6vw,80px);height:12px}
.tn-first .tn-tabs i:nth-child(4){background:#7139ce}
.tn-first .tn-tabs i:nth-child(4):before,.tn-first .tn-tabs i:nth-child(4):after{background:#ffffffaa}
.tn-first .tn-tools{display:grid;gap:8px}
.tn-first .tn-tools:before,.tn-first .tn-tools:after{height:44px}
.tn-first .tn-menu{width:min(85%,430px);height:12px;background:repeating-linear-gradient(90deg,#edf0f6 0 17%,transparent 17% 20%)}
@media(max-width:1200px){
.tn-first .tn-bar{grid-template-columns:1fr 1fr;padding:10px 12px 0;gap:8px}
.tn-first .tn-tabs{grid-column:1/-1;grid-row:2;height:82px;margin:0 -12px}
.tn-first .tn-brand:before{width:56px;height:56px}
}
@media(max-width:767px){.tn-first .tn-shell{height:301px;padding-bottom:18px}.tn-first .tn-menu{display:none}.tn-first .tn-shell .tn-wait{margin:0;padding:5px 14px;font-size:14px}}
@media(max-width:700px){.tn-first .tn-shell{margin:-20px -12px 20px}}
@media(max-width:600px){
.tn-first .tn-bar{grid-template-columns:1fr}
.tn-first .tn-brand:before{width:40px;height:40px}
.tn-first .tn-tabs{grid-row:3}
}
.tn-first a{color:#5542b8;text-underline-offset:3px}
.tn-first header{padding:16px 10px}.tn-first header a{font-weight:700}
.tn-first svg{display:block;margin:10px auto 6px}
.tn-first h1{font-size:30px;line-height:1.25;margin:12px 0}
.tn-first header p{color:#6b587e;max-width:900px;line-height:1.9;margin:12px auto 0}
.tn-first .tn-wait{display:inline-flex;align-items:center;gap:10px;color:#6231b1;font-weight:600;margin:12px auto;padding:10px 20px;border-radius:24px;background:#f6f1ff}
.tn-first .tn-wait:before{content:"";width:14px;height:14px;border:2px solid #d7c6f6;border-top-color:#7139ce;border-radius:50%}
@media(prefers-reduced-motion:no-preference){.tn-first .tn-wait:before{animation:tn-wait-turn 1s linear infinite}}
@keyframes tn-wait-turn{to{transform:rotate(360deg)}}
.tn-first dl,.tn-first ul{display:grid;gap:16px;max-width:900px;margin:24px auto;padding:0;list-style:none}
.tn-first dl{grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}
.tn-first dl>div{padding:22px 16px;border-radius:18px;background:#f6f1ff;border:1px solid #dfd1f7;align-content:center;min-height:150px}
.tn-first dt{font-size:24px;font-weight:800;color:#5425a3;line-height:1.3}
.tn-first dd{font-size:15px;color:#51435f;line-height:1.6;margin:10px 0 0}
.tn-first ul{grid-template-columns:repeat(6,minmax(0,1fr))}
.tn-first li{min-width:0;overflow:hidden;font-weight:600;font-size:14px;border-radius:12px;border:1px solid #dfd5ef;padding:0 0 8px}
.tn-first li>img{display:block;width:100%;height:auto;aspect-ratio:4/5;object-fit:cover;object-position:center 25%;background:#f6f2fb;margin:0 auto 8px}
.tn-first .td-card,.tn-first .td-card-media{display:block;max-width:100%}
.tn-first .td-card-media img{max-width:100%;height:auto}
.tn-first .td-collage-ssr{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
.tn-first .td-card-rail{grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr))}
@media(max-width:900px){.tn-first ul{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:700px){.tn-first{padding:20px 12px 48px}.tn-first ul{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}}
@media(max-width:600px){.tn-first h1{font-size:26px}.tn-first dl{gap:10px}.tn-first dl>div{padding:16px 10px;border-radius:14px;min-height:100px}.tn-first dt{font-size:20px}.tn-first dd{font-size:14px}}
</style><noscript><style>.tn-first .tn-shell{display:none}</style></noscript>`;

const icon = '<svg width="52" height="52" viewBox="0 0 48 48" aria-hidden="true"><path fill="#a34eac" d="M17 17h14v14H17z"/><path fill="none" stroke="#28222d" stroke-width="2" d="M3 3H45V45H3ZM17 3V45M31 3V45M3 17H45M3 31H45"/></svg>';
function shell(loading){
  return '<div class="tn-shell"><div class="tn-bar" aria-hidden="true"><div class="tn-brand" dir="ltr">One Pick Game</div>'+
    '<div class="tn-tabs"><i></i><i></i><i></i><i></i><i></i></div><div class="tn-tools"></div></div>'+
    '<div class="tn-menu" aria-hidden="true"></div><div class="tn-wait" role="status">'+loading+'</div></div>';
}
module.exports = {style, icon, shell};
