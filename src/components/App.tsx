'use client';
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { search, resolve, type Book } from '@/lib/search';
import { db, detect, download, type Saved } from '@/lib/db';
import Reader, { Icon, PrefControls, type Prefs } from './Reader';

const GENRES = [['Romance','love'],['Ficção','fiction'],['Filosofia','philosophy'],['História','history'],['Suspense','detective'],['Clássicos brasileiros','brazil'],['Poesia','poetry']];
const AUTHORS = ['Machado de Assis','José de Alencar','Eça de Queirós','Lima Barreto','Camilo Castelo Branco'];
const TABS = [['Explorar','M3 11l9-7 9 7v9h-6v-6H9v6H3z'],['Buscar','M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4'],['Biblioteca','M5 4v16M10 4v16M15 5l4 15'],['Ajustes','M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4']];
const TONES = ['#1e2a3d','#243a31','#4d222b','#232326','#3f4a56','#5c4331'];
const PILL = 'shrink-0 rounded-full px-4 py-2 text-sm text-muted aria-pressed:bg-accent aria-pressed:text-on-accent';
type Pick = (b:Book)=>void;

function Cover({b}:{b:Book}) {
  const tone = TONES[[...b.id].reduce((n,c)=>n+c.charCodeAt(0),0) % TONES.length];
  return <div className="relative aspect-[2/3] overflow-hidden rounded-[3px_8px_8px_3px] shadow-[0_18px_28px_-18px_rgba(0,0,0,.6)]" style={{background:tone,containerType:'inline-size'}}>
    <div className="flex h-full flex-col items-center justify-between text-center text-[#f1eadb]" style={{padding:'16cqw 11cqw 11cqw'}}>
      <span className="line-clamp-5 font-serif leading-[1.15]" style={{fontSize:'12.5cqw'}}>{b.title}</span>
      <span className="h-px w-1/4 shrink-0 bg-[#c9a96a]"/>
      <span className="line-clamp-2 opacity-70" style={{fontSize:'7.5cqw'}}>{b.author}</span></div>
    <div className="absolute inset-y-0 left-0 w-[7%] bg-gradient-to-r from-black/30 via-white/15 to-transparent"/>
  </div>;
}
function Shelf({title,list,pick,grid,empty='Nada encontrado. Tente outro termo.'}:{title?:string; list?:Book[]; pick:Pick; grid?:boolean; empty?:string}) {
  const layout = grid ? 'grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6 md:gap-7'
    : 'no-bar -mx-6 flex snap-x scroll-px-6 gap-4 overflow-x-auto px-6 pb-8 md:mx-0 md:grid md:grid-cols-6 md:gap-7 md:overflow-visible md:px-0 md:[&>*:nth-child(n+7)]:hidden';
  const item = `snap-start self-start ${grid ? '' : 'w-32 shrink-0 md:w-auto'}`;
  return <section className="mb-8">{title && <h2 className="mb-4 text-lg font-bold tracking-tight">{title}</h2>}
    {list && !list.length ? <p className="rounded-2xl bg-card px-6 py-10 text-center text-sm text-muted">{empty}</p> :
    <div className={layout}>{list
      ? list.map(b=><button key={b.id} onClick={()=>pick(b)} aria-label={`${b.title}, ${b.author}`} title={b.title} className={item}><Cover b={b}/></button>)
      : [1,2,3,4,5,6].map(i=><div key={i} className={`aspect-[2/3] animate-pulse rounded-lg bg-card ${item}`}/>)}</div>}
  </section>;
}
function Remote({title,q='',topic='',pick,grid}:{title:string; q?:string; topic?:string; pick:Pick; grid?:boolean}) {
  const [list,setList] = useState<Book[]>(), [err,setErr] = useState('');
  useEffect(()=>{ let on = true; setList(undefined); setErr('');
    search(q,topic).then(l=>on&&setList(l)).catch(e=>{ if(on) { setList([]); setErr(e.message); } });
    return ()=>{ on = false; };
  },[q,topic]);
  return <Shelf title={title} list={list} pick={pick} grid={grid} empty={err||undefined}/>;
}

export default function App() {
  const [tab,setTab] = useState(0), [shelf,setShelf] = useState(0), [genre,setGenre] = useState(GENRES[0]);
  const [text,setText] = useState(''), [query,setQuery] = useState('');
  const [sel,setSel] = useState<Book>(), [reading,setReading] = useState<Saved>();
  const [prog,setProg] = useState<number>(), [error,setError] = useState('');
  const [prefs,setP] = useState<Prefs>({theme:'claro',font:110,line:1.6,dim:0});
  const lib = useLiveQuery(()=>db.books.orderBy('lastAt').reverse().toArray());
  const setPrefs = (p:Prefs) => { setP(p); localStorage.setItem('prefs',JSON.stringify(p)); };

  useEffect(()=>{
    try { const s = localStorage.getItem('prefs'); if(s) setP(JSON.parse(s)); } catch {}
    const back = () => setReading(undefined); window.addEventListener('popstate',back);
    if('serviceWorker' in navigator && process.env.NODE_ENV === 'production')
      navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready)
        .then(()=>Promise.all([import('epubjs'),import('dompurify')])).then(async()=>{
          const c = await caches.open('acervo-livros-v1');
          const urls = performance.getEntriesByType('resource').map(e=>e.name).filter(u=>u.startsWith(location.origin+'/_next/'));
          await Promise.allSettled(['/',...urls].map(u=>c.add(u)));
        }).catch(()=>{});
    return ()=>window.removeEventListener('popstate',back);
  },[]);

  const pick:Pick = b => { setError(''); setSel(b); };
  async function act(book:Book, read:boolean) {
    setError(''); setProg(-1);
    try {
      const old = await db.books.get(book.id);
      const full = await resolve(old?.url ? {...book,url:old.url,format:old.format} : book);
      const blob = old?.blob ?? await download(full.url!, setProg);
      const format = await detect(blob), offline = !read || !!old?.offline;
      const saved:Saved = {...full, ...old, url:full.url, format, offline, blob:offline?blob:undefined, lastAt:Date.now()};
      await db.books.put(saved);
      if(read) { history.pushState({reader:true},''); setReading({...saved,blob}); }
      setSel(undefined);
    } catch(e) { setError((e as Error).message); } finally { setProg(undefined); }
  }
  const saved = lib?.find(b=>b.id === sel?.id), busy = prog !== undefined;

  const last = lib?.[0], pct = Math.round((last?.percent??0)*100);

  const [featured,setFeatured] = useState<Book>();
  useEffect(()=>{ search('Dom Casmurro').then(l=>setFeatured(l[0])).catch(()=>{}); },[]);
  const hero = last ?? featured;

  return <main className="mx-auto max-w-5xl px-6 pb-32 md:px-10" style={{paddingTop:'calc(2rem + env(safe-area-inset-top))'}}>
    <header className="mb-7"><h1 className={tab ? 'text-3xl font-extrabold tracking-tight' : 'font-serif text-xl'}>{tab ? TABS[tab][0] : 'Acervo Livros'}</h1></header>
    <div key={tab} className="animate-rise">
    {tab === 0 && <>
      {hero && <button onClick={()=>{pick(hero); act(hero,true);}} className="mb-12 flex w-full items-center gap-6 rounded-[28px] bg-[#161619] p-7 text-left text-white md:gap-16 md:p-14">
        <div className="min-w-0 flex-1"><p className="text-sm text-white/60">{last ? 'Continue lendo' : 'Para começar'}</p>
          <p className="mt-2 line-clamp-3 font-serif text-2xl leading-tight md:text-5xl">{hero.title}</p><p className="mt-2 text-sm text-white/60">{hero.author}</p>
          <span className="mt-6 inline-block rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black">{last ? `Continuar, ${pct}%` : 'Ler agora'}</span></div>
        <div className="w-28 shrink-0 md:w-52"><Cover b={hero}/></div></button>}
      {lib && lib.length > 1 && <Shelf title="Outras leituras" list={lib.slice(1)} pick={pick}/>}
      <Remote title="Clássicos em português" q="Machado de Assis" pick={pick}/>
      <Remote title="Mais baixados" pick={pick}/>
      <div className="no-bar -mx-6 mb-5 flex gap-1 overflow-x-auto px-6 md:mx-0 md:px-0">{GENRES.map(g=><button key={g[1]} onClick={()=>setGenre(g)} aria-pressed={g===genre} className={PILL}>{g[0]}</button>)}</div>
      <Remote title={genre[0]} topic={genre[1]} pick={pick}/>
      {last && <Remote title="Baseado no que você leu" q={last.author} pick={pick}/>}
    </>}
    {tab === 1 && <>
      <form className="mb-4" onSubmit={e=>{e.preventDefault(); setQuery(text.trim()); (document.activeElement as HTMLElement)?.blur();}}>
        <input autoFocus={!query} type="search" enterKeyHint="search" aria-label="Buscar livros" value={text} onChange={e=>setText(e.target.value)} placeholder="Título ou autor" className="w-full rounded-full border border-line bg-card px-5 py-3"/></form>
      {query ? <Remote title={`Resultados para “${query}”`} q={query} pick={pick} grid/> :
        <div className="divide-y divide-line">{AUTHORS.map(a=><button key={a} onClick={()=>{setText(a); setQuery(a);}} className="block w-full py-4 text-left font-serif text-lg">{a}</button>)}</div>}
    </>}
    {tab === 2 && <>
      <div className="mb-6 flex gap-1">{['Lendo','Offline'].map((n,i)=><button key={n} onClick={()=>setShelf(i)} aria-pressed={shelf===i} className={PILL}>{n}</button>)}</div>
      <Shelf list={shelf ? lib?.filter(b=>b.offline) : lib} pick={pick} grid empty={shelf ? 'Toque em um livro e escolha Baixar offline para ler sem internet.' : 'Sua estante está vazia. Escolha um livro em Explorar.'}/>
    </>}
    {tab === 3 && <><div className="rounded-2xl border border-line bg-card p-5"><PrefControls prefs={prefs} set={setPrefs}/></div>
      <button className="mt-8 w-full text-sm text-red-600" onClick={()=>confirm('Apagar todos os livros e o progresso?') && db.books.clear()}>Apagar biblioteca</button></>}

    </div>

    {sel && <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/50 md:items-center backdrop-blur-sm" onClick={()=>!busy && setSel(undefined)}>
      <div role="dialog" aria-modal="true" aria-label={sel.title} className="animate-rise max-h-[90%] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-paper md:max-w-md md:rounded-3xl px-8 pt-3 text-center" style={{paddingBottom:'calc(1.5rem + env(safe-area-inset-bottom))'}} onClick={e=>e.stopPropagation()}>
        <div className="mx-auto mb-6 h-1 w-10 rounded-full bg-line"/>
        <div className="mx-auto w-32"><Cover b={sel}/></div>
        <h3 className="mt-6 font-serif text-2xl leading-tight">{sel.title}</h3><p className="mt-1 text-muted">{sel.author}</p>
        <p className="mt-3 text-xs text-muted">{sel.source}{sel.format && `, ${sel.format.toUpperCase()}`}</p>
        {busy && <><progress className="mt-4 h-1 w-full" max={1} value={prog! < 0 ? undefined : prog}/><p className="text-xs text-muted">{prog! < 0 ? 'Preparando…' : `Baixando… ${Math.round(prog!*100)}%`}</p></>}
        {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
        <button disabled={busy} onClick={()=>act(sel,true)} className="mt-6 w-full rounded-full bg-accent py-4 font-semibold text-on-accent disabled:opacity-50">{saved ? 'Continuar lendo' : 'Ler agora'}</button>
        <button disabled={busy || saved?.offline} onClick={()=>act(sel,false)} className="mt-2 w-full py-3 font-medium text-accent disabled:text-muted">{saved?.offline ? 'Salvo no aparelho' : 'Baixar offline'}</button>
        {saved && <button disabled={busy} className="text-xs text-muted underline" onClick={()=>{db.books.delete(saved.id); setSel(undefined);}}>Remover da biblioteca</button>}
      </div></div>}

    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper md:bottom-5 md:left-1/2 md:right-auto md:w-[26rem] md:-translate-x-1/2 md:overflow-hidden md:rounded-full md:border md:shadow-xl" style={{paddingBottom:'env(safe-area-inset-bottom)'}}>
      <div className="flex">{TABS.map(([label,d],i)=><button key={label} onClick={()=>setTab(i)} aria-current={tab===i ? 'page' : undefined} className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] ${tab===i ? 'font-bold text-ink' : 'text-muted'}`}><Icon d={d}/>{label}</button>)}</div>
    </nav>
    {reading && <Reader book={reading} prefs={prefs} setPrefs={setPrefs} onClose={()=>history.back()}/>}
  </main>;
}
