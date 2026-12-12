import React from 'react';
import {Link} from 'react-router-dom';
import {initialLinks} from '../utils/initialPublicLinks';
import './PublicListLinks.css';

export default function PublicListLinks({kind, lang, category, sort, heading}) {
  const links = initialLinks(kind, lang, category, sort);
  if (!links.length) return null;
  return <div className="public-list-links">
    {heading && <h2>{heading}</h2>}
    <ul>
      {links.map(({href, title}) => <li key={href}><Link to={href}>{title}</Link></li>)}
    </ul>
  </div>;
}
