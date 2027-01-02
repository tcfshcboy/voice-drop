import {createRemoteJWKSet,jwtVerify} from 'jose'
import {categoryOf,issue,transition,safeUrl,textOf,policyVersion,Problem,sizeError,wireLimit} from '../src/model.ts'
import type {Draft,Page,Entry,Action,User,Asset} from '../src/model.ts'

export type Principal=User & {subject:string}
export type Store=(command:string,args:Record<string,unknown>)=>Promise<any>
type Config={clientId:string; adminSub:string; adminGmail?:string; schoolDomain:string; demo:boolean; qaOnly?:boolean; store:Store; identify?:(token:string)=>Promise<Principal>}

const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
export function schoolIdentity(email:string,hd:unknown,domain='std.tcfsh.tc.edu.tw'){
  return /^[^@\s]+@std\.tcfsh\.tc\.edu\.tw$/i.test(email)&&hd===domain
}
export async function google(token:string,config:Config):Promise<Principal>{
  const {payload}=await jwtVerify(token,keys,{audience:config.clientId,algorithms:['RS256'],
    issuer:['accounts.google.com','https://accounts.google.com'],requiredClaims:['sub','email','exp','iat']})
  if(payload.email_verified!==true||typeof payload.email!=='string'||!payload.sub)throw new Error('Unverified')
  const email=payload.email.toLowerCase()
  const student=schoolIdentity(email,payload.hd,config.schoolDomain)
  const admin=config.adminSub?payload.sub===config.adminSub:!!config.adminGmail&&email===config.adminGmail&&email.endsWith('@gmail.com')
  return {email,student,subject:payload.sub,admin}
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
  const sources=new Set<number>()
  const pages=input.pages.map((p,i):Page=>{
    demand(p&&typeof p.text==='string','缺少版面。')
    const page:Page={text:p.text,font:p.font,align:p.align,size:p.size}
    if(old) {
      const index=p.sourceIndex===undefined?i:p.sourceIndex
      demand(Number.isInteger(index)&&index>=0&&index<old.pages.length&&!sources.has(index),'原稿版次不正確。')
      sources.add(index)
      page.sourceIndex=index
      const stored=old.pages[index]?.media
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
  const limit=wireLimit
  demand(req.headers.get('content-type')?.split(';')[0]==='application/json','格式不符。',415)
  demand(Number(req.headers.get('content-length')||0)<=limit,sizeError,413)
  const reader=req.body?.getReader()
  demand(reader,'沒有收到資料。')
  let n=0,str=''
  const decoder=new TextDecoder()
  for(;;){
    const chunk=await reader.read()
    if(chunk.done)break
    n+=chunk.value.length
    if(n>limit){await reader.cancel();throw new Problem(sizeError,413)}
    str+=decoder.decode(chunk.value,{stream:true})
  }
  try{return JSON.parse(str+decoder.decode())}catch{throw new Problem('投稿資料格式不正確。')}
}
function json(data:unknown,status=200){
  return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
}
const receiptPattern=/^VD-[0-9a-f]{32}$/
export const pagesOrigin='https://tcfshcboy.github.io'
export async function api(req:Request,config:Config):Promise<Response>{
  const origin=req.headers.get('origin')
  const url=new URL(req.url)
  if(origin&&origin!==url.origin&&origin!==pagesOrigin)return json({error:'請由投稿網站操作。'},403)
  if(origin!==pagesOrigin)return handle(req,config)
  const cors=new Headers({'Access-Control-Allow-Origin':pagesOrigin,'Vary':'Origin','Cache-Control':'no-store'})
  const method=/^\/api\/(config|news)$/.test(url.pathname)?'GET':
    /^\/api\/(me|submit|validate|list|review|media)$/.test(url.pathname)?'POST':''
  if(!method)return json({error:'找不到此操作。'},404)
  if(req.method==='OPTIONS'){
    const requested=req.headers.get('access-control-request-headers')||''
    if(req.headers.get('access-control-request-method')!==method||
       (requested&&requested.toLowerCase().split(',').some(h=>!['authorization','content-type'].includes(h.trim()))))
      return json({error:'不支援此要求。'},403)
    cors.set('Vary','Origin, Access-Control-Request-Method, Access-Control-Request-Headers')
    cors.set('Access-Control-Allow-Methods',method)
    cors.set('Access-Control-Allow-Headers','Authorization, Content-Type')
    cors.set('Access-Control-Max-Age','600')
    return new Response(null,{status:204,headers:cors})
  }
  const result=req.method===method?await handle(req,config):json({error:'請求方式有誤。'},405)
  cors.forEach((value,name)=>result.headers.set(name,value))
  return result
}
async function handle(req:Request,config:Config):Promise<Response>{
  try {
    const url=new URL(req.url),route=url.pathname
    if(route==='/api/config'&&req.method==='GET')return json({demo:config.demo,clientId:config.clientId})
    if(route==='/api/news'&&req.method==='GET')return json(await config.store('news',{}))
    demand(req.method==='POST','請求方式有誤。',405)
    const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1]
    demand(token,'請先登入。',401)
    let user:Principal
    try{user=await (config.identify?.(token)??google(token,config))}
    catch{throw new Problem('登入已過期，請用同一帳戶重新登入。',401)}
    const {email,student,admin,subject}=user
    if(config.qaOnly)demand(admin,'此測試站只開放指定的粉專 Google 帳號。',403)
    if(route==='/api/me')return json({email,student,admin})
    if(route==='/api/submit'||route==='/api/validate'){
      if(route==='/api/validate')demand(admin,'預檢只開放粉專帳號。',403)
      const b=await readJson(req)
      demand(b?.agreed===true&&b.policy===policyVersion&&!b.website,'請先閱讀並同意現行規則。')
      demand(typeof b.requestId==='string'&&/^[a-f0-9]{32}$/.test(b.requestId),'請求編號不正確。')
      const draft=cleanDraft(b.draft,student)
      // Pages rollout check. Never allocate a receipt or send test data to Drive.
      if(route==='/api/validate')return json({validated:true,pages:draft.pages.length})
      const answer=await config.store('submit',{draft,subject,student,email,content:textOf(draft),policy:b.policy,requestId:b.requestId})
      demand(answer?.stored===true&&receiptPattern.test(answer.id),'尚未確認收件，請以原編號重試。',503)
      return json({id:answer.id,code:answer.code,stored:true})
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
    const editing=['save','approve','resolve'].includes(action)
    const label=editing&&b.student!==undefined?b.student:old.student
    demand(typeof label==='boolean','投稿身分不正確。')
    const draft=editing?cleanDraft(b.draft,label,old.original):old.draft
    if(action==='publish'&&b.postUrl!==undefined&&b.postUrl!=='')demand(typeof b.postUrl==='string'&&safeUrl(b.postUrl),'貼文網址不正確。')
    return json(await config.store('review',{id:b.id,rev:b.rev,status,draft,student:label,postUrl:action==='publish'?b.postUrl||'':''}))
  } catch(err){
    if(err instanceof Problem)return json({error:err.message},err.status)
    return json({error:'未取得後端確認。請保留原稿，稍後再試。'},503)
  }
}
export type Env={GAS_URL:string; GAS_SECRET:string; GOOGLE_CLIENT_ID:string; ADMIN_SUB?:string; ADMIN_GMAIL?:string; SCHOOL_HD?:string; QA_ONLY?:string}
export function production(env:Env):Config {
  if(!env.GOOGLE_CLIENT_ID||(!env.ADMIN_SUB&&!/^[a-z0-9.]+@gmail\.com$/.test(env.ADMIN_GMAIL||''))||env.GAS_SECRET?.length<32||!env.GAS_SECRET||
      !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(env.GAS_URL))throw new Error('Missing production configuration')
  return {qaOnly:env.QA_ONLY==='1',clientId:env.GOOGLE_CLIENT_ID,adminSub:env.ADMIN_SUB||'',adminGmail:env.ADMIN_GMAIL,schoolDomain:env.SCHOOL_HD||'std.tcfsh.tc.edu.tw',demo:false,
    store:async(command,args)=>{
      const r=await fetch(env.GAS_URL,{method:'POST',redirect:'follow',signal:AbortSignal.timeout(100000),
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
