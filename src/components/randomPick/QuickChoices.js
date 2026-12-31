import React from 'react';
import {Link} from 'react-router-dom';

const shortcuts = [
  ['lotto', 'M12 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8 M4 21v-1a6 6 0 0 1 6-5h4a6 6 0 0 1 6 5v1'],
  ['teams', 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 1 0 0 7 M2 20v-1q0-5 7-5t7 5v1 M16 4a3.5 3.5 0 0 1 0 7 M18 14q4 1 4 5v1'],
  ['order', 'M3 6h3v3H3z M3 15h3v3H3z M10 7.5h11 M10 16.5h7'],
  ['delivery-food', 'M3 11h18a9 9 0 0 1-18 0 M8 21h8 M8 7l1-4 M14 7l1-4'],
];
const labels = {
  ko:['이름 뽑기','팀 나누기','순서 정하기','점심 메뉴 뽑기'],
  en:['Pick a name','Make teams','Set the order','Pick lunch'],
  ja:['名前を抽選','チーム分け','順番決め','ランチを決める'],
  zh:['随机抽名','随机分组','决定顺序','午餐吃什么'],
  es:['Elegir un nombre','Formar equipos','Sortear el orden','Elegir el almuerzo'],
  fr:['Tirer un nom','Former des équipes','Tirer au sort l’ordre','Choisir le déjeuner'],
  vi:['Bốc tên','Chia đội','Xếp thứ tự','Chọn món trưa'],
  de:['Namen ziehen','Teams bilden','Reihenfolge losen','Mittagessen wählen'],
  ru:['Выбрать имя','Разбить на команды','Определить порядок','Выбрать обед'],
  id:['Undi nama','Bagi tim','Tentukan urutan','Pilih makan siang'],
  pt:['Sortear um nome','Formar equipes','Sortear a ordem','Escolher o almoço'],
  hi:['नाम चुनें','टीमें बनाएँ','क्रम तय करें','दोपहर का खाना चुनें'],
  tr:['İsim çek','Takım kur','Sırayı belirle','Öğle yemeği seç'],
  th:['สุ่มชื่อ','แบ่งทีม','จัดลำดับ','สุ่มมื้อเที่ยง'],
  ar:['اختيار اسم','تقسيم الفرق','تحديد الترتيب','اختيار الغداء'],
  bn:['নাম বাছুন','দল গড়ুন','ক্রম ঠিক করুন','দুপুরের খাবার বাছুন'],
  it:['Estrai un nome','Crea squadre','Decidi l’ordine','Scegli il pranzo'],
  pl:['Wylosuj imię','Podziel na drużyny','Ustal kolejność','Wybierz obiad'],
  nl:['Loot een naam','Maak teams','Bepaal de volgorde','Kies een lunch'],
  cs:['Vylosovat jméno','Rozdělit do týmů','Určit pořadí','Vybrat oběd'],
};

export default function QuickChoices({lang, title}) {
  const copy = labels[lang] || labels.en;
  return <nav className="rp-quick-choices" aria-label={title}>
    {shortcuts.map(([slug, icon], i) => (
      <Link key={slug} to={`/${lang}/random-pick/${slug}`} data-google-vignette="false">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={icon} />
        </svg>
        {copy[i]}
      </Link>
    ))}
  </nav>;
}
