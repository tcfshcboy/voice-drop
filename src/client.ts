import {Problem,maxBytes,accepted,sizeError} from './model.ts'
import type {Asset,User} from './model.ts'
export type Login={token:string; user:User}
export type Config={demo:boolean;clientId:string}
export async function request<T>(route:string,token?:string,data:unknown={}):Promise<T>{
  if(import.meta.env.MODE==='practice')return (await import('./practice.ts')).practice(route,token,data)
  let res:Response, body:any
  try {
    const base=import.meta.env.MODE==='live'?'/api/live/':'/api/'
    res=await fetch(base+route,{
      signal:AbortSignal.timeout(130000),cache:'no-store',
      ...(token?{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(data)}:{})
    })
    body=await res.json()
  } catch {throw new Problem('無法確認伺服器回應，請檢查連線。',503)}
  if(!res.ok||!body||body.error)throw new Problem(body?.error||'未取得確認。',res.status||503)
  return body as T
}
export function readFile(file:File):Promise<Asset>{
  if(!file.size)throw new Error('檔案是空的，請重新選擇。')
  if(file.size>maxBytes)throw new Error(sizeError)
  if(!accepted.includes(file.type))throw new Error('請使用 JPG、PNG、GIF、WebP、MP4 或 WebM。')
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve({type:file.type,data:String(reader.result).split(',')[1]})
    reader.onerror=()=>reject(new Error('讀取失敗，請再試一次。'))
    reader.readAsDataURL(file)
  })
}
export function errorText(e:unknown){return e instanceof Error?e.message:'操作未完成。'}
export const newId=()=>crypto.randomUUID().replaceAll('-','')
