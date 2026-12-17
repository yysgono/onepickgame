// Localize only the site-name suffix; never rewrite a creator's title.
function brandName(language, fallback='OnePickGame') {
 return String(language||'en').toLowerCase().split(/[-_]/)[0]==='ko'?'원픽게임':fallback;
}
function localizeTitle(value,language) {
 const title=String(value||'');
 if(brandName(language)!=='원픽게임')return title;
 if(/^one\s*pick\s*game$/i.test(title.trim()))return '원픽게임';
 return title.replace(/([|｜–—-]\s*)one\s*pick\s*game\s*$/i,'$1원픽게임');
}
// Prefer the complete subject over a repeated game label or site suffix.
function detailTitle(subject, brand, label = '') {
 const name = String(subject || '').trim();
 const full = [name, label, brand].filter(Boolean).join(' | ');
 if (Array.from(full).length <= 70 || !name) return full;
 const branded = name + ' | ' + brand;
 if (Array.from(branded).length <= 70) return branded;
 if (Array.from(name).length <= 70) return name;
 const prefix = Array.from(name).slice(0, 69).join('');
 const boundary = prefix.lastIndexOf(' ');
 return (boundary >= 50 ? prefix.slice(0,boundary) : prefix).trimEnd() + '…';
}
function siteMetadata(origin, language) {
 const name = brandName(language);
 return {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name,
  alternateName: ['원픽게임', 'OnePickGame', 'One Pick Game'].filter(label => label !== name),
  url: origin + '/',
  inLanguage: language,
 };
}
module.exports={detailTitle,brandName,localizeTitle,siteMetadata};
