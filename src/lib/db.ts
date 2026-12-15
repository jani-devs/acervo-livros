import Dexie, { type Table } from 'dexie';
import type { Book } from './search';
export type Saved = Book & { blob?:Blob; offline?:boolean; cfi?:string; percent?:number; lastAt:number };
export const db = new Dexie('acervo-livros') as Dexie & { books: Table<Saved,string> };
db.version(1).stores({ books:'id,lastAt' });

export async function detect(blob:Blob):Promise<'epub'|'pdf'> {
  const read = async (b:Blob) => new TextDecoder('latin1').decode(await b.arrayBuffer());
  const head = await read(blob.slice(0,5)), tail = await read(blob.slice(-66000));
  if(head.startsWith('PK\x03\x04') && tail.includes('PK\x05\x06')) return 'epub';
  if(head.startsWith('%PDF-') && tail.includes('%%EOF')) return 'pdf';
  throw new Error('Arquivo incompleto ou corrompido. Tente baixar de novo.');
}
export async function download(url:string, progress:(p:number)=>void) {
  const r = await fetch(`/api/book-proxy?url=${encodeURIComponent(url)}`);
  if(!r.ok || !r.body) throw new Error((await r.text()) || 'Falha no download.');
  const total = Number(r.headers.get('x-file-size')), reader = r.body.getReader();
  const parts:BlobPart[] = []; let n = 0;
  for(;;) { const {done,value} = await reader.read(); if(done) break; parts.push(value as BlobPart); n += value.length; progress(total ? Math.min(n/total,1) : -1); }
  return new Blob(parts);
}
