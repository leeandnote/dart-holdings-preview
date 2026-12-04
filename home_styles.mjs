import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {parseHTML} from 'linkedom';

export function bundleHomeStyles(dir){
 const file=path.join(dir,'index.html'),{document}=parseHTML(fs.readFileSync(file,'utf8'));
 const nodes=[...document.head.querySelectorAll('style,link[rel="stylesheet"]')];
 if(nodes.length<2)return;
 const chunks=nodes.map(node=>{
  if(node.tagName==='STYLE')return node.textContent;
  const href=node.getAttribute('href');
  if(!/^\/[a-z0-9-]+\.css(\?v=[A-Za-z0-9._-]+)?$/.test(href))throw Error('Unexpected home stylesheet: '+href);
  return fs.readFileSync(path.join(dir,href.slice(1).split('?')[0]),'utf8');
 });
 if(chunks.some(css=>/@import\s/i.test(css)))throw Error('Home bundle cannot contain nested CSS imports');
 // Preserve all inline/external rules in their original cascade order.
 const css=chunks.join('\n'),name='home-'+createHash('sha256').update(css).digest('hex').slice(0,12)+'.css';
 fs.writeFileSync(path.join(dir,name),css);
 const link=document.createElement('link');link.rel='stylesheet';link.href='/'+name;
 nodes[0].before(link);nodes.forEach(node=>node.remove());
 fs.writeFileSync(file,document.toString());
 return name;
}
