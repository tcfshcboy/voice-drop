import React,{useEffect,useRef,useState} from 'react'
import {ArrowRight,ChevronLeft,ChevronRight,Check,ShieldCheck,Send,CheckCircle2,LogOut,RotateCcw,GraduationCap,UserRound,LockKeyhole,Instagram,ArrowUpRight} from 'lucide-react'
import {categoryOf,defaultDraft,issue,plates,policyVersion,Problem,shortCode} from './src/model.ts'
import type {Draft,News} from './src/model.ts'
import {request,errorText,newId} from './src/client.ts'
import type {Config,Login} from './src/client.ts'
import {Categories,Editor} from './src/Editor.tsx'
import {checkPages} from './src/preview.tsx'
import SignIn from './src/Login.tsx'
import Review from './src/Review.tsx'
import {Guides} from './src/Guidance.tsx'
import './src/style.css'

type Step='rules'|'login'|'category'|'edit'|'confirm'|'done'|'admin'
const checking=import.meta.env.MODE==='pages-check'
function Rules({go,news}:{go:()=>void;news:News|null}){
  const [accept,setAccept]=useState(false)
  return <div className="welcome">
    <section className="intro">
      <div className="eyebrow"><i/> T C F S H　／　VOICE DROP</div>
      <h1>靠北臺中一中<span>投稿系統</span></h1>
      <p>不論靠北或告白，快速「稿定」!<br/>選好分類，寫下心聲，預覽你的專屬圖卡。</p>
      <div className="samples" aria-hidden="true">
        {[5,3,1].map((n,i)=><div key={n} className="sample"><img src={import.meta.env.BASE_URL+'plates/'+n+'.png'} alt=""/>
          <div>{['寫給午後的風','你笑起來，\n很像夏天。','今天放學後，\n誰把夕陽調成了\n芒果冰的顏色？'][i]}</div></div>)}
      </div>
    </section>
    <section className="panel rules">
      <div className="row"><h2>投稿前，先讀版規</h2><ShieldCheck className="lime"/></div>
      <ul><li>不可指名道姓、人身攻擊。</li><li>禁止散布色情、暴力內容。</li><li>言論自由，請為自己的發言負責。</li><li>小編保有最終修改、刪除投稿的權利。</li></ul>
      <Guides news={news}/>
      <label className="accept"><input type="checkbox" checked={accept} onChange={e=>setAccept(e.target.checked)}/>我已閱讀並同意相關規則</label>
      <button className="primary" disabled={!accept} onClick={go}>開始投稿<ArrowRight/></button>
      <small>送出時會記錄 Google 信箱，圖卡不會自動顯示信箱。<br/>
        <a href="./privacy.html" target="_blank" rel="noopener noreferrer">隱私權政策</a> · <a href="./terms.html" target="_blank" rel="noopener noreferrer">使用條款</a>
      </small>
    </section>
  </div>
}
export default function App(){
  const [config,setConfig]=useState<Config>(),[news,setNews]=useState<News|null>(null)
  const [step,setStep]=useState<Step>(()=>location.hash==='#/admin'?'admin':'rules'),[draft,setDraft]=useState<Draft>(defaultDraft)
  const [session,setSession]=useState<Login>(),[admin,setAdmin]=useState<Login>()
  const [receipt,setReceipt]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const [uncertain,setUncertain]=useState(false),[expired,setExpired]=useState(false)
  const requestId=useRef(''),trap=useRef<HTMLInputElement>(null)
  const inFlight=useRef(false)
  useEffect(()=>{
    request<Config>('config').then(setConfig).catch(()=>setError('服務尚未連線，請稍後再試。'))
  },[])
  useEffect(()=>{
    const navigate=()=>{
      const adminPage=location.hash==='#/admin'
      if(inFlight.current||(['edit','confirm'].includes(step)&&!confirm('要放棄尚未送出的稿件嗎？'))){
        history.replaceState(null,'',location.pathname)
        return
      }
      reset(adminPage?'admin':'rules')
    }
    window.addEventListener('hashchange',navigate)
    return ()=>window.removeEventListener('hashchange',navigate)
  },[step])
  useEffect(()=>{
    if(step!=='rules')return
    let valid=true
    setNews(null)
    request<News>('news').then(n=>{if(valid)setNews(n)}).catch(()=>{})
    return ()=>{valid=false}
  },[step])
  useEffect(()=>{window.scrollTo(0,0)},[step])
  useEffect(()=>{
    if(!['edit','confirm'].includes(step))return
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[step])
  function go(next:Step){setError('');setStep(next)}
  function reset(next:Step){
    setDraft(defaultDraft());setSession(undefined);setExpired(false);setUncertain(false);setAdmin(undefined);go(next)
  }
  function change(value:Draft){setDraft(value);setError('')}
  async function submit(){
    if(!session||inFlight.current)return
    setError('');setBusy(true);inFlight.current=true
    try{
      const r=await request<{stored:boolean;id:string;code?:string}>('submit',session.token,{
        requestId:requestId.current,agreed:true,policy:policyVersion,website:trap.current?.value||'',draft})
      if(!r.stored||!/^VD-[a-f0-9]{32}$/.test(r.id))throw new Problem('沒有收到完整收件編號。',503)
      setReceipt(shortCode(r));setDraft(defaultDraft());setUncertain(false);go('done')
    }catch(e){
      if(e instanceof Problem&&e.status===401)setExpired(true)
      if(!(e instanceof Problem)||e.status>=500)setUncertain(true)
      setError(errorText(e))
    }finally{inFlight.current=false;setBusy(false)}
  }
  const section=categoryOf(draft)
  const back=(next:Step)=><button className="quiet" disabled={busy||uncertain} onClick={()=>go(next)}><ChevronLeft size={16}/>返回</button>
  const errorBox=error&&<p role="alert" className="warn">{error}</p>
  return <>
    {checking&&<aside className="note" role="note">隔離驗收 · 限粉專帳號 · 只驗證格式，不會送進正式收件匣。請勿使用真實個資。</aside>}
    <header><div className="bar">
      <div className="brand"><svg viewBox="0 0 46 46" width="42" aria-hidden="true"><path d="M7 39L38 7" stroke="#fff4c6" strokeWidth="3" strokeLinecap="round"/><circle cx="15" cy="31" r="9" fill="#c5ff64"/><circle cx="24" cy="22" r="9" fill="white"/><circle cx="33" cy="13" r="9" fill="#ff90bd"/><g fill="#131318"><circle cx="30" cy="12" r="1.4"/><circle cx="36" cy="12" r="1.4"/></g></svg>Voice Drop</div>
      {config?.demo&&<span className="demo">{import.meta.env.MODE==='practice'?'單頁測試':'本機測試'}</span>}
      {step==='admin'&&<button className="quiet" onClick={()=>{location.hash=''}}><LogOut size={16}/>回投稿頁</button>}
      {session&&!['done','admin'].includes(step)&&<button className="quiet" disabled={busy||uncertain} onClick={()=>{if(!draft.category||confirm('登出後會清空未送出稿件。'))reset('rules')}}><LogOut size={16}/>登出</button>}
    </div></header>
    <main>
      {!config?errorBox||<p>載入中…</p>:
      step==='rules'?<Rules news={news} go={()=>go('login')}/>:
      step==='admin'?admin?<Review login={admin} logout={()=>setAdmin(undefined)}/>:<div className="narrow panel auth-card"><ShieldCheck className="lime" size={36}/><h2>小編登入</h2><SignIn config={config} admin onLogin={setAdmin}/></div>:
      step==='login'?<section className="narrow panel auth-card" aria-labelledby="identity-title">
        <div className="auth-top">
          {back('rules')}
          <span className="auth-seal" aria-hidden="true"><ShieldCheck size={30} strokeWidth={1.8}/></span>
        </div>
        <div><h2 id="identity-title">確認投稿身分</h2>
          <p className="auth-intro">系統會依登入帳號自動套用底板。</p>
        </div>
        <div className="account-guide">
          <div className="account-row leaf">
            <span className="guide-mark"><GraduationCap aria-hidden="true"/></span>
            <div><strong>一中生投稿</strong><p>請用學校 Gmail 帳號登入</p><b>@std.tcfsh.tc.edu.tw</b></div>
          </div>
          <div className="account-row sky">
            <span className="guide-mark"><UserRound aria-hidden="true"/></span>
            <div><strong>訪客投稿</strong><p>使用其他 Google 帳號登入</p></div>
          </div>
        </div>
        <SignIn config={config} onLogin={s=>{setSession(s);go('category')}}/>
        <small className="auth-privacy"><LockKeyhole size={14} aria-hidden="true"/>登入信箱不會顯示在圖卡上</small>
      </section>:
      step==='category'?<section className="picker">
        <div className="eyebrow">🍡　{session?.user.student?'一中生':'訪客'} · {session?.user.email}</div>
        <h2>今天想分享什麼？</h2>
        <Categories draft={draft} select={d=>{change(d);if(!categoryOf(d).choices)go('edit')}}/>
        {section?.choices&&<div className="sub"><b>請選擇類型</b>{section.choices.map(n=><button key={n} onClick={()=>{change({...draft,sub:n});go('edit')}}>{plates[n]}<ChevronRight size={17}/></button>)}</div>}
      </section>:
      step==='done'?<section className="narrow panel success">
        <CheckCircle2 size={55} className="lime"/><h2>{checking?'格式驗證成功，未寫入正式表':config.demo?'測試稿已收件':'投稿已收件！'}</h2>
        {!checking&&!config.demo&&<p className="receipt-message">稿件等待審核中~<br/>若有遺失物等急件，可先私訊小編呦！</p>}
        <div className="receipt"><code>{receipt}</code><small>請保留投稿編號，方便日後查詢或申請撤文。</small></div>
        {checking?<button onClick={()=>{location.hash='#/admin'}}>檢查模擬審稿</button>:config.demo&&<small>{import.meta.env.MODE==='practice'?'這篇只存在此分頁，重新整理會清空。':'僅存於本機測試服務，重啟即清空。'}</small>}
        <button className="primary" onClick={()=>reset('rules')}>再投一篇<RotateCcw size={17}/></button>
        <a className="back-to-board" href="https://www.instagram.com/tcfsh_cboy" target="_blank" rel="noopener noreferrer">
          <Instagram size={19} aria-hidden="true"/>回到靠北版<ArrowUpRight size={17} aria-hidden="true"/>
        </a>
      </section>:
      session&&<>
        <div className="row heading">{back(step==='edit'?'category':'edit')}<h2>{step==='edit'?'編輯投稿':'確認投稿'}</h2><span>{session.user.student?'一中生':'訪客'}</span></div>
        <Editor draft={draft} student={session.user.student} setDraft={step==='edit'?change:undefined}>
          {errorBox}
          {step==='edit'?<button className="primary" disabled={busy||!!issue(draft,session.user.student)} onClick={async()=>{
            setBusy(true)
            try{await checkPages(draft,session.user.student);requestId.current=newId();go('confirm')}
            catch(e){setError(errorText(e))}finally{setBusy(false)}
          }}>預覽並確認<ArrowRight size={19}/></button>:<>
            <input type="text" name="website" ref={trap} hidden autoComplete="off" tabIndex={-1}/>
            <span className="muted"><Check size={16}/> 已同意版規 · {session.user.email}</span>
            {uncertain&&<p className="note">尚未確認收件。請保留本頁並以原編號重試，避免重複投稿。</p>}
            {expired?<SignIn config={config} onLogin={s=>{
              if(s.user.email!==session.user.email){setError('請使用原本的帳號。');return}
              setSession(s);setExpired(false);setError('')
            }}/>:<button className="primary" disabled={busy} onClick={submit}><Send size={19}/>{busy?'等待收件確認…':uncertain?'以原編號重試':config.demo?'送出測試稿':'確認送出'}</button>}
          </>}
        </Editor>
      </>}
    </main>
    <footer>© TCFSH_CBOY　 ·　 {config?.demo?'隔離環境，請使用虛構內容':'靠北臺中一中'}</footer>
  </>
}
