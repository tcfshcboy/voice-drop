import {createRemoteJWKSet,jwtVerify} from 'jose'
import {categoryOf,issue,transition,safeUrl,textOf,policyVersion,Problem} from '../src/model.ts'
import type {Draft,Page,Entry,Action,User,Asset} from '../src/model.ts'

export type Principal=User & {subject:string}
export type Store=(command:string,args:Record<string,unknown>)=>Promise<any>
type Config={clientId:string; adminSub:string; schoolDomain:string; demo:boolean; store:Store; identify?:(token:string)=>Promise<Principal>}

const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
export async function google(token:string,config:Config):Promise<Principal>{
  const {payload}=await jwtVerify(token,keys,{audience:config.clientId,algorithms:['RS256'],
    issuer:['accounts.google.com','https://accounts.google.com'],requiredClaims:['sub','email','exp','iat']})
  if(payload.email_verified!==true||typeof payload.email!=='string'||!payload.sub)throw new Error('Unverified')
  const email=payload.email.toLowerCase()
  const student=email.endsWith('@std.tcfsh.tc.edu.tw') && payload.hd===config.schoolDomain
  return {email,student,subject:payload.sub,admin:payload.sub===config.adminSub}
}
function demand(ok:unknown,msg:string,status=400):asserts ok{
  if(!ok)throw new Problem(msg,status)
}
function validFile(a:Asset){
  const s=a.data!
  if(typeof s!=='string'||s.length%4||!/^[a-zA-Z0-9+/]+={0,2}$/.test(s))return false
  const head=atob(s.slice(0,64))
  const signatures:Record<string,boolean>={
    'image/jpeg':head.startsWith('\xff\xd8\xff'),
    'image/png':head.startsWith('\x89PNG\r\n\x1a\n'),
    'image/gif':/^GIF8[79]a/.test(head),
    'image/webp':head.startsWith('RIFF')&&head.slice(8,12)==='WEBP',
    'video/mp4':head.slice(4,8)==='ftyp'&&!/^(qt  |heic|avif)/.test(head.slice(8,12)),
    'video/webm':head.startsWith('\x1aE\xdf\xa3')&&head.includes('webm')
  }
  return signatures[a.type]===true
}
// Never pass user-provided storage keys, HTML, identities or arbitrary fields to the bridge.
export function cleanDraft(input:Draft,student:boolean,old?:Draft):Draft{
  demand(input&&Array.isArray(input.pages)&&input.pages.length<=2,'投稿格式錯誤。')
  const {category,sub,plate,videoUrl}=input
  const pages=input.pages.map((p,i):Page=>{
    demand(p&&typeof p.text==='string','缺少版面。')
    const page:Page={text:p.text,font:p.font,align:p.align,size:p.size}
    if(old) {
      const stored=old.pages[i]?.media
      demand(!!stored===!!p.media,'不能在審稿時改動原附件。')
      if(stored)page.media=stored
    } else if(p.media) {
      demand(typeof p.media.data==='string','附件未傳送完成。')
      page.media={data:p.media.data,type:p.media.type}
    }
    return page
  })
  if(old)demand(pages.length===old.pages.length&&category===old.category&&sub===old.sub,'無法變更原稿分類或版數。')
  const draft={category,sub,plate,pages,videoUrl}
  const err=issue(draft,student,!!old)
  demand(!err,err)
  if(!old)for(const p of pages)if(p.media)demand(validFile(p.media),'附件格式與檔案不符。')
  return draft
}
async function readJson(req:Request) {
  const limit=14_100_000
  demand(req.headers.get('content-type')?.split(';')[0]==='application/json','格式不符。',415)
  demand(Number(req.headers.get('content-length')||0)<=limit,'附件合計不得超過 10 MiB。',413)
  const reader=req.body?.getReader()
  demand(reader,'沒有收到資料。')
  let n=0,str=''
  const decoder=new TextDecoder()
  for(;;){
    const chunk=await reader.read()
    if(chunk.done)break
    n+=chunk.value.length
    if(n>limit){await reader.cancel();throw new Problem('附件合計不得超過 10 MiB。',413)}
    str+=decoder.decode(chunk.value,{stream:true})
  }
  try{return JSON.parse(str+decoder.decode())}catch{throw new Problem('投稿資料格式不正確。')}
}
function json(data:unknown,status=200){
  return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
}
const receiptPattern=/^VD-[0-9a-f]{32}$/
export async function api(req:Request,config:Config):Promise<Response>{
  try {
    const url=new URL(req.url),route=url.pathname
    if(route==='/api/config'&&req.method==='GET')return json({demo:config.demo,clientId:config.clientId})
    if(route==='/api/news'&&req.method==='GET')return json(await config.store('news',{}))
    demand(req.method==='POST','請求方式有誤。',405)
    const origin=req.headers.get('origin')
    demand(!origin||origin===url.origin,'請由投稿網站操作。',403)
    const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1]
    demand(token,'請先登入。',401)
    let user:Principal
    try{user=await (config.identify?.(token)??google(token,config))}
    catch{throw new Problem('登入已過期，請用同一帳戶重新登入。',401)}
    const {email,student,admin,subject}=user
    if(route==='/api/me')return json({email,student,admin})
    if(route==='/api/submit'){
      const b=await readJson(req)
      demand(b?.agreed===true&&b.policy===policyVersion&&!b.website,'請先閱讀並同意現行規則。')
      demand(typeof b.requestId==='string'&&/^[a-f0-9]{32}$/.test(b.requestId),'請求編號不正確。')
      const draft=cleanDraft(b.draft,student)
      const answer=await config.store('submit',{draft,subject,student,email,content:textOf(draft),policy:b.policy,requestId:b.requestId})
      demand(answer?.stored===true&&receiptPattern.test(answer.id),'尚未確認收件，請以原編號重試。',503)
      return json({id:answer.id,stored:true})
    }
    demand(admin,'此帳戶沒有小編權限。',403)
    const b=await readJson(req)
    if(route==='/api/list'){
      const offset=Number(b?.offset??0)
      demand(Number.isSafeInteger(offset)&&offset>=0,'頁碼錯誤。')
      return json(await config.store('list',{offset}))
    }
    demand(typeof b?.id==='string'&&receiptPattern.test(b.id),'稿號錯誤。')
    if(route==='/api/media'){
      demand([0,1].includes(b.index),'附件編號錯誤。')
      return json(await config.store('media',{id:b.id,index:b.index}))
    }
    demand(route==='/api/review','找不到此操作。',404)
    const old:Entry=await config.store('get',{id:b.id})
    demand(old.rev===b.rev,'其他裝置已修改，請重新整理。',409)
    const action:Action=b.action
    const status=transition(old.status,action,!!categoryOf(old.draft).special)
    const draft=['save','approve','resolve'].includes(action)?cleanDraft(b.draft,old.student,old.draft):old.draft
    if(action==='publish')demand(typeof b.postUrl==='string'&&safeUrl(b.postUrl),'請貼上已發布的網址。')
    return json(await config.store('review',{id:b.id,rev:b.rev,status,draft,postUrl:action==='publish'?b.postUrl:''}))
  } catch(err){
    if(err instanceof Problem)return json({error:err.message},err.status)
    return json({error:'未取得後端確認。請保留原稿，稍後再試。'},503)
  }
}
export type Env={GAS_URL:string; GAS_SECRET:string; GOOGLE_CLIENT_ID:string; ADMIN_SUB:string; SCHOOL_HD?:string}
export function production(env:Env):Config {
  if(!env.GOOGLE_CLIENT_ID||!env.ADMIN_SUB||env.GAS_SECRET?.length<32||!env.GAS_SECRET||
      !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(env.GAS_URL))throw new Error('Missing production configuration')
  return {clientId:env.GOOGLE_CLIENT_ID,adminSub:env.ADMIN_SUB,schoolDomain:env.SCHOOL_HD||'std.tcfsh.tc.edu.tw',demo:false,
    store:async(command,args)=>{
      const r=await fetch(env.GAS_URL,{method:'POST',redirect:'follow',signal:AbortSignal.timeout(45000),
        body:JSON.stringify({command,args,secret:env.GAS_SECRET})})
      if(!r.ok)throw new Error('Bridge unavailable')
      const body:any=await r.json()
      if(!body.ok||!body.data){
        if([404,409,429].includes(body.status))throw new Problem(body.error,body.status)
        throw new Error('Incomplete operation')
      }
      return body.data
    }}
}
