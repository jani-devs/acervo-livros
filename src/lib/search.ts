/* eslint-disable */
export type Book = { id:string; title:string; author:string; cover?:string; subjects:string[]; source:string; format?:'epub'|'pdf'; url?:string; ia?:string[] };
type Adapter = (q:string, topic:string)=>Promise<Book[]>;
const json = async (u:string) => { const r = await fetch(u,{signal:AbortSignal.timeout(25000)}); if(!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };

const gutendex:Adapter = async (q,topic) => {
  const p = new URLSearchParams({languages:'pt'}); if(q) p.set('search',q); if(topic) p.set('topic',topic);
  return (await json(`https://gutendex.com/books/?${p}`)).results.map((b:any):Book => {
    const epub=b.formats['application/epub+zip'], pdf=b.formats['application/pdf'];
    return { id:`pg-${b.id}`, title:b.title, author:b.authors[0]?.name?.split(', ').reverse().join(' ') ?? 'Autor desconhecido',
      cover:b.formats['image/jpeg'], subjects:b.subjects.slice(0,4), source:'Project Gutenberg', url:epub??pdf, format:epub?'epub':pdf?'pdf':undefined };
  });
};
const openLibrary:Adapter = async (q,topic) => {
  const query=[q, topic&&`subject:${topic}`, 'language:por', 'ebook_access:public'].filter(Boolean).join(' ');
  const p=new URLSearchParams({q:query,limit:'20',fields:'key,title,author_name,cover_i,subject,ia'});
  return (await json(`https://openlibrary.org/search.json?${p}`)).docs.map((b:any):Book => ({
    id:`ol-${b.key.split('/').pop()}`, title:b.title, author:b.author_name?.[0]??'Autor desconhecido',
    cover:b.cover_i?`https://covers.openlibrary.org/b/id/${b.cover_i}-M.jpg`:undefined,
    subjects:b.subject?.slice(0,4)??[], source:'Open Library / Internet Archive', ia:b.ia?.slice(0,3) }));
};
// Nova fonte: implemente Adapter e inclua aqui.
const adapters:Adapter[] = [gutendex, openLibrary];

export async function search(q='', topic=''):Promise<Book[]> {
  const res = await Promise.allSettled(adapters.map(a=>a(q,topic)));
  if(res.every(r=>r.status==='rejected')) throw new Error('Nenhuma fonte respondeu. Verifique a conexão.');
  return res.flatMap(r=>r.status==='fulfilled'?r.value:[]);
}
export async function resolve(b:Book):Promise<Book> {
  if(b.url) return b;
  for(const id of b.ia??[]) {
    try {
      const files:any[] = (await json(`https://archive.org/metadata/${encodeURIComponent(id)}`)).files??[];
      const ok = files.filter(f=>f.private!=='true' && !/_lcp|encrypted/i.test(f.name));
      const f = ok.find(f=>/\.epub$/i.test(f.name)) ?? ok.find(f=>/\.pdf$/i.test(f.name));
      if(f) return {...b, url:`https://archive.org/download/${id}/${encodeURIComponent(f.name)}`, format:/pdf$/i.test(f.name)?'pdf':'epub'};
    } catch {}
  }
  throw new Error('Este título tem apenas a ficha, sem arquivo EPUB ou PDF aberto.');
}
