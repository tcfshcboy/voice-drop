import {useEffect,useState} from 'react'
import {ChevronLeft,ChevronRight,RefreshCw,Check,Copy,Archive,Undo2} from 'lucide-react'
import {categoryOf,issue,statuses,textOf,alerts,Problem,safeUrl,plates,plateFor} from './model.ts'
import type {Action,Entry,Asset,Draft} from './model.ts'
import {request,errorText} from './client.ts'
import type {Login} from './client.ts'
import {Editor} from './Editor.tsx'
import {checkPages} from './preview.tsx'

function when(time:string){
  return new Date(time).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
}
function withoutFiles(d:Draft){
  return {...d,pages:d.pages.map(p=>p.media?{...p,media:{type:p.media.type}}:p)}
}
export default function Review({login,logout}:{login:Login;logout:()=>void}){
  const [items,setItems]=useState<Entry[]>([]),[filter,setFilter]=useState('pending'),[more,setMore]=useState(false)
  const [entry,setEntry]=useState<Entry>(),[draft,setDraft]=useState<Draft>()
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('')
  const [post,setPost]=useState(''),[expired,setExpired]=useState(false)
  function fail(e:unknown){
    setError(errorText(e))
    if(e instanceof Problem&&e.status===401)setExpired(true)
  }
  async function load(offset=0){
    setBusy(true);setError('')
    try{
      const r=await request<{items:Entry[];more:boolean}>('list',login.token,{offset})
      setItems(prev=>offset?[...prev,...r.items]:r.items)
      setMore(r.more)
    }catch(e){fail(e)}finally{setBusy(false)}
  }
  useEffect(()=>{load()},[login])
  async function open(it:Entry){
    setBusy(true);setError('');setMessage('');setPost('')
    try{
      const d=structuredClone(it.draft)
      for(const [index,p] of d.pages.entries())if(p.media){
        p.media=await request<Asset>('media',login.token,{id:it.id,index})
      }
      setDraft(d);setEntry(it);window.scrollTo(0,0)
    }catch(e){fail(e)}finally{setBusy(false)}
  }
  const pending=entry?.status==='pending'
  const changed=!!entry&&!!draft&&JSON.stringify(withoutFiles(entry.draft))!==JSON.stringify(withoutFiles(draft))
  function close(){
    if(changed&&!confirm('尚未儲存修改，確定離開？'))return
    setEntry(undefined);setDraft(undefined);setMessage('');setError('')
  }
  async function act(action:Action){
    if(!entry||!draft||busy)return
    if(['return','archive'].includes(action)&&!confirm('確定'+(action==='return'?'退件':'移至已移除')+'？未儲存的編輯會取消，原始投稿會保留。'))return
    setBusy(true);setError('');setMessage('')
    try{
      if(['approve','save','resolve'].includes(action))await checkPages(draft,entry.student)
      const saved=await request<Entry>('review',login.token,{id:entry.id,rev:entry.rev,draft:withoutFiles(draft),action,postUrl:post})
      setItems(prev=>prev.map(it=>it.id===saved.id?saved:it))
      const updated={...saved.draft,pages:saved.draft.pages.map((p,i)=>p.media?{...p,media:draft.pages[i].media}:p)}
      if(['save','approve','reopen'].includes(action)){
        setEntry(saved);setDraft(updated);setFilter(saved.status)
        setMessage(action==='save'?'已儲存新版。':action==='approve'?'已核准，請下載成品並手動發布。':'已恢復待審。')
      }else{
        setEntry(undefined);setDraft(undefined);setMessage('稿件已更新 · '+statuses[saved.status])
      }
      window.scrollTo(0,0)
    }catch(e){fail(e)}finally{setBusy(false)}
  }
  const info=<>{message&&<p className="note" role="status">{message}</p>}{error&&<p role="alert" className="warn">{error}</p>}{expired&&<button onClick={logout}>重新登入</button>}</>
  if(entry&&draft){
    const special=categoryOf(draft).special
    return <>
      <div className="row heading"><button disabled={busy} onClick={close}><ChevronLeft size={16}/>清單</button>
        <h2>{statuses[entry.status]}</h2><small>第 {entry.rev} 版紀錄</small></div>
      {info}
      <Editor draft={draft} student={entry.student} editor setDraft={pending&&!busy?setDraft:undefined}
        download={entry.status==='approved'||entry.status==='published'?entry.id:undefined}>
        <div className="tags">{alerts(draft).map(t=><span key={t}>{t}</span>)}</div>
        <details><summary>查看原稿與稿號</summary>
          <code>{entry.id}</code><small>{when(entry.time)} · {entry.student?'一中生':'訪客'}</small>
          <p className="prose">{textOf(entry.original)}{entry.original.videoUrl&&'\n'+entry.original.videoUrl}</p>
        </details>
        {busy?<small>正在儲存…</small>:pending?<>
          <div className="actions">
            <button disabled={!!issue(draft,entry.student,true)} onClick={()=>act('save')}>儲存</button>
            <button className="primary" disabled={!!issue(draft,entry.student,true)} onClick={()=>act(special?'resolve':'approve')}><Check size={17}/>{special?'標記已處理':'核准並備妥圖卡'}</button>
          </div>
          <div className="actions"><button onClick={()=>act('return')}>退件</button><button onClick={()=>act('archive')}><Archive size={16}/>移除</button></div>
        </>:<>
          {entry.status==='approved'&&<>
            {textOf(draft)&&<button onClick={async()=>{try{await navigator.clipboard.writeText(textOf(draft));setMessage('已複製文案。')}catch{setError('請手動選取原文複製。')}}}><Copy size={16}/>複製文案</button>}
            <input placeholder="手動發布後貼上貼文網址" aria-label="已發布貼文網址" value={post} onChange={e=>setPost(e.target.value.trim())}/>
            <button className="primary" onClick={()=>act('publish')} disabled={!safeUrl(post)}>記錄已發布</button>
          </>}
          {entry.status!=='published'?<button onClick={()=>act('reopen')}><Undo2 size={16}/>恢復待審</button>:<a href={entry.postUrl} rel="noreferrer" target="_blank">查看發布貼文</a>}
        </>}
      </Editor>
    </>
  }
  const visible=items.filter(it=>filter==='all'||filter===it.status)
  return <section className="inbox">
    <div className="row"><h2>小編審稿台</h2><button disabled={busy} onClick={()=>{setMessage('');load()}}><RefreshCw size={16}/>重新整理</button></div>
    <div className="filters">{Object.entries({...statuses,all:'全部'}).map(([k,name])=><button key={k} aria-pressed={k===filter}
      onClick={()=>setFilter(k)}>{name} {items.filter(v=>k==='all'||v.status===k).length}</button>)}</div>
    {info}
    {busy&&<p>讀取中…</p>}
    {!busy&&!visible.length&&!error&&<div className="panel empty">目前沒有符合條件的稿件。</div>}
    {visible.map(it=><button className="item" disabled={busy} key={it.id} onClick={()=>open(it)}>
      <div><div className="tags"><b>{categoryOf(it.draft).title} · {plates[plateFor(it.draft,it.student)]}</b>
        {alerts(it.draft).map(t=><span key={t}>{t}</span>)}</div>
        <p>{textOf(it.draft)||'媒體附件'}</p>
        <small>{when(it.time)}　{it.id.slice(0,11)}　{statuses[it.status]}</small></div>
      <ChevronRight/>
    </button>)}
    {more&&<button disabled={busy} onClick={()=>load(items.length)}>載入較早稿件（目前僅統計已載入的稿件）</button>}
  </section>
}
