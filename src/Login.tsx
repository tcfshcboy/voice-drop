import {useEffect,useRef,useState} from 'react'
import {BadgeCheck,UserRound,PenLine} from 'lucide-react'
import {request,errorText} from './client.ts'
import type {Login as Session,Config} from './client.ts'
import type {User} from './model.ts'

type Google={accounts:{id:{
  initialize:(config:{client_id:string;callback:(v:{credential:string})=>void;auto_select:boolean})=>void
  renderButton:(element:HTMLElement,style:Record<string,string|number>)=>void
}}}
declare global{interface Window{google?:Google}}
export default function Login({config,onLogin,admin=false}:{config:Config;onLogin:(s:Session)=>void;admin?:boolean}){
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  const button=useRef<HTMLDivElement>(null)
  async function sign(token:string){
    setBusy(true);setError('')
    try{
      const user=await request<User>('me',token)
      if(admin&&!user.admin)throw Error('此帳號沒有小編權限。')
      onLogin({user,token})
    }catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  const signRef=useRef(sign)
  signRef.current=sign
  useEffect(()=>{
    if(config.demo)return
    let active=true,renderedWidth=0
    const fitButton=()=>{
      const slot=button.current
      if(!active||!slot||!window.google)return
      const width=Math.min(400,slot.clientWidth)
      if(!width||width===renderedWidth)return
      renderedWidth=width
      slot.replaceChildren()
      window.google.accounts.id.renderButton(slot,{theme:'outline',size:'large',shape:'pill',width,locale:'zh_TW'})
    }
    const resize=new ResizeObserver(fitButton)
    const render=()=>{
      if(!active||!button.current||!window.google)return
      window.google.accounts.id.initialize({client_id:config.clientId,auto_select:false,callback:r=>{if(active)signRef.current(r.credential)}})
      resize.observe(button.current)
      fitButton()
    }
    let script:HTMLScriptElement|undefined
    if(window.google)render()
    else{
      script=document.createElement('script')
      script.src='https://accounts.google.com/gsi/client?hl=zh_TW'
      script.onload=render
      script.onerror=()=>setError('Google 登入載入失敗，請重試。')
      document.head.appendChild(script)
    }
    return ()=>{active=false;resize.disconnect();script?.remove()}
  },[config])
  return <div className="login">
    {config.demo?<><p>使用本機測試帳號，請勿輸入真實個資。</p>
      {admin?<button disabled={busy} onClick={()=>sign('editor')}><PenLine/>測試小編</button>:<>
        <button disabled={busy} onClick={()=>sign('student')}><BadgeCheck/>測試一中生</button>
        <button disabled={busy} onClick={()=>sign('visitor')}><UserRound/>測試訪客</button></>}</>:
      <>{admin&&<p>請使用指定的小編 Google 帳號。</p>}<div className="google-slot" ref={button}/></>}
    {busy&&<span>驗證中…</span>}{error&&<div role="alert" className="warn">{error}</div>}
  </div>
}
