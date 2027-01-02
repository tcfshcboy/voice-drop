import {test} from 'node:test'
import assert from 'node:assert/strict'
import {api,pagesOrigin} from '../server/api.ts'
import {blankPage,defaultDraft,policyVersion} from '../src/model.ts'
import {sandbox} from '../server/sandbox.mjs'

const base='https://api.example.org/api/'
const draft={...defaultDraft(),category:'告白',pages:[{...blankPage(),text:'跨站驗證'}]}
const body={requestId:'5'.repeat(32),policy:policyVersion,agreed:true,draft}
function call(db,path,{method='POST',origin=pagesOrigin,preflight='POST',headers='authorization, content-type',token='editor',data=body}={}){
  return api(new Request(base+path,{method,headers:{origin,...(method==='OPTIONS'?{
    'Access-Control-Request-Method':preflight,'Access-Control-Request-Headers':headers
  }:{'Content-Type':'application/json',...(token?{authorization:'Bearer '+token}:{})})},
  ...(method==='POST'?{body:JSON.stringify(data)}:{})}),db.config)
}
test('Pages preflights allow only known routes, methods, headers and exact origin',async()=>{
  const db=sandbox()
  let ok=await call(db,'submit',{method:'OPTIONS'})
  assert.equal(ok.status,204)
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'),'https://tcfshcboy.github.io')
  assert.equal(ok.headers.get('Access-Control-Allow-Methods'),'POST')
  assert.equal(ok.headers.get('Access-Control-Allow-Credentials'),null)
  for(const options of [{headers:'X-Other'},{preflight:'PATCH'},{origin:'null'},{origin:'http://tcfshcboy.github.io'},{origin:pagesOrigin+'.invalid'}]){
    const r=await call(db,'submit',{method:'OPTIONS',...options})
    assert.equal(r.status,403)
    assert.equal(r.headers.has('Access-Control-Allow-Origin'),false)
  }
  assert.equal((await call(db,'anything',{method:'OPTIONS'})).status,404)
  assert.equal((await call(db,'submit',{origin:'https://other.github.io'})).status,403)
  assert.equal(db.rows.length,1)
})
test('Pages authorisation still enforced, including on failure responses',async()=>{
  const db=sandbox()
  for(const [path,method,token,code] of [['config','GET','',200],['news','GET','',200],['me','POST','',401],['list','POST','visitor',403],['review','POST','student',403],['media','POST','visitor',403],['me','POST','editor',200]]){
    const r=await call(db,path,{method,token})
    assert.equal(r.status,code)
    assert.equal(r.headers.get('access-control-allow-origin'),pagesOrigin)
    assert.equal(r.headers.get('cache-control'),'no-store')
  }
})
test('Preview validates the same draft without storage, live submissions still reach the bridge',async()=>{
  const db=sandbox()
  assert.equal((await call(db,'validate',{token:'student'})).status,403)
  assert.equal((await call(db,'validate',{data:{...body,agreed:false}})).status,400)
  assert.deepEqual(await (await call(db,'validate')).json(),{validated:true,pages:1})
  assert.equal(db.rows.length,1)
  assert.equal(db.files.size,0)
  const r=await (await call(db,'submit',{token:'student'})).json()
  assert.equal(r.stored,true)
  const list=await (await call(db,'list',{data:{offset:0}})).json()
  assert.equal(list.items[0].id,r.id)
  const edit=await call(db,'review',{data:{id:r.id,rev:1,draft,action:'approve'}})
  assert.equal((await edit.json()).status,'approved')
})
