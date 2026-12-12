import React from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {TEMPLATE_LANGUAGES} from '../utils/templateTitles';
import {rememberHeaderLanguage} from '../utils/useHeaderLanguage';
import {getCommunityUi} from './communityUi';
import sitePaths from '../seo/sitePaths';
export default function ContentLanguageSelect(){
 const location=useLocation(),navigate=useNavigate(),{i18n}=useTranslation();
 const language=location.pathname==='/'?sitePaths.DEFAULT_LANGUAGE:sitePaths.languageInPath(location.pathname)||sitePaths.language(i18n.language);
 function change(language){rememberHeaderLanguage(language);try{localStorage.setItem('onepickgame_lang',language);}catch{}
 navigate(sitePaths.localizedPath(location.pathname,language)+location.search+location.hash);i18n.changeLanguage(language);
 }
 return <div className="content-language-select"><label><span className="content-language-label">🌐 {getCommunityUi(language).language}</span><select aria-label={getCommunityUi(language).language} value={language} onChange={e=>change(e.target.value)}>{TEMPLATE_LANGUAGES.map(([code,label])=><option key={code} value={code}>{label}</option>)}</select></label></div>;
}
