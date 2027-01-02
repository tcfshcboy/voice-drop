import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sandbox} from '../server/sandbox.mjs'
import {api,production,schoolIdentity} from '../server/api.ts'
import {blankPage,defaultDraft,policyVersion,maxBytes,plateFor,categories,issue,fonts,prompts} from '../src/model.ts'
const file={type:'image/png',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='}
const requestId=()=>crypto.randomUUID().replaceAll('-','')
function submission(d={}){
  return {requestId:requestId(),agreed:true,policy:policyVersion,draft:{...defaultDraft(),category:'靠北',pages:[{...blankPage(),text:'微風'}],...d}}
}
const media=()=>({...blankPage(),media:file})
function fixture(){
  const db=sandbox()
  async function call(route,b,who='student',expect=200){
    const result=await api(new Request('https://local.test/api/'+route,{method:'POST',headers:{
      'content-type':'application/json',authorization:'Bearer '+who},body:JSON.stringify(b)}),db.config)
    const answer=await result.json()
    assert.equal(result.status,expect,answer.error)
    return answer
  }
  return {...db,call}
}
test('A:I, link and private file, no identity leak to inbox, retry before limit',async()=>{
  const {call,files,rows}=fixture()
  const b=submission({videoUrl:'https://example.org/path?t=5',pages:[{...blankPage(),text:'=普通文字'},media()]})
  const first=await call('submit',b)
  assert.match(first.id,/^VD-[a-f0-9]{32}$/)
  assert.deepEqual(await call('submit',b),first)
  await call('submit',submission(),'student',429)
  assert.equal(files.size,1);assert.equal(rows.length,2)
  assert.equal(rows[1][3],"'=普通文字");assert.equal(rows[1][4],'有')
  assert.ok(rows[1][5]);assert.equal(rows[1][7],'一中生投稿')
  assert.equal(rows[1][8],b.draft.videoUrl);assert.equal(rows[1][9],'')
  const records=await call('list',{},'editor')
  assert.equal(records.items.length,1)
  assert.ok(!JSON.stringify(records).includes('student@example.invalid'))
  assert.deepEqual(await call('media',{id:first.id,index:1},'editor'),file)
  await call('media',{id:first.id,index:1},'visitor',403)
})
test('link only / no attachment / file only',async()=>{
  for(const data of [{videoUrl:'https://example.org/x'},{},{pages:[media()]}]){
    const {call,rows}=fixture()
    await call('submit',submission(data),'visitor')
    assert.equal(rows[1][8],data.videoUrl||'')
    assert.equal(rows[1][7],'一般投稿')
    assert.equal(!!rows[1][5],!!data.pages)
    assert.equal(rows[1][4],Object.keys(data).length?'有':'沒有')
  }
})
test('private folder, upload or sheet failure cannot acknowledge; lost ack can retry',async()=>{
  for(const flag of ['shared','upload','sheet','flush']){
    const {call,failures,rows}=fixture()
    const b=submission({pages:[media()]})
    failures[flag]=true
    const r=await call('submit',b,'visitor',503)
    assert.ok(!r.id&&!r.stored)
    failures[flag]=false
    const again=await call('submit',b,'visitor')
    assert.equal(again.id,rows[1][10]);assert.equal(rows.length,2)
  }
})
test('16 MiB boundary, both pages count, disallow unsupported or mislabeled content',async()=>{
  const {call}=fixture()
  const bytes=Buffer.alloc(maxBytes);Buffer.from(file.data,'base64').copy(bytes)
  const page={...blankPage(),media:{type:file.type,data:bytes.toString('base64')}}
  assert.equal(issue(submission({pages:[page]}).draft,true),'')
  assert.match(issue(submission({pages:[page,media()]}).draft,true),/16 MiB/)
  await call('submit',submission({pages:[page,media()]}),'student',400)
  await call('submit',submission({pages:[{...media(),media:{...file,type:'video/mp4'}}]}),'student',400)
  await call('submit',submission({pages:[page]}))
})
test('invalid classes, links, limits, client-selected fonts and plates',async()=>{
  const {call}=fixture(),p={...blankPage(),text:'你好'}
  for(const draft of [{category:'未知'},{category:'遺失物',sub:7},{plate:2},{videoUrl:'javascript:alert(1)'},{pages:[{...p,font:1}]},
      {pages:[{...p,text:'風'.repeat(60)},p]},{pages:[p,p,p]},{pages:[blankPage()]},{pages:[{...p,media:file}]}]){
    await call('submit',submission(draft),'student',400)
  }
  await call('submit',{...submission(),agreed:false},'visitor',400)
  await call('submit',{...submission(),website:'spam'},'visitor',400)
  await call('list',{},'visitor',403)
  await call('me',{},'anonymous',401)
  assert.throws(()=>production({}))
})
test('plate rules and category limits',()=>{
  assert.deepEqual(categories.map(s=>s.max),[60,60,120,150,60,60,60,60])
  for(const student of [true,false]){
    assert.deepEqual(categories.map(s=>plateFor({category:s.id,sub:s.choices?.[0]},student)),[student?1:2,student?3:4,5,8,0,7,10,0])
  }
})
test('edit, immutable original, two-device revision, reopen, publication',async()=>{
  const {call}=fixture()
  const b=submission(),{id}=await call('submit',b)
  const r=(rev,action,extra={},code=200)=>call('review',{id,rev,action,draft:b.draft,...extra},'editor',code)
  await r(1,'publish',{},409)
  await r(1,'save',{draft:{...b.draft,plate:2}},400)
  b.draft.pages[0].font=1;b.draft.pages[0].text='新的微風'
  const saved=await r(1,'save')
  assert.equal(saved.original.pages[0].text,'微風')
  assert.equal(saved.draft.pages[0].font,1)
  await r(1,'approve',{},409)
  await r(2,'approve')
  await r(3,'reopen')
  await r(4,'approve')
  await r(5,'publish',{postUrl:'invalid'},400)
  const pub=await r(5,'publish',{postUrl:'https://example.com/p'})
  assert.equal(pub.status,'published')
  await r(6,'publish',{postUrl:pub.postUrl},409)
})
test('special submissions cannot become regular posts',async()=>{
  const {call}=fixture()
  const b=submission({category:'假訊息'})
  const {id}=await call('submit',b)
  await call('review',{id,rev:1,action:'approve',draft:b.draft},'editor',409)
  const closed=await call('review',{id,rev:1,action:'resolve',draft:b.draft},'editor')
  assert.equal(closed.status,'resolved')
})
test('opaque or malformed success never reaches the user',async()=>{
  const {call,config}=fixture()
  config.store=async()=>({stored:true})
  await call('submit',submission(),'visitor',503)
})
test('short display number is stable on retries and is not a lookup credential',async()=>{
  const {call}=fixture(),b=submission()
  const a=await call('submit',b)
  assert.equal(a.code,'VD-000001')
  assert.deepEqual(await call('submit',b),a)
  assert.equal((await call('submit',submission(),'visitor')).code,'VD-000002')
  await call('review',{id:a.code,action:'archive',rev:1},'editor',400)
})
test('editor changes label, media follows reorder, original and raw identity survive',async()=>{
  const {call,rows}=fixture()
  const b=submission({pages:[{...blankPage(),text:'原始文字'},media()]})
  const {id}=await call('submit',{...b,student:false})
  const pages=b.draft.pages.map((p,sourceIndex)=>({...p,sourceIndex})).reverse()
  const req={id,rev:1,draft:{...b.draft,pages},action:'save',student:false}
  await call('review',req,'visitor',403)
  await call('review',{...req,draft:{...req.draft,pages:[pages[0],pages[0]]}},'editor',400)
  const saved=await call('review',req,'editor')
  assert.equal(saved.detectedStudent,true);assert.equal(saved.student,false);assert.equal(rows[1][7],'一中生投稿')
  assert.equal(plateFor(saved.draft,saved.student),2)
  assert.equal(saved.draft.pages[0].media.key,saved.original.pages[1].media.key)
  assert.equal(saved.original.pages[0].text,'原始文字')
  assert.deepEqual(await call('media',{id,index:saved.draft.pages[0].sourceIndex},'editor'),file)
  const approved=await call('review',{...req,rev:2,action:'approve'},'editor')
  assert.equal(approved.draft.pages[0].media.key,saved.original.pages[1].media.key)
  const marked=await call('review',{id,rev:3,action:'publish'},'editor')
  assert.ok(marked.publishedAt);assert.equal(marked.postUrl,'');assert.equal(marked.status,'published')
  const undone=await call('review',{id,rev:4,action:'unpublish'},'editor')
  assert.equal(undone.status,'approved');assert.equal(undone.publishedAt,undefined)
})
test('announcement missing, disabled, empty or enabled',async()=>{
  const {config,announcement}=fixture()
  const news=async()=> (await api(new Request('https://local.test/api/news'),config)).json()
  assert.deepEqual(await news(),{})
  announcement.push('測試','內容','今天','否')
  assert.deepEqual(await news(),{})
  announcement[3]='是'
  assert.deepEqual(await news(),{title:'測試',content:'內容',date:'今天'})
  announcement[1]='  '
  assert.deepEqual(await news(),{})
})
test('QA keeps public news separate from all authenticated operations',async()=>{
  const {config,call,rows}=fixture()
  config.qaOnly=true
  for(const who of ['student','visitor']){
    await call('me',{},who,403)
    await call('submit',submission(),who,403)
    await call('list',{},who,403)
  }
  assert.equal(rows.length,1)
  await call('me',{},'editor')
  await call('submit',submission(),'editor')
  await call('list',{},'editor')
})
test('school domain and original category prompts',()=>{
  const domain='std.tcfsh.tc.edu.tw',email='11011111@'+domain
  assert.equal(schoolIdentity(email,domain),true)
  assert.equal(plateFor({category:'告白',plate:0},schoolIdentity(email,domain)),3)
  assert.equal(schoolIdentity(email,undefined),false)
  assert.equal(schoolIdentity(email+'.example',domain),false)
  assert.equal(schoolIdentity(email,'gmail.com'),false)
  assert.equal(schoolIdentity('name@gmail.com',domain),false)
  assert.deepEqual(Object.keys(prompts),categories.map(c=>c.id))
  assert.equal(new Set(Object.values(prompts)).size,8)
})
test('all five editor fonts, only Huninn for authors',()=>{
  assert.deepEqual(fonts.map(f=>f.name),['粉圓','芫荽','系統黑體','生活','隨峰'])
  for(let font=0;font<fonts.length; font++){
    const {draft}=submission({pages:[{...blankPage(),text:'傳統小吃',font}]})
    assert.equal(issue(draft,true,true),'')
    assert.equal(!!issue(draft,true),font!==0)
  }
})
