import React, { useEffect, useState } from 'react';
import { supabase } from '../utils/supabaseClient';
import { addDays } from '../utils/adminReadApi';
import './AdminGameMetrics.css';

const games = {worldcup: '이상형 월드컵', quiz: '퀴즈', nine: '구절판'};
const periods = [[1, '오늘'], [7, '7일'], [30, '30일']];
const number = value => value.toLocaleString('ko-KR');
const percent = (count, total) => total ? (count * 100 / total).toFixed(1) + '%' : '—';

function totals(rows) {
  const sum = {starts: 0, finishes: 0, repeats: 0};
  for (const row of rows) {
    sum.starts += row.starts;
    sum.finishes += row.finishes;
    sum.repeats += row.repeats;
  }
  return sum;
}

function CompletionRow({label, values, highlight}) {
  const {starts, finishes} = values;
  return <tr className={highlight ? 'metrics-focus' : undefined}>
    <th scope="row">{label}</th>
    <td>{number(starts)}</td>
    <td>{number(finishes)}</td>
    <td>{percent(finishes, starts)}</td>
  </tr>;
}

function Report({data, days}) {
  const since = addDays(data.today, 1 - days);
  const rows = data.rows.filter(row => row.day >= since);
  const byKind = kind => rows.filter(row => row.kind === kind);
  const count = kind => totals(byKind(kind)).starts;
  const cups = byKind('worldcup');
  const brackets = [...new Set(cups.map(row => row.bracket))].sort((a,b) => (a || Infinity) - (b || Infinity));
  const searches = count('search_hit') + count('search_empty');
  const activities = [
    ['티어표 이미지 생성', number(count('tier_png'))],
    ['구절판 이미지 생성', number(count('nine_png'))],
    ['홈 검색 결과 조회', number(searches)],
    ['검색 결과 없음', number(count('search_empty')) + ' · ' + percent(count('search_empty'), searches)],
    ['검색 결과 클릭', number(count('search_open'))],
    ['X 클릭', number(count('share_x'))],
    ['Threads 클릭', number(count('share_threads'))],
    ['Instagram 클릭', number(count('share_instagram'))],
    ['링크 복사 클릭', number(count('share_copy'))],
  ];
  return <>
    <p>{since === data.today ? data.today : since + ' ~ ' + data.today} · 한국 시간 · 시작일 기준</p>
    {!rows.length ? <p role="status">이 기간에 수집된 기록이 없습니다. 새 통계는 적용 후부터 쌓입니다.</p> : <>
      <div className="metrics-cards">
        {Object.entries(games).map(([kind,label]) => {
          const {starts, finishes, repeats} = totals(byKind(kind));
          return <div key={kind}>
            <h4>{label}</h4>
            <strong>{percent(finishes, starts)}</strong>
            <span>시작 {number(starts)} · 완료 {number(finishes)}</span>
            {kind !== 'nine' && <span>다른 날 다시 플레이 {number(repeats)}</span>}
          </div>;
        })}
      </div>
      <p>월드컵은 우승 결과 저장, 퀴즈는 마지막 문제까지 진행, 구절판은 새 보드 9칸을 처음 채운 시점에 완료로 집계합니다. 다시 플레이는 같은 브라우저에서 최근 30일 내 같은 게임을 다른 날 시작한 첫 회입니다.</p>
      {brackets.length > 0 && <table>
        <caption>월드컵 시작 라운드별 완료율</caption>
        <thead><tr><th>라운드</th><th>시작</th><th>완료</th><th>완료율</th></tr></thead>
        <tbody>{brackets.map(size => <CompletionRow key={size} label={size ? size + '강' : '기타'}
          values={totals(cups.filter(row => row.bracket === size))} highlight={size === 32}/>)}</tbody>
      </table>}
      <h4>이미지 · 검색 · 공유</h4>
      <dl>{activities.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <p>이미지는 저장용 파일 생성 횟수, 공유는 버튼 클릭 횟수입니다. 검색 결과 조회는 정상적으로 불러온 검색 화면을 셉니다.</p>
      {days > 1 && <details>
        <summary>일별 시작 및 완료 내역</summary>
        <table>
          <thead><tr><th>날짜</th>{Object.values(games).map(label => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{Array.from({length: days}, (_,index) => {
            const day = addDays(data.today, -index);
            const daily = rows.filter(row => row.day === day);
            return <tr key={day}><th scope="row">{day.slice(5)}</th>
              {Object.keys(games).map(kind => {
                const {starts, finishes} = totals(daily.filter(row => row.kind === kind));
                return <td key={kind}>{starts ? number(starts) + ' / ' + number(finishes) : '—'}</td>;
              })}
            </tr>;
          })}</tbody>
        </table>
      </details>}
    </>}
  </>;
}

export default function AdminGameMetrics({ refreshTick }) {
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    setData(null);
    setError('');
    async function load() {
      const response = await supabase.rpc('get_admin_game_metrics_v5');
      if (response.error) throw response.error;
      const value = response.data;
      if (!value?.today || !Array.isArray(value.rows)) throw Error('INVALID_REPORT');
      if (current) setData(value);
    }
    load().catch(reason => {
      if (current) setError(['PGRST202','42883','42P01'].includes(reason?.code)
        ? '새 통계를 사용하려면 Supabase에서 20261212_game_metrics_v5.sql을 실행해 주세요.'
        : '완료율 통계를 불러오지 못했습니다. 통계 새로고침으로 다시 시도해 주세요.');
    });
    return () => { current = false; };
  }, [refreshTick]);

  return <section className="admin-game-metrics">
    <div className="metrics-toolbar">
      <h3>게임 완료율과 이용 현황</h3>
      <div role="group" aria-label="조회 기간">
        {periods.map(([value,label]) => <button type="button" key={value} aria-pressed={days === value}
          onClick={() => setDays(value)}>{label}</button>)}
      </div>
    </div>
    {error ? <p role="alert">{error}</p> : data ? <Report data={data} days={days}/> : <p role="status">통계 불러오는 중…</p>}
  </section>;
}
