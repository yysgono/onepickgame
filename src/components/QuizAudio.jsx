import React, { useEffect, useRef, useState } from "react";

const labels = {
  en: ["Audio clip", "Replay", "Remove audio"], ko: ["문제 음원", "다시 듣기", "음원 제거"],
  ja: ["音声", "もう一度聴く", "音声を削除"], zh: ["题目音频", "重新播放", "移除音频"],
  es: ["Audio", "Volver a escuchar", "Quitar audio"], fr: ["Extrait audio", "Réécouter", "Retirer l’audio"],
  vi: ["Âm thanh", "Nghe lại", "Xóa âm thanh"], de: ["Hörprobe", "Erneut anhören", "Audio entfernen"],
  ru: ["Аудиофрагмент", "Слушать снова", "Удалить аудио"], id: ["Klip audio", "Dengarkan lagi", "Hapus audio"],
  pt: ["Áudio", "Ouvir novamente", "Remover áudio"], hi: ["ऑडियो क्लिप", "फिर सुनें", "ऑडियो हटाएँ"],
  tr: ["Ses kaydı", "Tekrar dinle", "Sesi kaldır"], th: ["คลิปเสียง", "ฟังอีกครั้ง", "ลบเสียง"],
  ar: ["مقطع صوتي", "استمع مجددًا", "إزالة الصوت"], bn: ["অডিও ক্লিপ", "আবার শুনুন", "অডিও সরান"],
  it: ["Clip audio", "Riascolta", "Rimuovi audio"], pl: ["Nagranie", "Odtwórz ponownie", "Usuń nagranie"],
  nl: ["Geluidsfragment", "Opnieuw luisteren", "Audio verwijderen"], cs: ["Zvuková ukázka", "Přehrát znovu", "Odebrat zvuk"],
};

export const quizAudioLabels = lang => labels[lang] || labels.en;

export default function QuizAudio({ url, file, lang }) {
  const player = useRef(null);
  const [preview, setPreview] = useState("");
  const [failed, setFailed] = useState(false);
  const [label, replay] = quizAudioLabels(lang);
  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const objectUrl = URL.createObjectURL(file);
    setPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  const src = file ? preview : url;
  useEffect(() => { setFailed(false); }, [src]);
  if (!src) return null;
  async function restart() {
    const audio = player.current;
    try {
      audio.currentTime = 0;
      await audio.play();
      setFailed(false);
    } catch { setFailed(true); }
  }
  return <div style={{display:"flex", alignItems:"center", flexWrap:"wrap", gap:12, maxWidth:520, margin:"12px 0"}}>
    <audio ref={player} key={src} src={src} controls preload="metadata" aria-label={label}
      onError={() => setFailed(true)} style={{flex:"2 1 300px", minWidth:0, maxWidth:"100%"}} />
    <button type="button" onClick={restart} style={{
      display:"inline-flex", alignItems:"center", justifyContent:"center", gap:8,
      flex:"1 1 156px", minHeight:56, maxWidth:"100%", boxSizing:"border-box",
      padding:"10px 18px", border:"1px solid #1d4ed8", borderRadius:14,
      background:"#1d4ed8", color:"#fff", fontSize:18, fontWeight:700,
      lineHeight:1.35, cursor:"pointer", touchAction:"manipulation", overflowWrap:"anywhere"
    }}>
      <span aria-hidden="true" style={{fontSize:26, lineHeight:1}}>↻</span>
      <span>{replay}</span>
    </button>
    {failed && <span role="alert">⚠ {label}</span>}
  </div>;
}
