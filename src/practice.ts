// Included ONLY for the private, static practice site. No network or Google auth.
import {blankPage,defaultDraft,Problem,categoryOf,transition,issue,policyVersion,safeUrl} from './model.ts'
import type {Entry} from './model.ts'
const sample={...defaultDraft(),category:'告白',pages:['你笑起來，\n很像夏天。','下次放學，\n一起去吃冰吧！'].map(text=>({...blankPage(),text}))}
const items:Entry[]=[{id:'VD-'+crypto.randomUUID().replaceAll('-',''),code:'VD-000001',time:new Date().toISOString(),student:true,detectedStudent:true,rev:1,status:'pending',draft:structuredClone(sample),original:sample}]
const receipts=new Map<string,{id:string;code:string}>()
export async function practice(route:string,token?:string,b:any={}):Promise<any>{
  if(route==='config')return {demo:true,clientId:''}
  if(route==='news')return {}
  const admin=token==='editor',student=token==='student'
  if(!token||!['visitor','student','editor'].includes(token))throw new Problem('請先登入。',401)
  if(route==='me')return {admin,student,email:student?'11011111@std.tcfsh.tc.edu.tw':token+'@example.invalid'}
  if(route==='submit'){
    const prior=receipts.get(token+b.requestId)
    if(prior)return {...prior,stored:true}
    if(!b.agreed||b.policy!==policyVersion||b.website||issue(b.draft,student))throw new Problem('請重新確認稿件和版規。')
    const id='VD-'+crypto.randomUUID().replaceAll('-','')
    const code='VD-'+String(items.length+1).padStart(6,'0')
    receipts.set(token+b.requestId,{id,code})
    items.unshift({id,code,rev:1,status:'pending',student,detectedStudent:student,time:new Date().toISOString(),draft:b.draft,original:b.draft})
    return {stored:true,id,code}
  }
  if(!admin)throw new Problem('請使用測試小編。',403)
  if(route==='list')return {items:items.slice(b.offset,b.offset+40),more:items.length>b.offset+40}
  const it=items.find(item=>item.id===b.id)
  if(!it)throw new Problem('找不到這一篇。')
  if(route==='media')return it.original.pages[b.index].media
  if(route!=='review'||b.rev!==it.rev)throw new Problem('請重讀稿件。',409)
  const status=transition(it.status,b.action,!!categoryOf(it.draft).special)
  if(status==='published'&&b.postUrl&&!safeUrl(b.postUrl))throw new Problem('請填寫正確網址。')
  if(['save','approve','resolve'].includes(b.action)){
    const draft={...b.draft,pages:b.draft.pages.map((page:any,i:number)=>({...page,media:it.original.pages[page.sourceIndex??i]?.media}))}
    if(issue(draft,b.student,true))throw new Problem('請檢查編輯結果。')
    it.student=b.student
    it.draft=draft
  }
  it.status=status;it.rev++;it.postUrl=status==='published'?b.postUrl:''
  it.publishedAt=status==='published'?new Date().toISOString():undefined
  return {...it}
}
