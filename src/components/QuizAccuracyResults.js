import React, { useEffect, useState } from "react";
import { supabase } from "../utils/supabaseClient";

export default function QuizAccuracyResults({ quizId, lang, copy }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const korean = lang === "ko";

  useEffect(() => {
    if (!open) return;
    let active = true;
    async function readResults() {
      try {
        const { data, error } = await supabase.rpc("quiz_accuracy_leaderboard", { p_quiz_id: quizId });
        if (error) throw error;
        if (active) setRows(data || []);
      } catch {
        if (active) setFailed(true);
      }
    }
    readResults();
    return () => { active = false; };
  }, [open, quizId]);

  function toggle() {
    setRows(null);
    setFailed(false);
    setOpen(!open);
  }

  return <section style={{ margin: "12px 0", textAlign: "center" }}>
    <button type="button" aria-expanded={open} onClick={toggle}
      style={{ width: "100%", minHeight: 46, border: "1px solid #d7dbe2", background: "white", borderRadius: 8, fontWeight: 800, cursor: "pointer" }}>
      {korean ? "결과보기" : copy.resultView}
    </button>
    {open && <div aria-live="polite">
      {failed ? <p>{korean ? "순위를 불러오지 못했어요. 닫았다가 다시 열어 주세요." : "Could not load results. Close and reopen to retry."}</p>
        : rows === null ? <p>{copy.rankingLoading}</p>
        : !rows.length ? <p>{korean ? "아직 완료된 기록이 없어요." : copy.noRanking}</p>
        : <table style={{ width: "100%", lineHeight: 1.8 }}>
          <caption style={{ padding: 12 }}>{korean ? "참가자별 최고 정답률 순위" : "Best accuracy per participant"}</caption>
          <thead><tr><th>{korean ? "순위" : "Rank"}</th><th>{copy.accuracy}</th><th>{korean ? "참가자 수" : "Participants"}</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.accuracy}><td>{row.place}</td><td>{row.accuracy}%</td><td>{row.participants}</td></tr>)}</tbody>
        </table>}
    </div>}
  </section>;
}
