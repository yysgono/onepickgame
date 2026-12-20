import React, { useRef, useState } from "react";
import { supabase } from "../utils/supabaseClient";

async function request(body) {
  const { data, error } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (error || !token) throw Error("LOGIN_REQUIRED");
  const response = await fetch("/api/admin/worldcup-creator-ban", {
    method: "POST", cache: "no-store", redirect: "error",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}

function Memo({ record }) {
  return <div style={{ marginTop: 10, padding: 10, background: "#f5f4fb", borderRadius: 8, overflowWrap: "anywhere", textAlign: "left" }}>
    <strong><bdi>{record.nickname}</bdi></strong>
    <div style={{ fontSize: 12 }}>{new Date(record.created_at).toLocaleString()} ~ {new Date(record.expires_at).toLocaleString()}</div>
    <div style={{ whiteSpace: "pre-wrap", marginTop: 5 }}>{record.memo}</div>
  </div>;
}

export function PostingHistory() {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState(false);
  async function read(start) {
    setBusy(true);
    setError(false);
    try {
      const result = await request({ action: "history", offset: start });
      setRows(result.records);
      setOffset(start);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <section style={{ margin: "16px 0" }}>
    <button type="button" disabled={busy} onClick={() => { if (rows) { setRows(null); setError(false); } else read(0); }}>
      게시 제한 · 내 메모 {busy ? "불러오는 중" : rows ? "접기" : "보기"}
    </button>
    {error && <p role="alert">메모를 불러오지 못했습니다.</p>}
    {rows && <>
      {!rows.length && <p>표시할 기록이 없습니다.</p>}
      {rows.map(r => <Memo key={r.id} record={r} />)}
      {offset > 0 && <button type="button" disabled={busy} onClick={() => read(offset - 20)}>이전</button>}
      {rows.length === 20 && <button type="button" disabled={busy} onClick={() => read(offset + 20)}>다음</button>}
    </>}
  </section>;
}

export default function CreatorBanButton({ cupId, creatorId, nickname, lang }) {
  const dialog = useRef(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [days, setDays] = useState(7);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const label = (ko, en) => lang === "ko" ? ko : en;
  const [memo, setMemo] = useState("");
  const [record, setRecord] = useState(null);
  const [ready, setReady] = useState(false);
  const check = label("상태를 확인하지 못했습니다. 창을 다시 열어 주세요.", "Reopen to check status.");
  const button = { padding: "10px 14px", borderRadius: 9, border: 0, fontWeight: 700, cursor: "pointer" };

  async function run(action) {
    if (pending.current) return;
    if (action === "status") {
      setMemo(""); setDays(7); setRecord(null); setReady(false); setDone(false);
      dialog.current.showModal();
    }
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await request({ action, cupId, creatorId, nickname,
        ...(action === "restrict" ? { days, memo } : {}) });
      setRecord(result.record);
      setReady(true);
      setDone(result.active);
      if (result.active) setMessage(label("게시·댓글 제한 중", "Posting restricted"));
    } catch (error) {
      setReady(false);
      setMessage(({
        CHANGED: label("제작자 정보가 바뀌었습니다. 새로고침해 주세요.", "Refresh the page."),
        PROTECTED: label("보호된 계정입니다.", "Protected account."),
        ALREADY_BANNED: label("이미 제한된 계정입니다.", "Already restricted."),
        FORBIDDEN: label("관리자 권한이 필요합니다.", "Administrator access required."),
      })[error.message] || check);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => run("status")}
      style={{ padding: 0, background: "transparent", border: 0, color: "#5542b8", font: "inherit", fontWeight: 800, textDecoration: "underline", cursor: "pointer" }}>
      {nickname}
    </button>
    <dialog onClose={() => { setRecord(null); setMemo(""); }} ref={dialog} aria-labelledby="creator-ban-heading" onCancel={event => { if (pending.current) event.preventDefault(); }}
      style={{ margin: "auto", width: "min(340px, 90vw)", boxSizing: "border-box", border: 0, borderRadius: 16, padding: 20, boxShadow: "0 12px 48px #19123738", color: "#202534", background: "white", textAlign: "left", lineHeight: 1.5, fontSize: 14, fontWeight: 500 }}>
      <strong id="creator-ban-heading" style={{ fontSize: 17, overflowWrap: "anywhere" }}>
        {label("게시·댓글 제한", "Restrict posting")} · <bdi>{nickname}</bdi>
      </strong>
      {record && <Memo record={record} />}
      {busy && !ready && <p>{label("확인 중…", "Checking…")}</p>}
      {ready && !done && <>
        <p style={{ margin: "10px 0" }}>{label("로그인·게임 참여·탈퇴 신청은 가능합니다. 게시·댓글·이미지 업로드만 제한하며 기존 글은 남습니다.", "Allows login, play and withdrawal. Blocks posts, comments and uploads. Existing posts stay visible.")}</p>
        <label>{label("제한 기간", "Duration")}
          <select disabled={busy} value={days} onChange={e => setDays(Number(e.target.value))}
            style={{ marginLeft: 12, border: "1px solid #ccc", borderRadius: 8, padding: 8, fontSize: 16 }}>
            {[1,7,30,36500].map(d => <option key={d} value={d}>{d === 36500 ? label("장기 (100년)", "Long-term (100 years)") : d + label("일", d === 1 ? " day" : " days")}</option>)}
          </select>
        </label>
        <label style={{ display: "block", marginTop: 12 }}>{label("나만 보는 메모 (필수)", "Private memo (required)")}
          <textarea value={memo} maxLength={500} disabled={busy} rows={3} onChange={e => setMemo(e.target.value)}
            style={{ display: "block", boxSizing: "border-box", width: "100%", padding: 8, marginTop: 5, border: "1px solid #ccc", borderRadius: 8, fontSize: 16 }} />
        </label>
      </>}
      <div role="status" style={{ marginTop: 10, color: done ? "#11704a" : "#aa1728" }}>{message}</div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
        <button type="button" disabled={busy} style={{ ...button, color: "#273045", background: "#eff1f6" }}
          onClick={() => { dialog.current.close(); setRecord(null); setMemo(""); }}>
          {done ? label("닫기", "Close") : label("취소", "Cancel")}
        </button>
        {ready && !done && <button type="button" disabled={busy || !memo.trim()} style={{ ...button, color: "white", background: memo.trim() ? "#bd2537" : "#888" }} onClick={() => run("restrict")}>
          {busy ? label("처리 중…", "Saving…") : label("제한하기", "Restrict")}
        </button>}
      </div>
    </dialog>
  </>;
}
