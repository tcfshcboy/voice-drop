import {useEffect,useRef,useState} from 'react'
import {BadgeCheck,BookOpenText,ChevronRight,GraduationCap,LockKeyhole,Megaphone,MessageCircle,UserRound,X} from 'lucide-react'
import type {News} from './model.ts'
import policy from './policy.txt?raw'

const links=[
  {title:'身份識別政策',caption:'一中生與訪客怎麼分？',Icon:BadgeCheck,tone:'leaf'},
  {title:'投稿審稿細則',caption:'哪些內容會被刪除？',Icon:BookOpenText,tone:'sky'},
  {title:'撤文申請方式',caption:'私訊小編前，先備妥這些資料',Icon:MessageCircle,tone:'rose'}
]
const [identity,review]=policy.replaceAll('\r','').split('📌投稿細則(如下所示)')
const [rules,statement]=review.split('【特別聲明】')
const [intro,...chapters]=rules.split('✏️')
const basics=intro.split('\n').filter(line=>/^\d\./.test(line))
const lines=(s:string)=>s.trim().split('\n').map(x=>x.trim()).filter(Boolean)
function Statement(){
  return <aside className="fine"><b>特別聲明</b>{lines(statement).map(line=><p key={line}>{line.replace(/^🍡\s*/,'')}</p>)}</aside>
}
function Identity(){
  const [, ,school,guest]=lines(identity)
  return <>
    <section className="identity-card"><GraduationCap/><div><b>一中生</b><p>{school}</p><strong>@std.tcfsh.tc.edu.tw</strong></div></section>
    <section className="identity-card guest"><UserRound/><div><b>訪客</b><p>{guest}</p></div></section>
    <Statement/>
  </>
}
function ReviewRules(){
  return <>
    <h3>投稿基本規則</h3>
    <ol>{basics.map(x=><li key={x}>{x.slice(2).trim()}</li>)}</ol>
    <h3>投稿細部規則</h3>
    <p>{lines(intro).at(-1)}</p>
    {chapters.map((chapter,i)=>{
      const [name,...items]=lines(chapter)
      return <details key={name} className="rule-part">
        <summary><i>{String(i+1).padStart(2,'0')}</i><b>{name.replace(/^.+?、/,'')}</b><ChevronRight size={18}/></summary>
        {items.filter(x=>!x.startsWith('以上審稿')).map(line=>{
          const m=line.match(/^(不刪文|刪文)?類型(\d+)：(.*)$/)
          if(!m)return <p key={line}>{line}</p>
          return <p key={line}><span className={m[1]==='刪文'?'remove':m[1]?'keep':'clarify'}>{m[1]||'澄清'} {m[2]}</span>{m[3]}</p>
        })}
      </details>
    })}
    <small>{lines(rules).at(-1)}</small><Statement/>
  </>
}
function Withdrawal(){
  return <>
    <p className="withdraw">如需撤文，請私訊 <strong>@tcfsh_cboy</strong>，提供<strong>投稿編號及原因</strong>，並附上投稿時使用的 <strong>gmail 信箱</strong>。</p>
    <aside className="fine private"><LockKeyhole size={18}/><p><b>【注意】：</b>為顧及隱私，請勿在貼文底下公開留下您的個人資訊，私訊小編後即會為您做確認與處理。</p></aside>
  </>
}
export function Guides({news}:{news:News|null}){
  const [selected,choose]=useState(0)
  const modal=useRef<HTMLDialogElement>(null),notice=useRef<HTMLDialogElement>(null)
  const {title,Icon,tone}=links[selected]
  useEffect(()=>{
    if(!news?.content?.trim())return
    const open=()=>notice.current?.showModal()
    const guide=modal.current
    if(guide?.open)guide.addEventListener('close',open,{once:true})
    else open()
    return ()=>guide?.removeEventListener('close',open)
  },[news])
  return <>
    {news?.content?.trim()&&<>
      <button className="notice-link" onClick={()=>notice.current?.showModal()}><Megaphone size={18}/><span>{news.title||'最新公告'}</span><ChevronRight size={17}/></button>
      <dialog ref={notice} className="bulletin" aria-label="投稿公告">
        <div className="bulletin-band"><div className="sound"><Megaphone size={27}/></div>
          <b>投稿公告</b><button aria-label="關閉公告" onClick={()=>notice.current?.close()}><X size={21}/></button>
        </div>
        <div className="bulletin-body">{news.date&&<small>{news.date}</small>}
          <h2>{news.title||'最新公告'}</h2><article className="prose">{news.content}</article>
        </div>
        <div className="bulletin-end"><button className="primary" onClick={()=>notice.current?.close()}>我知道了</button></div>
      </dialog>
    </>}
    <div className="guides">{links.map(({title,Icon,caption,tone},i)=>
      <button className={tone} key={title} aria-haspopup="dialog" onClick={()=>{
        choose(i);modal.current?.showModal();modal.current?.scrollTo(0,0)
      }}><span className="guide-mark"><Icon size={23}/></span>
        <span><b>{title}</b><small>{caption}</small></span><ChevronRight size={19}/>
      </button>
    )}</div>
    <dialog ref={modal} className={'guide-sheet '+tone} aria-labelledby="guide-title">
      <div className="guide-top"><span className="guide-mark"><Icon size={24}/></span><h2 id="guide-title">{title}</h2>
        <button aria-label="關閉" onClick={()=>modal.current?.close()}><X size={22}/></button>
      </div>
      <article key={selected}>{selected===0?<Identity/>:selected===1?<ReviewRules/>:<Withdrawal/>}</article>
    </dialog>
  </>
}
