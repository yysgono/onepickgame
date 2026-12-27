import React, {useState} from 'react';
import {Link} from 'react-router-dom';
import {localizeExtraUi} from '../../utils/newLanguageUi';
import {supabase} from '../../utils/supabaseClient';
import recommendationPages from './recommendationPages.json';
import homeRecommendationLabels from './homeRecommendationLabels.json';

export const HOME_DRAFT = 'onepick.random.homeDraft.v130';
const topics = Object.entries(recommendationPages);

export function RecommendationLinks({lang, current}) {
  const labels = homeRecommendationLabels[lang] || homeRecommendationLabels.en;
  return <nav className={current ? 'rp-related-topics' : 'rp-recommendation-links'}>
    {topics.map(([slug, topic]) => slug !== current && (
      <Link data-google-vignette="false" key={slug} to={'/' + lang + '/random-pick/' + slug}>
        <strong>{labels[topic.index]}</strong>
      </Link>
    ))}
  </nav>;
}

export default function HomeRecommendations({lang, operator, getDraft}) {
  const ko = lang === 'ko';
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [slot, setSlot] = useState('food');
  const labels = homeRecommendationLabels[lang] || homeRecommendationLabels.en;

  async function save() {
    if (busy) return;
    const draft = getDraft();
    if (draft.rows.length < 2) {
      setMessage(ko ? '후보를 2개 이상 입력하세요.' : localizeExtraUi('Enter at least two candidates.'));
      return;
    }
    if (!window.confirm(ko ? '방문자 모두가 사용하는 추천 후보를 변경할까요?' :
      localizeExtraUi('Replace this public recommendation?'))) return;
    setBusy(true);
    try {
      const {error} = await supabase.from('random_home_presets').update({
        candidates: draft.rows, source_cup_id: draft.sourceCupId || null,
        updated_at: new Date().toISOString()
      }).eq('slot', slot);
      if (error) throw error;
      setMessage(ko ? '공용 추천 후보를 저장했습니다.' : localizeExtraUi('Public recommendation saved.'));
    } catch {
      setMessage(ko ? '저장 실패: 운영자 권한과 SQL 적용을 확인하세요.' :
        localizeExtraUi('Save failed. Check permissions and SQL setup.'));
    } finally {
      setBusy(false);
    }
  }

  return <aside className="rp-home-recommendations">
    <RecommendationLinks lang={lang}/>
    {operator && <details>
      <summary>{ko ? '운영자 추천 후보 설정' : localizeExtraUi('Manage recommendations')}</summary>
      <p>{ko ? '오른쪽에서 월드컵 후보를 불러오고 수정한 뒤 아래 항목에 저장하세요.' :
        localizeExtraUi('Import and edit candidates on the right, then save here.')}</p>
      <select value={slot} onChange={event => setSlot(event.target.value)} disabled={busy}>
        {topics.map(([slug, topic]) => topic.slot !== 'lottery' && (
          <option key={slug} value={topic.slot}>{labels[topic.index]}</option>
        ))}
      </select>
      <button type="button" disabled={busy} onClick={save}>
        {ko ? '현재 후보를 공용 추천에 저장' : localizeExtraUi('Save current candidates publicly')}
      </button>
    </details>}
    {message && <p role="status">{message}</p>}
  </aside>;
}
