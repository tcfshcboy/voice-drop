// Local only. Run the actual Apps Script against in-memory Sheet/Drive doubles.
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {Problem} from '../src/model.ts'

const code=readFileSync(new URL('Bridge.gs',import.meta.url),'utf8')
export function sandbox(){
  const rows=['時間戳記|同意規則|投稿分類|投稿內容|有無圖片|圖片連結|投稿信箱|投稿身份|外部媒體連結|第 1 欄|VD_ID|VD_RECORD|VD_REQUEST'.split('|')]
  const files=new Map(),expires=new Map(),failures={},properties=new Map(),announcement=[]
  const sheet={
    getSheetId:()=>0,getLastRow:()=>rows.length,
    getRange(start,col,h=1,w=1){
      const values=()=>rows.slice(start-1,start-1+h).map(row=>row.slice(col-1,col-1+w))
      function setValues(data){
        if(failures.sheet)throw Error()
        data.forEach((line,i)=>{const row=rows[start-1+i]??=[]; line.forEach((v,j)=>row[col-1+j]=v)})
      }
      return {getValues:values,getDisplayValues:values,getValue:()=>values()[0][0],setValues,setValue:v=>setValues([[v]]),
        createTextFinder:target=>({matchEntireCell(){return this},matchCase(){return this},useRegularExpression(){return this},
          findNext(){const pos=values().findIndex(([v])=>v===target);return pos<0?null:{getRow:()=>start+pos}}})}
    }
  }
  const personal={getEditors:()=>[],getViewers:()=>[],getSharingAccess:()=>failures.shared?'PUBLIC':'PRIVATE'}
  const folder={...personal,getId:()=>'test',createFile:blob=>{
    if(failures.upload)throw Error()
    const id=crypto.randomUUID()
    const f={...personal,getId:()=>id,getSize:()=>blob.bytes.length,getMimeType:()=>blob.type,
      getUrl:()=>'https://example.invalid/'+id,getBlob:()=>({getBytes:()=>blob.bytes}),setTrashed:()=>files.delete(id),
      getParents:()=>({hasNext:()=>true,next:()=>folder})}
    files.set(id,f)
    return f
  }}
  const ctx=vm.createContext({
    LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>properties.get(k),setProperty:(k,v)=>properties.set(k,v),getProperties:()=>({GAS_SECRET:'x'.repeat(32),SHEET_ID:'0',PRIVATE_FOLDER_ID:'test'})})},
    SpreadsheetApp:{openById:()=>({getSheets:()=>[sheet],getSheetByName:name=>name==='公告'&&announcement.length?{getRange:()=>({getDisplayValues:()=>[announcement]})}:null}),flush(){if(failures.flush)throw Error()}},
    CacheService:{getScriptCache:()=>({get:k=>expires.get(k)>Date.now(),put:(k,v,s)=>expires.set(k,Date.now()+s*1000)})},
    DriveApp:{Access:{PRIVATE:'PRIVATE'},getFolderById:()=>folder,getFileById:id=>files.get(id)},
    ContentService:{MimeType:{JSON:1},createTextOutput:text=>({setMimeType:()=>JSON.parse(text)})},
    Utilities:{getUuid:()=>crypto.randomUUID(),base64Decode:s=>Buffer.from(s,'base64'),base64Encode:b=>b.toString('base64'),newBlob:(bytes,type)=>({bytes,type})},
  })
  vm.runInContext(code,ctx)
  const config={
    demo:true,clientId:'',
    identify:async token=>{
      if(!['student','visitor','editor'].includes(token)) throw Error()
      return {subject:token,email:token+'@example.invalid',student:token==='student',admin:token==='editor'}
    },
    store:async(command,args)=>{
      const r=ctx.doPost({postData:{contents:JSON.stringify({command,args,secret:'x'.repeat(32)})}})
      if(!r.ok)throw new Problem(r.error,r.status)
      return r.data
    }
  }
  return {config,rows,files,expires,failures,announcement}
}
