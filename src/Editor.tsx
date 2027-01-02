import React,{useState} from 'react'
import {FileImage,Text,Plus,Trash2,Link2,AlignLeft,AlignCenter,AlignRight,Upload,TriangleAlert,Heart,Feather,Search,Smartphone,ChartColumn,Gift,OctagonAlert} from 'lucide-react'
import {categories,categoryOf,blankPage,count,plates,fonts,accepted,issue,conflict,prompts,maxBytes,maxMiB,sizeError} from './model.ts'
import type {Draft,Page} from './model.ts'
import {Preview} from './preview.tsx'
import {readFile,errorText} from './client.ts'

const icons=[TriangleAlert,Heart,Feather,Search,Smartphone,ChartColumn,Gift,OctagonAlert]
export function Categories({draft,select}:{draft:Draft;select:(v:Draft)=>void}){
  return <div className="catgrid">{categories.map((cat,i)=>{
    const Icon=icons[i]
    return <button key={cat.id} className="cat" aria-pressed={draft.category===cat.id}
      style={{'--tone':cat.color} as React.CSSProperties}
      onClick={()=>select({...draft,category:cat.id,sub:cat.id===draft.category?draft.sub:0,plate:0,
        pages:draft.pages.map(p=>({...blankPage(),...(cat.special?{}:p),text:p.text,media:p.media,font:0}))})}>
      <Icon size={23}/><b>{cat.title}</b><small>{cat.hint}</small><em>{cat.max} 字</em>
    </button>
  })}</div>
}
type Props={draft:Draft;student:boolean;setDraft?:(d:Draft)=>void;editor?:boolean;download?:string;children?:React.ReactNode;detected?:boolean;setStudent?:(value:boolean)=>void}
export function Editor({draft:d,student,setDraft,editor=false,children,download,detected,setStudent}:Props){
  const [page,setPage]=useState(0),[error,setError]=useState(''),[reading,setReading]=useState(false)
  const [showLink,toggleLink]=useState(!!d.videoUrl)
  const i=Math.min(d.pages.length-1,page),p=d.pages[i],c=categoryOf(d)
  const modify=(fields:Partial<Page>)=>setDraft?.({...d,pages:d.pages.map((v,n)=>n===i?{...v,...fields}:v)})
  const problem=issue(d,student,editor)
  const isBlank=!p.text.trim()&&!p.media
  const auto=c.choices?d.sub:c.pair?.[student?0:1]||c.plate||0
  return <div className="workspace">
    <section className="sticky">
      <Preview draft={d} student={student} index={i} download={download}/>
      {(d.pages.length>1||(!editor&&setDraft))&&<div className="pages">
        {d.pages.map((_,j)=><button key={j} disabled={reading} aria-pressed={j===i} onClick={()=>{setPage(j);setError('')}}>第 {j+1} 版</button>)}
        {setDraft&&editor&&d.pages.length===2&&<button onClick={()=>{
          const pages=d.pages.map((v,n)=>({...v,sourceIndex:v.sourceIndex??n})).reverse()
          setDraft({...d,pages});setPage(0);setError('')
        }}>對調兩版</button>}
        {setDraft&&!editor&&(d.pages.length===1?<button disabled={reading} onClick={()=>{setDraft({...d,pages:[p,blankPage()]});setPage(1);setError('')}}><Plus size={15}/>新增第 2 版</button>:
        <button className="quiet" disabled={reading} aria-label="移除目前版面" onClick={()=>{
          if((p.text||p.media)&&!confirm('移除第 '+(i+1)+' 版？'))return
          setDraft({...d,pages:d.pages.filter((_,j)=>j!==i)});setPage(0);setError('')
        }}><Trash2 size={16}/>移除</button>)}
      </div>}
    </section>
    <section className="panel form">
      <div className="row"><b>{c.title}{d.sub?' · '+plates[d.sub]:''}</b>
        <span className={count(d)>c.max?'warn':'muted'}>{count(d)} / {c.max} 字{d.pages.length===2?'（合計）':''}</span></div>
      {c.special&&<p className="note">本投稿不使用固定版型，將由小編特別處理。請您耐心等候發文或回應呦!</p>}
      {editor&&<div className="row"><div>投稿身分<small style={{display:'block'}}>系統判定為{detected?'一中生':'訪客'}</small></div>
        {setDraft&&setStudent?<div className="segments">{[true,false].map(v=><button key={String(v)} aria-pressed={student===v} onClick={()=>{
          if(v!==student){setStudent(v);setDraft({...d,plate:0})}
        }}>{v?'一中':'訪客'}</button>)}</div>:<b>{student?'一中生':'訪客'}</b>}
      </div>}
      {setDraft&&editor&&!c.special&&<label className="row">抽換底板<select value={d.plate} onChange={e=>setDraft({...d,plate:Number(e.target.value)})}>
        <option value={0}>自動選板 · {plates[auto]}</option>
        {plates.slice(1).map((title,n)=><option key={title} value={n+1} disabled={conflict(n+1,student)}>{title}</option>)}
      </select></label>}
      {setDraft&&!editor&&<div className="row">
        {p.media?<button onClick={()=>modify({media:undefined})}><Text size={16}/>改成文字</button>:<span className="muted">投稿內容</span>}
        <label className="pick"><Upload size={16}/>{reading?'讀取中…':p.media?'更換附件':'選圖片或影片'}
          <input type="file" disabled={reading} accept={accepted.join(',')} onChange={async e=>{
            const f=e.target.files?.[0];e.target.value=''
            if(!f)return
            if(p.text&&!confirm('每版限一種內容。要用附件取代本版文字嗎？若要保留文字，請取消並新增第二版。'))return
            setReading(true);setError('')
            try{
              const other=d.pages[1-i]?.media?.data
              const used=other?other.length*3/4-(other.endsWith('==')?2:other.endsWith('=')?1:0):0
              if(f.size+used>maxBytes)throw Error(sizeError)
              const media=await readFile(f);modify({...blankPage(),media})
            }
            catch(e){setError(errorText(e))}finally{setReading(false)}
          }}/>
        </label>
      </div>}
      {!p.media&&(setDraft?<textarea rows={5} value={p.text} disabled={reading} aria-label="投稿內容" placeholder={prompts[c.id]} maxLength={600}
        onChange={e=>modify({text:e.target.value})}/>:<p className="prose">{p.text}</p>)}
      {p.media&&<span className="muted"><FileImage size={16}/> {p.media.type} · 獨立一版</span>}
      {setDraft&&!p.media&&!c.special&&<>
        {editor&&<div className="segments" style={{flexWrap:'wrap'}}>{fonts.map(({name},n)=><button key={name} aria-pressed={p.font===n}
          onClick={()=>modify({font:n})}>{name}</button>)}</div>}
        <div className="row"><div className="segments">{[AlignLeft,AlignCenter,AlignRight].map((Icon,n)=><button key={n} aria-label={['靠左','置中','靠右'][n]} aria-pressed={p.align===n} onClick={()=>modify({align:n})}><Icon size={17}/></button>)}</div>
        <label>字級 <select value={p.size} onChange={e=>modify({size:Number(e.target.value)})}>
          <option value={92}>自動</option><option value={72}>適中</option><option value={56}>小巧</option>
        </select></label></div>
      </>}
      {setDraft?<div className="linkinput">
        {!editor&&<small>兩版附件合計上限 {maxMiB} MiB，支援 JPG、PNG、GIF、WebP、MP4、WebM。</small>}
        {editor?<label htmlFor="media-link"><Link2 size={16}/> 外部媒體連結（選填）</label>:
          <label className="accept link-option"><input type="checkbox" aria-controls="media-link" checked={showLink}
            onChange={e=>{
              const on=e.target.checked
              if(!on&&d.videoUrl&&!confirm('關閉後會移除外部連結，確定移除？'))return
              if(!on)setDraft({...d,videoUrl:''})
              toggleLink(on)
            }}/>附上外部媒體連結</label>}
        {(editor||showLink)&&<input id="media-link" aria-label="外部媒體連結（選填）" type="url" placeholder="貼上 IG、YouTube 或雲端硬碟連結" value={d.videoUrl} onChange={e=>setDraft({...d,videoUrl:e.target.value.trim()})}/>}
      </div>:
        d.videoUrl&&<a className="external" href={d.videoUrl} target="_blank" rel="noreferrer"><Link2 size={16}/>{d.videoUrl}</a>}
      {setDraft&&editor&&d.videoUrl&&!problem&&<a className="external" href={d.videoUrl} target="_blank" rel="noreferrer">另開外部媒體連結</a>}
      {error&&<div className="warn">{error}</div>}
      {setDraft&&problem&&!isBlank&&<div className="warn">{problem}</div>}
      <fieldset disabled={reading} className="end">{children}</fieldset>
    </section>
  </div>
}
