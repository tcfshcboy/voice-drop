// Included ONLY for the private, static practice site. No network or Google auth.
import {Problem,categoryOf,transition,issue,policyVersion,safeUrl} from './model.ts'
import type {Entry} from './model.ts'
const items:Entry[]=[]
const receipts=new Map<string,string>()
export async function practice(route:string,token?:string,b:any={}):Promise<any>{
  if(route==='config')return {demo:true,clientId:''}
  if(route==='news')return {}
  const admin=token==='editor',student=token==='student'
  if(!token||!['visitor','student','editor'].includes(token))throw new Problem('請先登入。',401)
  if(route==='me')return {admin,student,email:token+'@example.invalid'}
  if(route==='submit'){
    const prior=receipts.get(token+b.requestId)
    if(prior)return {id:prior,stored:true}
    if(!b.agreed||b.policy!==policyVersion||b.website||issue(b.draft,student))throw new Problem('請重新確認稿件和版規。')
    const id='VD-'+crypto.randomUUID().replaceAll('-','')
    receipts.set(token+b.requestId,id)
    items.unshift({id,rev:1,status:'pending',student,time:new Date().toISOString(),draft:b.draft,original:b.draft})
    return {stored:true,id}
  }
  if(!admin)throw new Problem('請使用測試小編。',403)
  if(route==='list')return {items:items.slice(b.offset,b.offset+40),more:items.length>b.offset+40}
  const it=items.find(item=>item.id===b.id)
  if(!it)throw new Problem('找不到這一篇。')
  if(route==='media')return it.original.pages[b.index].media
  if(route!=='review'||b.rev!==it.rev)throw new Problem('請重讀稿件。',409)
  const status=transition(it.status,b.action,!!categoryOf(it.draft).special)
  if(status==='published'&&!safeUrl(b.postUrl))throw new Problem('請填寫正確網址。')
  if(['save','approve','resolve'].includes(b.action)){
    const draft={...b.draft,pages:b.draft.pages.map((page:any,i:number)=>({...page,media:it.original.pages[i]?.media}))}
    if(issue(draft,it.student,true))throw new Problem('請檢查編輯結果。')
    it.draft=draft
  }
  it.status=status;it.rev++;it.postUrl=b.postUrl
  return {...it}
}
