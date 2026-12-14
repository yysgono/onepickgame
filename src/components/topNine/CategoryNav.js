import React, {useEffect, useRef} from 'react';
import {Link} from 'react-router-dom';
import labels from './categoryLabels.json';
import {normalizeCategory} from './categoryGroups';

export default function CategoryNav({lang,category='all',navRef}) {
 const fallbackRef=useRef(null);
 const rail=navRef || fallbackRef;
 const selected=normalizeCategory(category);
 useEffect(()=>{
  const nav=rail.current;
  if(!nav || nav.scrollWidth<=nav.clientWidth)return;
  const current=nav.querySelector('[aria-current="page"]');
  if(!current)return;
  const item=current.getBoundingClientRect();
  const bounds=nav.getBoundingClientRect();
  if(item.left<bounds.left || item.right>bounds.right){
   nav.scrollLeft+=item.left+item.width/2-bounds.left-bounds.width/2;
  }
 },[rail,selected,lang]);
 return <nav ref={rail} tabIndex={-1} className="tn-category-filters" aria-label={(labels[lang]||labels.en).all}>
  {Object.entries(labels[lang]||labels.en).map(([key,label])=>(
   <Link key={key} to={'/'+lang+'/mytop9'+(key==='all'?'':'?category='+key)}
    aria-current={selected===key?'page':undefined}>{label}</Link>
  ))}
 </nav>;
}
