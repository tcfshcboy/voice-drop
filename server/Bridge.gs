// V4 only. Deploy separately from the public v3 Web App, as the owner.
// Script properties: GAS_SECRET, SPREADSHEET_ID, SHEET_ID, PRIVATE_FOLDER_ID.
function doPost(e) {
  let locked = false
  const lock = LockService.getScriptLock()
  function respond(obj) {
    return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)
  }
  try {
    const cfg = PropertiesService.getScriptProperties().getProperties()
    const body = JSON.parse(e.postData.contents)
    if (!cfg.GAS_SECRET || cfg.GAS_SECRET.length<32 || body.secret!==cfg.GAS_SECRET) return respond({ok:false})
    const book = SpreadsheetApp.openById(cfg.SPREADSHEET_ID)
    if(body.command==='news'){
      const news=book.getSheetByName('公告')
      const row=news && news.getRange(2,1,1,4).getDisplayValues()[0]
      return respond({ok:true,data:row && ['是','TRUE'].includes(row[3].trim()) && row[1].trim()?{title:row[0],content:row[1],date:row[2]}:{}})
    }
    const sheet = book.getSheets().find(s=>String(s.getSheetId())===cfg.SHEET_ID)
    // A:I is the original hand-off format. J is reserved. K:M are app-owned.
    if(!sheet || sheet.getRange(1,1,1,13).getDisplayValues()[0].filter((_,i)=>i!==9).join('|')!==
       '時間戳記|同意規則|投稿分類|投稿內容|有無圖片|圖片連結|投稿信箱|投稿身份|外部媒體連結|VD_ID|VD_RECORD|VD_REQUEST') throw Error()
    if(['submit','review'].includes(body.command)){
      lock.waitLock(25000)
      locked=true
    }
    const result=operate(sheet,cfg.PRIVATE_FOLDER_ID,body.command,body.args)
    return respond({ok:true,data:result})
  } catch(err) {
    return respond({ok:false,status:err.vdStatus||503,error:err.vdStatus?err.message:'未能確認收件。'})
  } finally {
    if(locked)lock.releaseLock()
  }
}
function problem(code,msg){
  const e=Error(msg)
  e.vdStatus=code
  throw e
}
function personal(item) {
  // Use a dedicated, unshared My Drive folder owned by the deployment account.
  if(item.getSharingAccess()!==DriveApp.Access.PRIVATE || item.getEditors().length || item.getViewers().length)throw Error()
  return item
}
function plain(str) {
  return /^[\s]*[=+@-]/.test(str)?"'"+str:str
}
function operate(sheet,folderId,command,args){
  const last=sheet.getLastRow()
  function lookup(col,value){
    if(last<2)return 0
    const found=sheet.getRange(2,col,last-1,1).createTextFinder(value).matchEntireCell(true).matchCase(true).useRegularExpression(false).findNext()
    return found?found.getRow():0
  }
  function read(row){return JSON.parse(sheet.getRange(row,12).getValue())}
  if(command==='submit'){
    const request=args.subject+':'+args.requestId
    // Resolve a lost response first, even within the 60-second limit.
    const prior=lookup(13,request)
    if(prior){
      const saved=read(prior)
      return {stored:true,id:saved.id,code:saved.code}
    }
    const cache=CacheService.getScriptCache(), key='rate:'+args.subject
    if(cache.get(key))problem(429,'每分鐘限一篇，請稍後再送。')
    const folder=personal(DriveApp.getFolderById(folderId))
    const id='VD-'+Utilities.getUuid().replace(/-/g,'').toLowerCase()
    const draft=args.draft, files=[]
    let attempted=false
    try{
      draft.pages.forEach((page,i)=>{
        if(!page.media)return
        const a=page.media
        const bytes=Utilities.base64Decode(a.data)
        const blob=Utilities.newBlob(bytes,a.type,id+'-'+(i+1)+'.'+a.type.split('/')[1])
        const file=folder.createFile(blob)
        files.push(file)
        personal(file)
        if(!bytes.length || file.getSize()!==bytes.length)throw Error()
        page.media={type:a.type,key:file.getId()}
      })
      const now=new Date()
      // Issue only inside the submit lock. A failed write may leave a gap, never reuse it.
      const props=PropertiesService.getScriptProperties()
      const seq=Math.max(last,Number(props.getProperty('VD_SEQUENCE')||0)+1)
      if(!Number.isSafeInteger(seq))throw Error()
      props.setProperty('VD_SEQUENCE',String(seq))
      const code='VD-'+String(seq).padStart(6,'0')
      const entry={id:id,code:code,time:now.toISOString(),student:args.student,detectedStudent:args.student,rev:1,status:'pending',
        draft:draft,original:draft,policy:args.policy}
      const titles={'靠北':'靠北 📣','告白':'告白 😍','詩文':'詩文 ✏️','遺失物':'遺失物 🔍','限動':'限動/轉發 📱',
        '問答':'問答/民調 📊','生日':'生日快樂 🎁','假訊息':'假訊息回報 🚫'}
      const values=[now,'是',titles[draft.category],plain(args.content),files.length||draft.videoUrl?'有':'沒有',
        files.map(f=>f.getUrl()).join('\n'),plain(args.email),args.student?'一中生投稿':'一般投稿',draft.videoUrl,
        '',id,JSON.stringify(entry),request]
      const target=sheet.getRange(last+1,1,1,13)
      attempted=true
      target.setValues([values])
      SpreadsheetApp.flush()
      const saved=target.getValues()[0]
      if(saved[10]!==id||saved[11]!==values[11]||saved[12]!==request||saved[5]!==values[5]||saved[8]!==values[8])throw Error()
      cache.put(key,'1',60)
      return {stored:true,id:id,code:code}
    }catch(err){
      // Never trash files after an ambiguous sheet write. Reconcile by receipt.
      if(!attempted)files.forEach(f=>f.setTrashed(true))
      throw err
    }
  }
  if(command==='list'){
    const end=last-args.offset, start=Math.max(2,end-39)
    const rows=end<2?[]:sheet.getRange(start,11,end-start+1,2).getValues()
    return {items:rows.reverse().filter(r=>/^VD-[a-f0-9]{32}$/.test(r[0])).map(r=>JSON.parse(r[1])),
      more:start>2}
  }
  const row=lookup(11,args.id)
  if(!row)problem(404,'找不到稿件。')
  const entry=read(row)
  if(entry.id!==args.id)throw Error()
  if(command==='get')return entry
  if(command==='review'){
    if(entry.rev!==args.rev)problem(409,'稿件已更新，請重新整理。')
    if(entry.detectedStudent===undefined)entry.detectedStudent=entry.student
    entry.student=args.student
    entry.rev++
    entry.draft=args.draft
    entry.status=args.status
    entry.postUrl=args.postUrl
    entry.updated=new Date().toISOString()
    if(entry.status==='published')entry.publishedAt=entry.updated
    else delete entry.publishedAt
    sheet.getRange(row,12).setValue(JSON.stringify(entry))
    SpreadsheetApp.flush()
    const saved=read(row)
    if(saved.rev!==entry.rev||saved.id!==entry.id)throw Error()
    return saved
  }
  if(command==='media'){
    const item=entry.original.pages[args.index].media
    const file=personal(DriveApp.getFileById(item.key))
    const parents=file.getParents()
    if(!parents.hasNext()||parents.next().getId()!==folderId||file.getMimeType()!==item.type)throw Error()
    return {type:item.type,data:Utilities.base64Encode(file.getBlob().getBytes())}
  }
  throw Error()
}
