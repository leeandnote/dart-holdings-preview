document.querySelectorAll('[data-stock-filter]').forEach(button=>button.addEventListener('click',()=>{
 document.querySelectorAll('[data-stock-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
 document.querySelectorAll('[data-stock-type]').forEach(row=>{row.hidden=button.dataset.stockFilter!=='전체'&&row.dataset.stockType!==button.dataset.stockFilter;});
}));
