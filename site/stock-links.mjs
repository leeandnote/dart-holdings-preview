const selector='.rankName:not(a),.stockButton:not(a),.contractStock,.majorStockCell strong,.majorCurationName strong,.contractStockMeta strong,.rn-stock-chips>span';
let index,loading,queued=false;
async function connect(){
 queued=false;const nodes=[...document.querySelectorAll(selector)].filter(n=>!n.closest('a'));if(!nodes.length)return;
 if(!index){loading||=fetch('/data/stock-index.json').then(r=>r.ok?r.json():[]).catch(()=>[]);index=await loading;}
 for(const node of nodes){
  const text=[...node.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim();
  const matches=index.filter(s=>s.name===text);if(matches.length!==1)continue;
  const anchor=document.createElement('a');anchor.href=matches[0].url;anchor.innerHTML=node.innerHTML;
  if(node.tagName==='STRONG'){node.replaceChildren(anchor);}else{anchor.className=node.className;node.replaceWith(anchor);}
 }
}
const observer=new MutationObserver(()=>{if(!queued){queued=true;requestAnimationFrame(connect);}});
observer.observe(document.body,{subtree:true,childList:true});connect();
