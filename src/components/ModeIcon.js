import React from 'react';
import {paths} from '../seo/homeLaunch';

export default function ModeIcon({kind}) {
  return <svg className="mode-icon" width="22" height="22" viewBox="0 0 24 24"
    aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.85"
    strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]}/></svg>;
}
