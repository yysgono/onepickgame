import { requestPasswordReset } from "../utils/passwordRecovery";
import resetCopy from "./passwordResetCopy.json";
import sitePaths from "../seo/sitePaths";
import accountRecoveryCopy from "./accountRecoveryCopy.json";
import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "../utils/supabaseClient";
import { useTranslation } from "react-i18next";


const pageStyle = {
  minHeight: "calc(100vh - 220px)",
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "center",
  padding: "54px 16px 80px",
  boxSizing: "border-box",
};

const cardStyle = {
  width: "100%",
  maxWidth: 430,
  background: "#f5f6fa",
  border: "1px solid #dde2ea",
  borderRadius: 20,
  boxShadow: "0 4px 16px rgba(25,32,52,0.07)",
  padding: "34px 32px 30px",
  boxSizing: "border-box",
  color: "#202534",
  fontFamily: "'Pretendard','Noto Sans KR',Arial,sans-serif",
};

const inputStyle = {
  width: "100%",
  minHeight: 48,
  padding: "0 14px",
  borderRadius: 10,
  border: "1px solid #dde2ea",
  background: "#ffffff",
  color: "#202534",
  fontSize: 18,
  outline: "none",
  boxSizing: "border-box",
};

const buttonStyle = {
  width: "100%",
  minHeight: 50,
  background: "#6650d8",
  color: "#ffffff",
  fontWeight: 900,
  border: "none",
  borderRadius: 11,
  fontSize: 19,
  padding: "11px 14px",
  boxShadow: "0 4px 16px rgba(25,32,52,0.07)",
  cursor: "pointer",
};

const labelStyle = {
  display: "block",
  marginBottom: 7,
  color: "#202534",
  fontSize: 16,
  fontWeight: 800,
};



function FindPwBox() {
  const { t, i18n } = useTranslation();
  const [userId,setUserId]=useState(""); const [successMsg,setSuccessMsg]=useState(""); const [error,setError]=useState(""); const [loading,setLoading]=useState(false);
  const lang = sitePaths.language(useParams().lang || i18n.language);

  async function handleFindPw(e) {
    e.preventDefault();
    if (loading) return;
    setSuccessMsg("");
    setError("");
    if (!userId.trim()) return setError(resetCopy[lang].email);
    setLoading(true);
    const { error: resetError } = await requestPasswordReset(supabase.auth, userId, lang);
    setLoading(false);
    if (resetError) setError(t("auth.findPw.sendFail"));
    else setSuccessMsg(accountRecoveryCopy[lang].reset);
  }

  return <div style={pageStyle}><div style={cardStyle}>
    <div style={{textAlign:"center",marginBottom:26}}><h2 style={{margin:0,fontSize:29,fontWeight:950}}>{t("auth.findPw.title")}</h2><p style={{margin:"9px 0 0",color:"#5542b8",fontSize:16,lineHeight:1.55}}>{resetCopy[lang].email}</p></div>
    <form onSubmit={handleFindPw}>
      <label htmlFor="reset-email" style={labelStyle}>{t("auth.common.email")}</label><input id="reset-email" type="email" value={userId} onChange={e=>setUserId(e.target.value)} placeholder={t("auth.common.emailPlaceholder")} style={{...inputStyle,marginBottom:16}} maxLength={254} required disabled={loading} autoComplete="username" />
      <button type="submit" style={{...buttonStyle,opacity:loading?.65:1}} disabled={loading}>{loading?t("auth.findPw.loading"):t("auth.findPw.submit")}</button>
    </form>
    {successMsg&&<div role="status" style={{color:"#167044",marginTop:16,textAlign:"center",fontWeight:800,lineHeight:1.5}}>{successMsg}</div>}
    {error&&<div role="alert" style={{color:"#b42346",marginTop:16,textAlign:"center",fontWeight:700}}>{error}</div>}
    <div style={{marginTop:22,paddingTop:18,borderTop:"1px solid #dde2ea",textAlign:"center"}}><Link to={`/${lang}/login`} style={{color:"#5542b8",fontWeight:900,textDecoration:"none"}}>← {t("auth.common.backToLogin")}</Link></div>
  </div></div>;
}
export default FindPwBox;
