/** Build the Sites worker only after vite build --mode live. */
import {buildSync} from 'esbuild'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const src=fileURLToPath(new URL('../',import.meta.url))
const dist=resolve(process.argv[2]||'dist')
const read=name=>readFileSync(resolve(dist,'client',name),'utf8')
const pages={'/':read('index.html'),'/privacy.html':read('privacy.html'),'/terms.html':read('terms.html')}
const js=read(pages['/'].match(/src="\/(assets\/[\w.-]+\.js)"/)[1])
if(!js.includes('/api/live/')||!js.includes('不論靠北或告白，快速「稿定」!')||js.includes('把想說的話，交給糰子'))throw Error('Live build expected')
const contents=`
import {api,production} from './server/api.ts'
const pages=${JSON.stringify(pages)}
const prefix='/api/live/'
export default {
 async fetch(request,env){
   const url=new URL(request.url),path=url.pathname
   if(path.startsWith(prefix)){
     if(!/^[a-z]+$/.test(path.slice(prefix.length)))return new Response(null,{status:404})
     url.pathname='/api/'+path.slice(prefix.length)
     try{return await api(new Request(url.toString(),request),production({...env,QA_ONLY:'0'}))}
     catch{return Response.json({error:'服務暫時無法連線。'},{status:503})}
   }
   if(path.startsWith('/api/'))return Response.json({error:'測試已結束。請重新開啟投稿首頁。'},{status:410})
   if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405})
   const html=pages[path==='/index.html'?'/':path]
   if(html)return new Response(request.method==='HEAD'?null:html,{headers:{
      'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
      'X-Content-Type-Options':'nosniff','Cross-Origin-Opener-Policy':'same-origin-allow-popups',
      'Content-Security-Policy':"frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
   }})
   if(['/qa','/qa/','/qa/index.html'].includes(path))return Response.redirect(url.origin+'/',302)
   if(env.ASSETS&&/^\\/(assets|fonts|plates)\\//.test(path))return env.ASSETS.fetch(request)
   return new Response('Not found',{status:404})
 }
}
`
const bundle=buildSync({stdin:{contents,resolveDir:src,loader:'ts'},bundle:true,format:'esm',platform:'browser',target:'es2022',write:false,minify:true})
mkdirSync(resolve(dist,'server'),{recursive:true})
writeFileSync(resolve(dist,'server/index.js'),bundle.outputFiles[0].contents)
console.log('Live Worker',bundle.outputFiles[0].contents.length)
