(() => {
  'use strict';
  document.body.classList.add('lamp-is-on','desktop-has-been-tried');
  const tellParent=type=>window.parent.postMessage({type},location.origin);
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||event.source!==window.parent)return;
    if(event.data?.type==='experiment:music')document.querySelector('.dock-spotify')?.click();
    if(event.data?.type==='experiment:pause')document.dispatchEvent(new Event('spotify:reset'));
  });
  window.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!document.querySelector('dialog[open]'))tellParent('experiment:escape');
  });
  document.addEventListener('pointerdown',()=>tellParent('experiment:interaction'),{once:true});
  tellParent('experiment:ready');
})();
