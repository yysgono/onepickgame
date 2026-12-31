// The SEO content stays in the document until React replaces the root.
// A failed or disabled JavaScript load reveals the same content again.
function preloadHead(){
 return `<style>
/* Contain the preview's top margin so it cannot move the document body. */
html.seo-preloading #root .seo-preload-content{visibility:hidden;display:flow-root}
#root .seo-preload-overlay{display:none}
html.seo-preloading #root .seo-preload-overlay{display:flex;position:fixed;inset:0;z-index:9999;align-items:center;justify-content:center;background:#fff;color:#34235b;font:600 16px/1.5 system-ui,sans-serif}
.seo-preload-card{display:flex;align-items:center;gap:16px;padding:22px 26px;border:1px solid #e3d6fa;border-radius:16px;box-shadow:0 10px 35px #5425a312}
.seo-preload-spinner{width:30px;height:30px;flex:none;border:3px solid #e7dafa;border-top-color:#7139ce;border-radius:50%;animation:seo-preload-spin .8s linear infinite}
@keyframes seo-preload-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.seo-preload-spinner{animation:none;border-color:#7139ce;border-right-color:transparent}}
</style><script>document.documentElement.classList.add('seo-preloading');setTimeout(function(){document.documentElement.classList.remove('seo-preloading')},12000)</script>`;
}
function preloadBody(content,lang){
 const label=lang==='ko'?'불러오는 중':'Loading';
 return `<div class="seo-preload-overlay" role="status" aria-label="${label}"><div class="seo-preload-card"><span class="seo-preload-spinner" aria-hidden="true"></span><span>${label}</span></div></div><div class="seo-preload-content">${content}</div>`;
}
module.exports={preloadHead,preloadBody};
