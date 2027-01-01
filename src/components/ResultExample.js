import React, {useEffect, useRef, useState} from 'react';
import {example} from '../seo/resultExamples';
import {compareExamples} from '../seo/compareExamples';
import statsCopy from '../seo/worldcupPublicStatsCopy.json';
import tableCopy from '../locales/statsTableLabels.json';
import viewCopy from '../seo/worldcupViewSeoCopy.json';
import './ResultExample.css';

export default function ResultExample({kind, id, row, lang, client}) {
  const entry = example(kind, id, row, lang);
  if (!entry) return null;
  return <Comparison key={kind + id} entry={entry} lang={lang} row={row} client={client}/>;
}

function Comparison({entry, lang, row, client}) {
  const [result, setResult] = useState(null);
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);
  const {labels, group, heading, selected, one, oneLabel} = entry;
  const stats = statsCopy[lang] || statsCopy.en;
  const winLabel = lang === 'cs' ? 'Počet titulů' : (tableCopy[lang] || tableCopy.en).win_count;
  const numbers = new Intl.NumberFormat(lang);
  const fetchComparison = async event => {
    if (!event.currentTarget.open || pending.current || result) return;
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const next = await compareExamples(client, entry, row, controller.signal);
      setResult(next);
    } catch {
      setResult({items: [], games:null, peerCount:0});
    } finally {
      clearTimeout(timer);
      pending.current = null;
    }
  };
  return <details className="opg-example" onToggle={fetchComparison} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
    <summary>{labels.example} · {labels.compare} · {heading} ({numbers.format(selected.length)})</summary>
    {one.length > 0 && <p>{oneLabel} · <bdi>{one[0]}</bdi></p>}
    <div aria-live="polite" aria-busy={!result}>
      {result?.games > 0 && <p>{labels.cup} · {labels.games.replace('{n}', numbers.format(result.games))}<br/>
        {labels.leader} · {result.leaders.map(leader => <bdi key={leader.id}>{leader.name} ({numbers.format(leader.wins)}) </bdi>)}</p>}
      {result?.games === 0 && <p>{stats.empty}</p>}
      {result && (!result.peerCount || result.games === null) && <p>{stats.unavailable}</p>}
      <table>
        <thead><tr>
          <th scope="col">{heading}</th>
          <th scope="col">{labels.others}</th>
          <th scope="col">{labels.cup} · {winLabel}</th>
        </tr></thead>
        <tbody>{selected.map((name, i) => {
          const item = result?.items[i];
          const missing = result ? '—' : '…';
          return <tr key={name}>
            <th scope="row"><bdi>{name}</bdi></th>
            <td><bdi>{item?.overlap == null ? missing : numbers.format(item.overlap) + ' / ' + numbers.format(result.peerCount)}</bdi></td>
            <td>{item?.wins == null ? missing : numbers.format(item.wins)}
              {item?.rank && <small>{stats.rank} {numbers.format(item.rank)}</small>}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <a href={'/' + lang + '/result/' + group.source}>{labels.cup} · {(viewCopy[lang] || viewCopy.en).result}</a>
  </details>;
}
