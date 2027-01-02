export type Category = {
  id:string; title:string; max:number; color:string; hint:string
  pair?:number[]; choices?:number[]; plate?:number; special?:boolean
}
export const categories:Category[] = [
  {id:'靠北',title:'靠北',max:60,color:'#ffce61',hint:'有話直說，不吐不快',pair:[1,2]},
  {id:'告白',title:'告白',max:60,color:'#ff93c8',hint:'青春怎能留白？',pair:[3,4]},
  {id:'詩文',title:'詩文',max:120,color:'#72e4ee',hint:'留一首詩給今天',plate:5},
  {id:'遺失物',title:'遺失物',max:150,color:'#91baff',hint:'協尋或招領',choices:[8,9]},
  {id:'限動',title:'限動／轉發',max:60,color:'#c6a4ff',hint:'由小編特別處理',special:true},
  {id:'問答',title:'問答／民調',max:60,color:'#89ebb1',hint:'大家怎麼看？',choices:[7,6]},
  {id:'生日',title:'生日快樂',max:60,color:'#ffad66',hint:'把祝福送給壽星',plate:10},
  {id:'假訊息',title:'假訊息回報',max:60,color:'#ff8b87',hint:'提供線索，協助查證',special:true},
]
export const prompts:Record<string,string>={
  靠北:'靠北是門藝術，\n酸也可以很有風度！',
  告白:'青春怎能留白？\n三年別忘告白！',
  詩文:'都說一鳴驚人，\n就看你怎樣以詩圈粉！',
  遺失物:'失主不想變施主，\n記得關注此服務！',
  限動:'都說好事傳千里 (?\n必須給它即時傳出去 !',
  問答:'不怕你問 只怕你一失神，\n就已築起 千行蓋樓文！',
  生日:'當玩膩了蛋糕、蠟燭、刮鬍泡，\n還有什麼祝福比上靠北更「終生難忘」！',
  假訊息:'歡迎針對虛假訊息進行回報，\n小編將盡速處理！'
}
export const plates=['特別處理','一中生投稿','訪客投稿','一中生告白','訪客告白','串詩文','串民調','串問答','遺失物協尋','遺失物招領','生日快樂','串新聞']
// Append only, because saved drafts store the index. Include a licensed @font-face in style.css.
export const fonts=[
  {name:'粉圓',family:'Huninn'},
  {name:'芫荽',family:'Iansui'},
  {name:'系統黑體',family:'sans-serif'},
  {name:'生活',family:'AbbrFes',literal:true},
  {name:'隨峰',family:'ThePeak'}
]
export const policyVersion='v4-03'
export const maxMiB=16
export const maxBytes=maxMiB*1024*1024
export const wireLimit=4*Math.ceil(maxBytes/3)+131072
export const sizeError='本篇附件合計超過 '+maxMiB+' MiB，請縮小檔案或改貼連結。'
export const accepted=['image/jpeg','image/png','image/gif','image/webp','video/mp4','video/webm']
export type Asset={type:string; data?:string; key?:string}
export type Page={text:string; font:number; align:number; size:number; media?:Asset; sourceIndex?:number}
export type Draft={category:string; sub:number; plate:number; pages:Page[]; videoUrl:string}
export type User={email:string; student:boolean; admin:boolean}
export type Action='save'|'approve'|'return'|'archive'|'reopen'|'publish'|'resolve'|'unpublish'
export const statuses={pending:'待審',approved:'待發布',returned:'已退件',published:'已發布',resolved:'已處理',archived:'已移除'}
export type Status=keyof typeof statuses
export type Entry={id:string; code?:string; time:string; student:boolean; detectedStudent?:boolean; rev:number; status:Status; draft:Draft; original:Draft; postUrl?:string; publishedAt?:string}
export function shortCode(it:Pick<Entry,'id'|'code'>){return it.code||it.id.slice(0,11).toUpperCase()}
export type News={title:string; content:string; date:string}
export const blankPage=():Page=>({text:'',font:0,align:1,size:92})
export const defaultDraft=():Draft=>({category:'',sub:0,plate:0,pages:[blankPage()],videoUrl:''})
export const categoryOf=(d:Draft)=>categories.find(c=>c.id===d.category)!
export const textOf=(d:Draft)=>d.pages.filter(p=>!p.media).map(p=>p.text).join('\n')
export const count=(d:Draft)=>d.pages.reduce((n,p)=>n+(p.media?0:p.text.length),0)
export function plateFor(d:Draft,student:boolean) {
  const cat=categoryOf(d)
  return cat.special?0:d.plate||cat.pair?.[student?0:1]||cat.plate||d.sub
}
export function conflict(n:number,student:boolean){return (student?[2,4]:[1,3]).includes(n)}
export function safeUrl(s:string){
  try {
    const u=new URL(s)
    return s.length<=2048 && /^https?:\/\//i.test(s) && !u.username && !u.password && !/\s/.test(s)
  } catch {return false}
}
export function alerts(d:Draft){
  const tags=[]
  if(categoryOf(d).special)tags.push('特別處理')
  if(d.pages.some(p=>p.media)||d.videoUrl)tags.push('核對附件／連結')
  if(/09(?:[\s-]*\d){8}|[@＠][\w.-]+|https?:\/\/|www\./i.test(textOf(d)))tags.push('檢查個資')
  return tags
}
export function issue(d:Draft,student:boolean,editor=false):string {
  const c=categoryOf(d)
  if(!c || !(c.choices?c.choices.includes(d.sub):d.sub===0))return '請選擇分類及子類型。'
  if(!Number.isInteger(d.plate)||!plates[d.plate]||((!editor||c.special)&&d.plate!==0)||conflict(plateFor(d,student),student))return '底板與身分不符，請改用自動選板。'
  if(typeof d.videoUrl!=='string'||(d.videoUrl&&!safeUrl(d.videoUrl)))return '請提供有效的 http 或 https 外部連結。'
  if(!Array.isArray(d.pages)||d.pages.length<1||d.pages.length>2)return '每篇須有一至兩版。'
  let bytes=0
  for(const p of d.pages){
    if(!p||typeof p.text!=='string'||!Number.isInteger(p.font)||!fonts[p.font]||![0,1,2].includes(p.align)||![56,72,92].includes(p.size))return '版面格式有誤。'
    if((!editor&&p.font!==0)||(c.special&&(p.font!==0||p.align!==1||p.size!==92)))return '此版面不支援自訂字體或樣式。'
    if(p.media){
      if(p.text||!accepted.includes(p.media.type)||(!p.media.key&&!p.media.data))return '請選取支援的附件。'
      if(p.media.data) bytes+=p.media.data.length*3/4-(p.media.data.endsWith('==')?2:p.media.data.endsWith('=')?1:0)
    }else if(!p.text.trim())return '請填寫每一版的文字，或選擇附件。'
  }
  if(bytes>maxBytes)return sizeError
  if(count(d)>c.max)return '超過 '+c.max+' 字限制，請縮短內容。'
  return ''
}
export class Problem extends Error {
  status:number
  constructor(message:string,status=400){super(message);this.status=status}
}
export function transition(old:Status,action:Action,special:boolean):Status {
  if(action==='reopen'&&old!=='pending'&&old!=='published')return 'pending'
  if(action==='publish'&&old==='approved'&&!special)return 'published'
  if(action==='unpublish'&&old==='published'&&!special)return 'approved'
  if(old==='pending'){
    if(action==='save')return 'pending'
    if(action==='approve'&&!special)return 'approved'
    if(action==='return')return 'returned'
    if(action==='archive')return 'archived'
    if(action==='resolve'&&special)return 'resolved'
  }
  throw new Problem('稿件狀態已改變，請重新整理。',409)
}
