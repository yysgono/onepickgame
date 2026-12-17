const {localizedBoardTitle}=require('./localizedBoardTitleCore.js');
const detailCopy=require('../../seo/detailCopy.json');
const copy=require('./descriptionCopy.json');
function boardDescription(board,lang='en'){
 const text=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():'';
 const title=text(localizedBoardTitle(board,board.titleSources||[],lang));
 const split=title.lastIndexOf(' - ');
 // Publication already stores the author's nickname as the title suffix.
 const author=text(board.guest_nickname||board.authorNickname)||
  (split<0?'':title.slice(split+3).replace(/ \(\d+\)$/,''));
 const names=(Array.isArray(board.slots)?board.slots:[]).slice(0,9)
  .filter(candidate=>candidate&&candidate.id!=='tn-empty-cell')
  .map(candidate=>text(candidate.name)).filter(Boolean).join(lang==='ja'||lang==='zh'?'、':', ');
 const forms=copy[lang]||copy.en;
 const pattern=names?(author?forms[0]:forms[1]):(author?forms[2]:forms[3]);
 const description=pattern.replace(/\{(author|names)\}/g,(_,key)=>key==='author'?author:names);
 const base=author&&title.endsWith(' - '+author)?title.slice(0,-author.length-3):title;
 const count=(Array.isArray(board.slots)?board.slots:[]).filter(c=>c&&c.id!=='tn-empty-cell').length;
 const countText=count?(detailCopy[lang]||detailCopy.en)[7].replace('{n}',String(count)):'';
 return [base?Array.from(base).slice(0,100).join('')+'.':'',description,countText].filter(Boolean).join(' ');
}
// Search metadata only. Keep the saved title, artwork and slot names unchanged.
function boardSearchTitle(display, board, lang) {
 if (!board || board.unlisted || board.title_is_custom || board.titleIsCustom ||
     (board.show_names ?? board.names) !== true || !Array.isArray(board.slots)) return display;
 const names = [];
 const slots = board.slots;
 const order = board.design === 'cards' ? [0,1,2,3,4,5,6,7,8] : [4,0,1,2,3,5,6,7,8];
 const separator = lang === 'ja' || lang === 'zh' ? '、' : ', ';
 for (const i of order) {
   const slot = slots[i];
   if (!slot || slot.id === 'tn-empty-cell' || typeof slot.name !== 'string') continue;
   const name = slot.name.replace(/<[^>]*>/g, '').replace(/\s+/g,' ').trim();
   if (!name || names.includes(name) || display.includes(name)) continue;
   const suffix = names.concat(name).join(separator);
   if (Array.from(display + ' · ' + suffix).length > 53) continue;
   names.push(name);
   if (names.length === 2) break;
 }
 return names.length ? display + ' · ' + names.join(separator) : display;
}
module.exports={boardDescription,boardSearchTitle};
