import React from 'react';
import {Link} from 'react-router-dom';
import labels from './categoryLabels.json';
import {normalizeCategory} from './categoryGroups.cjs';
export default function CategoryNav({lang,category='all'}) {
 return <nav className="tn-category-filters" aria-label={(labels[lang]||labels.en).all}>{Object.entries(labels[lang]||labels.en).map(([key,label])=><Link key={key} to={`/${lang}/mytop9${key==='all'?'':'?category='+key}`} aria-current={normalizeCategory(category)===key?'page':undefined}>{label}</Link>)}</nav>;
}
