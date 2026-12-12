import {useEffect,useState} from 'react';
import {useLocation} from 'react-router-dom';
import sitePaths from '../seo/sitePaths';
const KEY='onepick_header_language_v1';
export function rememberHeaderLanguage(language){
 if(!sitePaths.LANGUAGES.includes(language))return;
 try{window.sessionStorage.setItem(KEY,language);}catch{}
}
export default function useHeaderLanguage(i18n){
 const location=useLocation();
 const [restoreVersion,setRestoreVersion]=useState(0);
 useEffect(()=>{const restore=()=>setRestoreVersion(value=>value+1);window.addEventListener('pageshow',restore);return()=>window.removeEventListener('pageshow',restore);},[]);
 const language=location.pathname==='/'?sitePaths.DEFAULT_LANGUAGE:sitePaths.languageInPath(location.pathname);
 useEffect(()=>{
  if(!language)return;
  if(i18n.language!==language)i18n.changeLanguage(language);
  try{window.localStorage.setItem('onepickgame_lang',language);}catch{}
 },[location.key,language,i18n,i18n.language,restoreVersion]);
 return language||sitePaths.language(i18n.language);
}
