import {useEffect,useRef,useState} from 'react'
import {Download,Expand,X} from 'lucide-react'
import {categoryOf,plateFor,plates,fonts} from './model.ts'
import type {Draft,Page} from './model.ts'

const segment=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh-Hant',{granularity:'grapheme'}):null
export function wrap(str:string,measure:(s:string)=>number){
  const lines:string[]=[]
  for(const para of str.split('\n')){
    const glyphs=segment?Array.from(segment.segment(para),p=>p.segment):Array.from(para)
    let line:string[]=[]
    for(const ch of glyphs){
      if(line.length&&measure(line.join('')+ch)>684){
        const carry:string[]=[]
        if(line.length>1&&/^[」』）】》〉，。！？、；：…,.!?”’]/u.test(ch))carry.unshift(line.pop()!)
        while(line.length>1&&/[「『（【《〈“‘]$/u.test(line.at(-1)!))carry.unshift(line.pop()!)
        lines.push(line.join(''))
        line=carry
      }
      line.push(ch)
    }
    lines.push(line.join(''))
  }
  return lines
}
const colors=['#fff','#143866','#143866','#7c1a77','#7c1a77','#30582d','#503458','#503458','#173960','#173960','#123868','#12486a']
const backgrounds=new Map<number,Promise<HTMLImageElement>>()
async function image(src:string){
  const im=new Image()
  im.src=src
  await im.decode()
  if(im.naturalWidth*im.naturalHeight>50_000_000)throw Error('圖片解析度過大。')
  return im
}
const dataUrl=(p:Page)=>'data:'+p.media!.type+';base64,'+p.media!.data
export async function render(canvas:HTMLCanvasElement,p:Page,id:number){
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#101113';ctx.fillRect(0,0,1080,1350)
  if(p.media){
    const pic=await image(dataUrl(p))
    const ratio=Math.min(1080/pic.width,1350/pic.height)
    const w=pic.width*ratio,h=pic.height*ratio
    ctx.drawImage(pic,(1080-w)/2,(1350-h)/2,w,h)
    return '完整附圖'
  }
  if(id){
    if(!backgrounds.has(id))backgrounds.set(id,image(import.meta.env.BASE_URL+'plates/'+id+'.png').catch(e=>{backgrounds.delete(id);throw e}))
    ctx.drawImage((await backgrounds.get(id))!,0,0)
  }
  const font=fonts[p.font].family
  if(font!=='sans-serif'&&!(await document.fonts.load('60px '+font,'一中')).length)throw Error('字型載入失敗，請稍後重試。')
  ctx.fillStyle=colors[id];ctx.textAlign='center';ctx.textBaseline='middle'
  if(!p.text.trim()){
    ctx.font='48px Huninn';ctx.globalAlpha=.5;ctx.fillText('在這裡預覽你的投稿',540,675)
    return ''
  }
  if(p.text.length<=150&&p.text.split('\n').length<=13){
    // Shape each grapheme separately for AbbrFes. Its word ligatures can change a post's meaning.
    const literal=fonts[p.font].literal
    const glyphs=(text:string)=>segment?Array.from(segment.segment(text),v=>v.segment):Array.from(text)
    for(let size=p.size;size>=40;size-=2){
      ctx.font=size+'px '+font
      const advance=(t:string)=>ctx.measureText(t).width
      const width=(t:string)=>literal?glyphs(t).reduce((sum,g)=>sum+advance(g),0):advance(t)
      const lines=wrap(p.text,width),step=Math.round(size*1.38)
      if((lines.length-1)*step+size<=748&&lines.every(s=>width(s)<=684)){
        ctx.textAlign=(['left','center','right'] as const)[p.align]
        lines.forEach((line,n)=>{
          const y=675+(n-(lines.length-1)/2)*step
          if(!literal){ctx.fillText(line,[198,540,882][p.align],y);return}
          ctx.textAlign='left'
          let x=198+(684-width(line))*p.align/2
          for(const g of glyphs(line)){ctx.fillText(g,x,y);x+=advance(g)}
        })
        return size+' px · '+lines.length+' 行'
      }
    }
  }
  throw Error('文字放不下，請縮短或減少換行。')
}
export const isMotion=(p:Page)=>p.media?.type.startsWith('video/')||p.media?.type==='image/gif'
export async function checkPages(d:Draft,student:boolean){
  for(const [i,p] of d.pages.entries()){
    if(isMotion(p))continue
    const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350
    try { await render(canvas,p,plateFor(d,student)) }
    catch(e){throw Error('第 '+(i+1)+' 版 · '+(e instanceof Error?e.message:'無法產生預覽'))}
  }
}
export function Preview({draft,student,index,download}:{draft:Draft;student:boolean;index:number;download?:string}){
  const p=draft.pages[index],id=plateFor(draft,student),ref=useRef<HTMLCanvasElement>(null)
  const [label,setLabel]=useState(''),[error,setError]=useState(''),[zoom,setZoom]=useState('')
  const pending=!!p.media&&!p.media.data
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    let done=false
    setLabel('');setError('')
    if(pending||isMotion(p))return
    const tmp=document.createElement('canvas');tmp.width=1080;tmp.height=1350
    const ctx=ref.current?.getContext('2d')
    ctx?.clearRect(0,0,1080,1350)
    render(tmp,p,id).then(result=>{
      if(!done){ctx?.drawImage(tmp,0,0);setLabel(result)}
    }).catch(e=>{if(!done)setError(e instanceof DOMException?'圖片或底板讀取失敗。':e.message)})
    return ()=>{done=true}
  },[p,id,pending])
  const title=p.media?'獨立附件':plates[id]
  return <div className="preview">
    <div className="row thin"><span className="live">{title}</span><span>{index+1} / {draft.pages.length} 版</span></div>
    {pending?<div className="empty">附件載入中</div>:isMotion(p)?
      p.media!.type==='image/gif'?<img className="motion" src={dataUrl(p)} alt="投稿動圖"/>:
      <video className="motion" src={dataUrl(p)} controls playsInline preload="metadata"/>:
      <button className="canvas" aria-label="放大圖卡" onClick={()=>{setZoom(ref.current!.toDataURL());dialog.current?.showModal()}}>
        <canvas width="1080" height="1350" ref={ref}/><Expand size={16}/>
      </button>}
    <div className="row thin"><span>{isMotion(p)?'保留原檔':label}</span>
      {!isMotion(p)&&!categoryOf(draft).special&&<span>1080 × 1350</span>}</div>
    {error&&<p className="warn">{error}</p>}
    {download&&!pending&&(isMotion(p)||!!label)&&!error&&<button className="primary" onClick={()=>{
      const save=(url:string)=>{
        const a=document.createElement('a')
        a.href=url
        a.download=download+'-'+(index+1)+'.'+(isMotion(p)?p.media!.type.split('/')[1]:'png')
        document.body.appendChild(a);a.click();a.remove()
        if(url.startsWith('blob:'))setTimeout(()=>URL.revokeObjectURL(url),60000)
      }
      if(isMotion(p))save(dataUrl(p))
      else{
        setZoom(ref.current!.toDataURL('image/png'));dialog.current?.showModal()
        ref.current!.toBlob(blob=>{if(blob)save(URL.createObjectURL(blob))},'image/png')
      }
    }}><Download size={18}/>下載本版{isMotion(p)?'原檔':' PNG'}</button>}
    <dialog ref={dialog} className="zoom" onClick={()=>dialog.current?.close()}>
      <button aria-label="關閉預覽"><X/></button>{download&&<small>若未開始下載，可長按或右鍵儲存下方原尺寸圖片。</small>}{zoom&&<img src={zoom} alt={title} onClick={e=>e.stopPropagation()}/>}
    </dialog>
  </div>
}
