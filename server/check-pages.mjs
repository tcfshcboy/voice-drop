import {readFileSync,existsSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const [dir,base]=process.argv.slice(2)
assert.ok(['/voice-drop/','/voice-drop/check/'].includes(base))
const preview=base.endsWith('check/')
const read=file=>readFileSync(join(dir,file),'utf8')
const html=read('index.html')
assert.ok(!html.includes('location.replace'))
const asset=ext=>{
  const url=Array.from(html.matchAll(/(?:src|href)="([^"]+)"/g),x=>x[1]).find(x=>x.endsWith(ext))
  assert.ok(url?.startsWith(base+'assets/'),String(url))
  return read(url.slice(base.length))
}
const js=asset('.js'),css=asset('.css')
assert.ok(js.includes('不論靠北或告白，快速「稿定」!')&&js.includes('https://voice-drop-tcfsh.rubymidge512.chatgpt.site/api/live/'))
assert.equal(js.includes('隔離驗收'),preview)
assert.equal(js.includes('檢查模擬審稿'),preview)
assert.equal(js.includes('GAS_SECRET'),false)
assert.equal(js.includes('script.google.com/macros'),false)
assert.equal(readdirSync(join(dir,'assets')).some(x=>x.startsWith('practice-')),preview)
assert.equal(readdirSync(dir,{recursive:true}).some(name=>name.startsWith('.')||name.endsWith('.map')),false)
for(const name of ['privacy','terms']){
  const policy=read(name+'.html')
  assert.ok(policy.includes('href="./"')&&!policy.includes('href="/'))
}
for(const name of ['AbbrFesFont','ThePeakFontBeta_V0_102','Huninn','Iansui']){
  const font='fonts/'+name+'.ttf'
  assert.ok(css.includes(base+font)&&existsSync(join(dir,font)),font)
}
for(let i=1;i<=11;i++)assert.ok(existsSync(join(dir,'plates',i+'.png')))
console.log('Verified',base,'entry, backend, bundle mode, policies, fonts and plates')
