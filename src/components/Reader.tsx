/* eslint-disable */
'use client';
import { useEffect, useRef, useState } from 'react';
import { db, type Saved } from '@/lib/db';

export type Prefs = { theme:'claro'|'sepia'|'amoled'; font:number; line:number; dim:number };
export const THEMES = { claro:['#fdfdfb','#17181c'], sepia:['#f1e4c9','#46351f'], amoled:['#000000','#b9b9bd'] };
const NAMES = { claro:'Claro', sepia:'Sépia', amoled:'Noturno' };

export function Icon({d}:{d:string}) {
  return <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d}/></svg>;
}
export function PrefControls({prefs,set}:{prefs:Prefs; set:(p:Prefs)=>void}) {
  const range = (label:string, key:'font'|'line'|'dim', min:number, max:number, step:number) => (
    <label className="flex items-center gap-4 text-sm"><span className="w-24">{label}</span>
      <input className="flex-1" type="range" min={min} max={max} step={step} value={prefs[key]} onChange={e=>set({...prefs,[key]:+e.target.value})}/></label>);
  return <div className="space-y-4">
    <div className="flex justify-around">{(Object.keys(THEMES) as Prefs['theme'][]).map(t=>
      <button key={t} onClick={()=>set({...prefs,theme:t})} aria-pressed={prefs.theme===t} className="group flex flex-col items-center gap-1 text-xs">
        <span style={{background:THEMES[t][0],color:THEMES[t][1]}} className="grid size-11 place-items-center rounded-full border border-current/20 font-serif text-base group-aria-pressed:ring-2 group-aria-pressed:ring-accent">Aa</span>{NAMES[t]}</button>)}</div>
    {range('Tamanho','font',80,180,10)}{range('Entrelinhas','line',1.2,2.2,.1)}{range('Escurecer','dim',0,.7,.05)}
  </div>;
}

export default function Reader({book,prefs,setPrefs,onClose}:{book:Saved; prefs:Prefs; setPrefs:(p:Prefs)=>void; onClose:()=>void}) {
  const box = useRef<HTMLDivElement>(null), rend = useRef<any>(null), start = useRef(0);
  const [ui,setUi] = useState(true), [ready,setReady] = useState(false), [pct,setPct] = useState(book.percent??0);
  const [err,setErr] = useState(''), [pdf,setPdf] = useState(''), [panel,setPanel] = useState(false);
  const [bg,fg] = THEMES[prefs.theme];

  useEffect(()=>{
    if(book.format === 'pdf') { const u = URL.createObjectURL(new Blob([book.blob!],{type:'application/pdf'})); setPdf(u); return ()=>URL.revokeObjectURL(u); }
    let epub:any, dead = false;
    (async()=>{
      const [{default:ePub},{default:DOMPurify}] = await Promise.all([import('epubjs'),import('dompurify')]);
      const data = await book.blob!.arrayBuffer(); if(dead) return;
      epub = ePub(data); await epub.opened; if(dead) return;
      // Sanitiza cada capítulo depois que o epubjs troca os recursos por blob:
      epub.spine.hooks.serialize.register((_:string, s:any)=>{
        s.output = DOMPurify.sanitize(s.output, { WHOLE_DOCUMENT:true, PARSER_MEDIA_TYPE:'application/xhtml+xml', ADD_TAGS:['link'], ADD_ATTR:['rel'],
          FORBID_TAGS:['script','iframe','object','embed','form','meta','base'],
          ALLOWED_URI_REGEXP:/^(?:blob:|#|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i });
      });
      const r = epub.renderTo(box.current!, { width:'100%', height:'100%', flow:'paginated', allowScriptedContent:false });
      rend.current = r;
      r.on('relocated', (l:any)=>{
        const patch:Partial<Saved> = { cfi:l.start.cfi, lastAt:Date.now() };
        if(epub.locations.length()) { patch.percent = epub.locations.percentageFromCfi(l.start.cfi); setPct(patch.percent!); }
        db.books.update(book.id, patch);
      });
      await r.display(book.cfi); if(dead) return; setReady(true);
      await epub.locations.generate(1600); if(!dead) r.reportLocation();
    })().catch(()=>setErr('Não foi possível abrir este EPUB.'));
    return ()=>{ dead = true; epub?.destroy(); };
  },[book]);

  useEffect(()=>{ const r = rend.current; if(!r || !ready) return;
    r.themes.override('color',fg,true); r.themes.override('background',bg,true);
    r.themes.override('line-height',String(prefs.line),true); r.themes.fontSize(prefs.font+'%');
  },[prefs,ready,bg,fg]);

  const up = (x:number) => {
    const dx = x - start.current, tap = Math.abs(dx) < 10, at = x / window.innerWidth;
    if(dx < -40 || (tap && at > .7)) rend.current?.next();
    else if(dx > 40 || (tap && at < .3)) rend.current?.prev();
    else if(tap) { setUi(v=>!v); setPanel(false); }
  };
  const fade = `transition-opacity ${ui ? '' : 'pointer-events-none opacity-0'}`;
  return <div className="fixed inset-0 z-50 flex flex-col" style={{background:bg,color:fg}}>
    <header className={`flex items-center gap-2 px-3 py-2 ${fade}`} style={{paddingTop:'max(.5rem,env(safe-area-inset-top))'}}>
      <button onClick={onClose} aria-label="Voltar" className="p-2"><Icon d="M15 5l-7 7 7 7"/></button>
      <p className="flex-1 truncate text-center font-serif text-sm">{book.title}</p>
      <button onClick={()=>setPanel(v=>!v)} aria-label="Aparência" aria-expanded={panel} className="w-10 p-2 font-serif">Aa</button></header>
    <div className="relative min-h-0 flex-1 px-4">
      {book.format === 'pdf'
        ? <div className="space-y-6 p-4 text-center"><p>Este livro está em PDF. Abra no leitor do seu aparelho.</p>
            <a className="inline-block rounded-full border px-6 py-3" href={pdf} download={`${book.title}.pdf`}>Abrir PDF</a></div>
        : <><div ref={box} className="mx-auto h-full max-w-2xl"/>
            {!ready && <p className="absolute inset-0 grid place-items-center text-sm">{err || 'Abrindo o livro…'}</p>}
            <div className="absolute inset-0 touch-none" onPointerDown={e=>start.current=e.clientX} onPointerUp={e=>up(e.clientX)}/></>}
    </div>
    <footer className={`px-8 pt-4 ${fade}`} style={{paddingBottom:'max(1rem,env(safe-area-inset-bottom))'}}>
      <div className="h-0.5 bg-current/15"><div className="h-full bg-current/60" style={{width:`${pct*100}%`}}/></div>
      <p className="mt-2 text-center text-xs opacity-70">{Math.round(pct*100)}% lido</p></footer>
    <div className="pointer-events-none fixed inset-0 bg-black" style={{opacity:prefs.dim}}/>
    {panel && <div className="absolute inset-x-0 bottom-0 rounded-t-3xl p-6 shadow-[0_-10px_40px_rgba(0,0,0,.25)]" style={{background:bg}}>
      <PrefControls prefs={prefs} set={setPrefs}/>
      <button onClick={()=>setPanel(false)} className="mt-4 w-full py-2 text-sm">Fechar</button></div>}
  </div>;
}
