import {api,production} from './api.ts'
import type {Env} from './api.ts'
export default {
  async fetch(request:Request,env:Env & {ASSETS:{fetch:(r:Request)=>Promise<Response>}}){
    if(!new URL(request.url).pathname.startsWith('/api/'))return env.ASSETS.fetch(request)
    try{return await api(request,production(env))}
    catch{return Response.json({error:'尚未完成服務設定。'},{status:503})}
  }
}
