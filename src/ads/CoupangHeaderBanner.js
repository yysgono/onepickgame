import React,{useEffect,useState} from 'react';
import './CoupangHeaderBanner.css';
import {eligibleBrowser} from '../utils/engagedView';
import amazonCopy from './amazonBannerCopy.json';
export const AMAZON_URL='https://www.amazon.com/?tag=onepickgamegl-20';
const COUNTRY_CACHE_KEY='onepick-visitor-country-v1';
const COUNTRY_CACHE_TTL=30*60*1000;
const validCountry=value=>typeof value==='string'&&/^[A-Z]{2}$/.test(value);
function cachedLocation(){
 try{
  const value=JSON.parse(window.sessionStorage.getItem(COUNTRY_CACHE_KEY)||'null');
  const age=Date.now()-value?.at;
  return Number.isFinite(age)&&age>=0&&age<COUNTRY_CACHE_TTL?value:null;
 }catch{return null;}
}
function rememberLocation(location){
 try{window.sessionStorage.setItem(COUNTRY_CACHE_KEY,JSON.stringify({...location,at:Date.now()}));}catch{}
}
let countryRequest;
export function visitorCountry(){
 if(!countryRequest){
  const cached=cachedLocation()?.country;
  countryRequest=validCountry(cached)?Promise.resolve(cached):fetch('/api/visitor-country',{credentials:'omit'})
   .then(response=>response.ok?response.json():null).then(data=>{
    const country=validCountry(data?.country)?data.country:null;
    if(country)rememberLocation({country});
    return country;
   }).catch(()=>null);
 }
 return countryRequest;
}
export function bannerDocument(mobile){
 const width=mobile?320:728,height=mobile?100:90;
 // Only the supplied account and the single active viewport size are loaded.
 const options={id:920431,template:'carousel',trackingCode:'AF6207831',width:String(width),height:String(height),tsource:''};
 // A blocked script still allows the next inline script to run.
 const init='if (window.PartnersCoupang && typeof PartnersCoupang.G === "function") { new PartnersCoupang.G('+JSON.stringify(options)+'); }';
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="robots" content="noindex"><style>html,body{margin:0;padding:0;width:'+width+'px;height:'+height+'px;overflow:hidden}</style></head><body><script src="https://ads-partners.coupang.com/g.js"></script><script>'+init+'</script></body></html>';
}
export default function CoupangHeaderBanner({lang='en',allowed=true}={}){
 if(allowed===null)return <aside className="onepick-affiliate-slot" aria-hidden="true"/>;
 return allowed?<AffiliateBanner lang={lang}/>:null;
}
const validMarket=value=>value==='kr'||value==='intl';
let documentMarket;
function bannerMarket(){
 if(!documentMarket){
  const hint=document.documentElement.dataset.affiliateMarket;
  if(validMarket(hint)){
   // A fresh no-store response supersedes older tab data, even after a network change.
   rememberLocation({market:hint});
   documentMarket=Promise.resolve(hint);
  }else{
   const saved=cachedLocation()?.market;
   documentMarket=validMarket(saved)?Promise.resolve(saved):visitorCountry().then(country=>
    country ? (country==='KR'?'kr':'intl') : null);
  }
 }
 return documentMarket;
}
function AffiliateBanner({lang}){
 const text=amazonCopy[lang]||amazonCopy.en;
 const [market,setMarket]=useState(null);
 const [mobile,setMobile]=useState(()=>window.matchMedia('(max-width: 767px)').matches);
 useEffect(()=>{
  // This only controls the optional affiliate slot, never access, SEO or view counts.
  if(!eligibleBrowser(window.navigator))return;
  let live=true;
  function stopWaiting(){
   document.removeEventListener('visibilitychange',start);
   document.removeEventListener('prerenderingchange',start);
  }
  function start(){
   if(document.visibilityState!=='visible'||document.prerendering)return;
   stopWaiting();
   bannerMarket().then(value=>{if(live)setMarket(value);});
  }
  document.addEventListener('visibilitychange',start);
  document.addEventListener('prerenderingchange',start);
  start();
  return ()=>{live=false;stopWaiting();};
 },[]);
 useEffect(()=>{const query=window.matchMedia('(max-width: 767px)');const update=()=>setMobile(query.matches);update();query.addEventListener('change',update);return()=>query.removeEventListener('change',update);},[]);
 // Keep the slot height stable while geolocation and the ad itself load.
 // Country lookup failures do not select an affiliate program.
 return <aside className="onepick-affiliate-slot" aria-label={market==='kr'?'광고 · 쿠팡 파트너스':market?text.ad:undefined} aria-hidden={!market}>
  {market==='kr'&&<><p className="onepick-affiliate-disclosure"><strong>광고</strong> 이 배너는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.</p><div className="onepick-affiliate-frame"><iframe key={mobile?'mobile':'desktop'} title="쿠팡 파트너스 광고" width={mobile?320:728} height={mobile?100:90} srcDoc={bannerDocument(mobile)} scrolling="no"/></div></>}
  {market==='intl'&&<div className="onepick-amazon-ad" dir={lang==='ar'?'rtl':'ltr'}>
   <p className="onepick-affiliate-disclosure"><strong>{text.ad}</strong> {lang!=='en'&&text.disclosure}</p>
   <a className="onepick-amazon-banner" href={AMAZON_URL} target="_blank" rel="sponsored nofollow noopener noreferrer"><span className="onepick-amazon-brand" dir="ltr">Amazon.com</span><span className="onepick-amazon-message"><strong>{text.title}</strong><span>{text.subtitle}</span></span><span className="onepick-amazon-cta">{text.cta} ↗</span></a>
   <p className="onepick-amazon-required" lang="en" dir="ltr">As an Amazon Associate I earn from qualifying purchases.</p>
  </div>}
 </aside>;
}
