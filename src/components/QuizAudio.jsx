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
  return <div style={{display:"flex", alignItems:"center", justifyContent:"center", flexWrap:"wrap", gap:16, width:"100%", maxWidth:740, margin:"20px auto"}}>
    {/* Scale the entire native player, including its browser-owned buttons.
        Reserve the scaled height, and let the player wrap above Replay on phones. */}
    <div style={{flex:"1 1 480px", minWidth:0, maxWidth:540, height:81, display:"flex", alignItems:"center", justifyContent:"center"}}>
      <audio ref={player} key={src} src={src} controls preload="metadata" aria-label={label}
        onError={() => setFailed(true)} style={{display:"block", flex:"0 0 66.666666%", width:"66.666666%",
          minWidth:0, height:54, transform:"scale(1.5)", transformOrigin:"center"}} />
    </div>
    <button type="button" onClick={restart} style={{
      display:"inline-flex", alignItems:"center", justifyContent:"center", gap:8,
      flex:"0 1 200px", minHeight:76, maxWidth:"100%", boxSizing:"border-box",
      padding:"10px 18px", border:"1px solid #1d4ed8", borderRadius:20,
      background:"#1d4ed8", color:"#fff", fontSize:21, fontWeight:700,
      lineHeight:1.35, cursor:"pointer", touchAction:"manipulation", overflowWrap:"anywhere"
    }}>
      <span aria-hidden="true" style={{fontSize:32, lineHeight:1}}>↻</span>
      <span>{replay}</span>
    </button>
    {failed && <span role="alert" style={{width:"100%", textAlign:"center"}}>⚠ {label}</span>}
  </div>;
}
