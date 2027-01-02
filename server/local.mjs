import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {api,production} from './api.ts'

const demo=process.argv.includes('--demo')
const config=demo?(await import('./sandbox.mjs')).sandbox().config:production(process.env)
const port=Number(process.env.PORT||43787)
const types={css:'text/css',js:'text/javascript',html:'text/html; charset=utf-8',png:'image/png',ttf:'font/ttf',txt:'text/plain'}
const host='127.0.0.1:'+port
const server=createServer(async(req,res)=>{
  try{
    if(req.headers.host!==host){res.writeHead(403).end();return}
    const url=new URL(req.url,'http://'+host)
    if(url.pathname.startsWith('/api/')){
      const result=await api(new Request(url,{method:req.method,headers:req.headers,
        ...(req.method==='POST'?{body:req,duplex:'half'}:{})}),config)
      res.writeHead(result.status,Object.fromEntries(result.headers))
      res.end(Buffer.from(await result.arrayBuffer()))
      return
    }
    const name=url.pathname==='/'?'index.html':url.pathname.slice(1)
    if(!/^((index|privacy|terms)\.html|(assets|plates|fonts)\/[\w.-]+\.(png|ttf|txt|js|css))$/.test(name))throw Error()
    const content=await readFile(new URL('../dist/'+name,import.meta.url))
    res.writeHead(200,{'Content-Type':types[name.split('.').pop()],'Cache-Control':'no-store'})
    res.end(content)
  }catch{res.writeHead(404).end()}
})
server.listen(port,'127.0.0.1',()=>console.log('http://'+host+'/',demo?'isolated demo':'Google storage'))
