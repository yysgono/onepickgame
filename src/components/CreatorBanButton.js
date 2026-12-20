import React, { useRef, useState } from "react";
import { supabase } from "../utils/supabaseClient";

export default function CreatorBanButton({ cupId, creatorId, nickname, lang }) {
  const dialog = useRef(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [days, setDays] = useState(7);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const label = (ko, en) => lang === "ko" ? ko : en;
  const check = label("처리 상태를 확인하지 못했습니다. Supabase에서 확인해 주세요.", "Status unknown. Check the account in Supabase.");
  const button = { padding: "10px 14px", borderRadius: 9, border: 0, fontWeight: 700, cursor: "pointer" };

  async function ban() {
    if (pending.current || done) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (error || !token) {
        setMessage(label("다시 로그인해 주세요.", "Please sign in again."));
        return;
      }
      const response = await fetch("/api/admin/worldcup-creator-ban", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ cupId, creatorId, nickname, days }),
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json();
      if (!response.ok || !result.until) {
        setMessage(({
          CHANGED: label("제작자 정보가 변경됐습니다. 새로고침해 주세요.", "Creator changed. Refresh this page."),
          PROTECTED: label("보호 계정은 차단할 수 없습니다.", "This account is protected."),
          ALREADY_BANNED: label("이미 차단된 계정입니다.", "Already banned."),
          FORBIDDEN: label("관리자 권한을 확인해 주세요.", "Administrator access required."),
          LOGIN_REQUIRED: label("다시 로그인해 주세요.", "Please sign in again."),
        })[result.error] || check);
        return;
      }
      setDone(true);
      setMessage(label("차단 완료 · 해제 예정 ", "Banned until ") + new Date(result.until).toLocaleString());
    } catch {
      setMessage(check);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => dialog.current.showModal()}
      style={{ padding: 0, background: "transparent", border: 0, color: "#5542b8", font: "inherit", fontWeight: 800, textDecoration: "underline", cursor: "pointer" }}>
      {nickname}
    </button>
    <dialog ref={dialog} aria-labelledby="creator-ban-heading" onCancel={event => { if (pending.current) event.preventDefault(); }}
      style={{ margin: "auto", width: "min(340px, 90vw)", boxSizing: "border-box", border: 0, borderRadius: 16, padding: 20, boxShadow: "0 12px 48px #19123738", color: "#202534", background: "white", textAlign: "left", lineHeight: 1.5, fontSize: 14, fontWeight: 500 }}>
      <strong id="creator-ban-heading" style={{ fontSize: 17, overflowWrap: "anywhere" }}>
        {label("제작자 차단", "Ban creator")} · <bdi>{nickname}</bdi>
      </strong>
      {!done && <>
        <p style={{ margin: "10px 0" }}>{label("이 계정의 로그인을 차단합니다. 기존 게시물은 그대로 남습니다.", "Blocks sign-in for this account. Existing posts stay visible.")}</p>
        <label>{label("차단 기간", "Duration")}
          <select disabled={busy} value={days} onChange={e => setDays(Number(e.target.value))}
            style={{ marginLeft: 12, border: "1px solid #ccc", borderRadius: 8, padding: 8, fontSize: 16 }}>
            {[1,7,30,36500].map(d => <option key={d} value={d}>{d === 36500 ? label("장기 (100년)", "Long-term (100 years)") : d + label("일", d === 1 ? " day" : " days")}</option>)}
          </select>
        </label>
      </>}
      <div role="status" style={{ marginTop: 10, color: done ? "#11704a" : "#aa1728" }}>{message}</div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
        <button type="button" disabled={busy} style={{ ...button, color: "#273045", background: "#eff1f6" }}
          onClick={() => { dialog.current.close(); if (!done) { setMessage(""); setDays(7); } }}>
          {done ? label("닫기", "Close") : label("취소", "Cancel")}
        </button>
        {!done && <button type="button" disabled={busy} style={{ ...button, color: "white", background: "#bd2537" }} onClick={ban}>
          {busy ? label("처리 중…", "Saving…") : label("차단하기", "Ban account")}
        </button>}
      </div>
    </dialog>
  </>;
}
