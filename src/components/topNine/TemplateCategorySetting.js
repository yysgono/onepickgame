import React from 'react';
import labels from './categoryLabels.json';
import {sourceCategory} from './categoryGroups';

export default function TemplateCategorySetting({row, saved, value, disabled, onChange, onSave}) {
  const automatic = sourceCategory(row.category);
  const confirmAutomatic = !saved && !value;
  const label = row.top_nine_title_translations?.ko || row.title_translations?.ko || row.title;
  return (
    <div style={{marginBlock: 10, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap'}}>
      <label style={{display: 'grid', gap: 4, fontSize: 13, fontWeight: 700, maxWidth: '100%'}}>
        구절판 카테고리
        <select
          aria-label={label + ' 구절판 카테고리'}
          disabled={disabled}
          value={value}
          onChange={event => onChange(event.target.value)}
          style={{minWidth: 0, maxWidth: '100%', minHeight: 40, padding: 6, fontSize: 16,
            border: '1px solid #c4b5fd', borderRadius: 7, background: '#fff', color: '#302450'}}>
          <option value="">자동 · {labels.ko[automatic]}</option>
          {Object.entries(labels.ko).filter(([key]) => key !== 'all').map(([key, text]) =>
            <option key={key} value={key}>{text}</option>)}
        </select>
      </label>
      <button
        type="button"
        disabled={disabled || (saved && value === saved)}
        onClick={() => onSave(confirmAutomatic ? automatic : value)}
        style={{alignSelf: 'flex-end', minHeight: 40, border: '1px solid #c4b5fd', borderRadius: 7,
          padding: '6px 12px', background: '#f5f3ff', color: '#5433aa', fontWeight: 700}}>
        {confirmAutomatic ? '이 분류로 지정' : '카테고리 저장'}
      </button>
    </div>
  );
}
