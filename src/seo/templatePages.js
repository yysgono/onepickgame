// Plain crawlable links for the same public pages as TemplateDirectory's navigation.
// The server path builders already HTML-escape their URLs.
module.exports=function templatePages(directory,label,pathFor,escape){
 const {pages,page,sort}=directory||{};
 if((sort!=='popular'&&sort!=='recommended')||!Number.isInteger(pages)||pages<2||pages>100)return '';
 const items=Array.from({length:pages},(_,i)=>i+1).map(n=>n===page
   ? '<span aria-current="page">'+n+'</span>'
   : '<a href="'+pathFor(n)+'">'+n+'</a>');
 return '<details class="opg-pages"><summary>'+escape(label)+' · <bdi>1–'+pages+
  '</bdi></summary><nav aria-label="'+escape(label)+'">'+items.join(' ')+'</nav></details>';
};
