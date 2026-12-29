'use strict';
// Offline only. Uses the same WebP encoder and cap as the editor.
// With Playwright and Chromium installed: node scripts/prepare-blog-images.cjs OUT FILE...
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');

async function main([out, ...files]) {
  if (!files.length) throw Error('Usage: node scripts/prepare-blog-images.cjs OUT FILE...');
  const {chromium} = require('playwright');
  const types = {png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif'};
  const codec = await fs.readFile(path.join(__dirname, '../src/utils/compressBlogImage.js'),'utf8');
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {});
  try {
    const page = await browser.newPage({offline:true});
    await page.addScriptTag({content:codec.replace(/^export /gm,'')});
    await fs.mkdir(out,{recursive:true});
    for (const file of files) {
      const type = types[path.extname(file).slice(1).toLowerCase()];
      const stat = await fs.stat(file);
      if (!type || !stat.isFile() || !stat.size || stat.size>24*1024*1024) throw Error('Unsupported file: '+file);
      const b64=(await fs.readFile(file)).toString('base64');
      const encoded = await page.evaluate(async ({b64,type})=>{
        const input=new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type});
        const output=await compressBlogImage(input);
        const decoded=await createImageBitmap(output);
        const {width,height}=decoded;
        decoded.close();
        const bytes=new Uint8Array(await output.arrayBuffer());
        let binary='';
        for(let i=0;i<bytes.length;i+=0x4000) binary+=String.fromCharCode(...bytes.subarray(i,i+0x4000));
        return {base64:btoa(binary),type:output.type,width,height};
      },{b64,type});
      const data=Buffer.from(encoded.base64,'base64');
      const ext=Object.keys(types).find(name=>types[name]===encoded.type);
      if(!ext || !data.length || data.length>150000) throw Error('Unsafe result: '+file);
      const hash=createHash('sha256').update(data).digest('hex');
      const dest=path.join(out,hash+'.'+ext);
      try { await fs.writeFile(dest,data,{flag:'wx'}); }
      catch(e) { if(e.code!=='EEXIST' || !(await fs.readFile(dest)).equals(data)) throw e; }
      console.log(JSON.stringify({file,dest,width:encoded.width,height:encoded.height,bytes:data.length}));
    }
  } finally {
    await browser.close();
  }
}
main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
