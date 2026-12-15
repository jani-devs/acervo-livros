import type { MetadataRoute } from 'next';
export default function manifest():MetadataRoute.Manifest {
  return { name:'Acervo Livros', short_name:'Acervo Livros', start_url:'/', display:'standalone', lang:'pt-BR',
    background_color:'#ffffff', theme_color:'#ffffff',
    icons:[192,512].map(n=>({ src:`/icon-${n}.png`, sizes:`${n}x${n}`, type:'image/png' })) };
}
