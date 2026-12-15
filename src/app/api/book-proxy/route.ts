import { NextRequest } from 'next/server';
export const runtime = 'nodejs';
export const maxDuration = 60;
const MAX = 40 * 1024 * 1024;
// Lista estrita: IPs, localhost e qualquer outro host são recusados.
const HOSTS = ['gutenberg.org','www.gutenberg.org','archive.org','www.archive.org','openlibrary.org','standardebooks.org','www.standardebooks.org'];
const ARCHIVE_NODE = /^(ia|dn)\d+\.(us|ca|eu)\.archive\.org$/;
const TYPES = ['application/epub+zip','application/zip','application/pdf','application/octet-stream'];
const fail = (m:string, status=400) => new Response(m, { status });

function safe(raw:string, base?:URL) {
  const u = new URL(raw, base);
  if(u.protocol === 'http:') u.protocol = 'https:';
  if(u.protocol !== 'https:' || u.port || u.username || u.password || !(HOSTS.includes(u.hostname) || ARCHIVE_NODE.test(u.hostname)))
    throw new Error('Endereço não permitido');
  return u;
}

export async function GET(req:NextRequest) {
  try {
    const signal = AbortSignal.timeout(55_000);
    let url = safe(req.nextUrl.searchParams.get('url') ?? '');
    let res:Response;
    for(let hop=0;;hop++) {
      res = await fetch(url, { redirect:'manual', signal, cache:'no-store' });
      if(res.status < 300 || res.status >= 400) break;
      const loc = res.headers.get('location');
      if(!loc || hop >= 5) return fail('Redirecionamento inválido', 502);
      url = safe(loc, url);
    }
    if(!res.ok || !res.body) return fail('A fonte não entregou o arquivo', 502);
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const length = Number(res.headers.get('content-length'));
    if(!TYPES.includes(type)) return fail('Tipo de conteúdo não permitido', 415);
    if(length > MAX) return fail('Arquivo grande demais', 413);
    const reader = res.body.getReader();
    let head:Uint8Array = new Uint8Array(0);
    while(head.length < 4) { const {done,value} = await reader.read(); if(done) break; head = Buffer.concat([head,value]); }
    const sig = Buffer.from(head.subarray(0,4)).toString('latin1');
    if(sig !== 'PK\x03\x04' && sig !== '%PDF') { await reader.cancel(); return fail('O arquivo não é EPUB nem PDF', 415); }
    let size = 0, first:Uint8Array|null = head;
    const body = new ReadableStream({
      async pull(c) {
        let chunk = first; first = null;
        if(!chunk) { const r = await reader.read(); if(r.done) return c.close(); chunk = r.value; }
        size += chunk.length;
        if(size > MAX) { await reader.cancel(); return c.error(new Error('Limite excedido')); }
        c.enqueue(chunk);
      },
      cancel: () => reader.cancel(),
    });
    const headers = new Headers({ 'content-type': sig === '%PDF' ? 'application/pdf' : 'application/epub+zip', 'x-content-type-options':'nosniff', 'content-disposition':'attachment' });
    if(length && !res.headers.get('content-encoding')) headers.set('x-file-size', String(length));
    return new Response(body, { headers });
  } catch(e) {
    return fail(e instanceof Error ? e.message : 'Erro no proxy', 400);
  }
}
