(() => {
  'use strict';
  const stage = document.querySelector('#stage');
  const screen = document.querySelector('#screen');
  const lamp = document.querySelector('#lamp');
  const radio = document.querySelector('#radio');
  const expand = document.querySelector('#expand');
  let projection, focused = false, on = true;

  // Solve the planar projective transform from iframe coordinates to the four
  // screen corners exported directly from Blender's calibrated camera.
  function projectiveMatrix(corners, width = 1280, height = 720) {
    const source = [[0,0],[width,0],[width,height],[0,height]];
    const rows = [];
    source.forEach(([x,y], i) => {
      const [u,v] = corners[i];
      rows.push([x,y,1,0,0,0,-u*x,-u*y,u]);
      rows.push([0,0,0,x,y,1,-v*x,-v*y,v]);
    });
    for (let col=0; col<8; col++) {
      let pivot=col;
      for (let row=col+1; row<8; row++) if (Math.abs(rows[row][col])>Math.abs(rows[pivot][col])) pivot=row;
      [rows[col],rows[pivot]]=[rows[pivot],rows[col]];
      const divisor=rows[col][col];
      if (Math.abs(divisor)<1e-12) throw new Error('Invalid screen projection');
      for (let j=col;j<9;j++) rows[col][j]/=divisor;
      for (let row=0;row<8;row++) {
        if (row===col) continue;
        const factor=rows[row][col];
        for (let j=col;j<9;j++) rows[row][j]-=factor*rows[col][j];
      }
    }
    const [a,b,c,d,e,f,g,h]=rows.map(row=>row[8]);
    return `matrix3d(${[a,d,0,g,b,e,0,h,0,0,1,0,c,f,0,1].join(',')})`;
  }

  function layout() {
    if (!projection) return;
    const w=window.innerWidth, h=window.innerHeight;
    // Fill common laptop proportions while keeping every object inside the frame.
    const scale=Math.min(Math.max(w/1920,h/1080),w/(1920*.95),h/(1080*.90));
    const sw=1920*scale, sh=1080*scale;
    const left=(w-sw)/2, top=(h-sh)/2;
    stage.style.transform=`translate(${left}px,${top}px) scale(${scale})`;
    const fromScene=([x,y])=>[left+x*sw,top+y*sh];
    let corners=projection.screen.map(fromScene);
    if (focused) {
      const width=Math.min(w-32,(h-96)*16/9), height=width*9/16;
      const x=(w-width)/2, y=(h-height)/2-12;
      corners=[[x,y],[x+width,y],[x+width,y+height],[x,y+height]];
    }
    screen.style.transform=projectiveMatrix(corners);
    const hitbox=(button,point,bw,bh)=>{
      const [x,y]=fromScene(point), width=Math.max(32,bw*sw), height=Math.max(40,bh*sh);
      Object.assign(button.style,{left:`${x-width/2}px`,top:`${y-height/2}px`,width:`${width}px`,height:`${height}px`});
    };
    const anchor=fromScene(projection.chain.anchor), tip=fromScene(projection.chain.tip);
    const chainLength=tip[1]-anchor[1], chainWidth=Math.max(44,chainLength*.26);
    Object.assign(lamp.style,{left:`${anchor[0]-chainWidth/2}px`,top:`${anchor[1]}px`,width:`${chainWidth}px`,height:`${chainLength/0.72}px`});
    hitbox(radio,projection.radio,.092,.225);
  }

  function setLight(value) {
    on=value;
    document.body.classList.toggle('light-on',on);
    document.body.classList.add('has-explored');
    lamp.setAttribute('aria-pressed',String(on));
    lamp.setAttribute('aria-label',`Pull the lamp cord to turn ${on?'off':'on'} the light`);
    screen.inert=!on;
    if (!on) screen.contentWindow?.postMessage({type:'experiment:pause'},location.origin);
  }
  function setFocus(value) {
    document.dispatchEvent(new Event('experiment:chain-reset'));
    focused=value;
    if (focused) setLight(true);
    document.body.classList.toggle('focused',focused);
    expand.setAttribute('aria-pressed',String(focused));
    expand.innerHTML=focused?'Back to desk <span aria-hidden="true">↙</span>':'Expand desktop <span aria-hidden="true">↗</span>';
    layout();
  }
  document.addEventListener('experiment:lamp-toggle',event=>setLight(event.detail.on));
  radio.addEventListener('click',()=>{
    setLight(true);
    screen.contentWindow?.postMessage({type:'experiment:music'},location.origin);
  });
  expand.addEventListener('click',()=>setFocus(!focused));
  window.addEventListener('keydown',event=>{if(event.key==='Escape'&&focused)setFocus(false);});
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||event.source!==screen.contentWindow)return;
    if(event.data?.type==='experiment:ready')document.body.classList.add('screen-ready');
    if(event.data?.type==='experiment:escape'&&focused)setFocus(false);
    if(event.data?.type==='experiment:interaction')document.body.classList.add('has-explored');
  });
  screen.addEventListener('load',()=>document.body.classList.add('screen-ready'));
  window.addEventListener('resize',layout,{passive:true});
  window.visualViewport?.addEventListener('resize',layout,{passive:true});
  fetch('assets/projection.json?v=20261202r2').then(response=>{
    if(!response.ok)throw new Error('Scene projection is unavailable');
    return response.json();
  }).then(data=>{projection=data;layout();document.body.classList.add('scene-ready');window.initExperimentPullChain();}).catch(()=>{
    document.querySelector('#hint').textContent='The desk could not load. Please refresh or open the original site.';
    screen.hidden=true;lamp.hidden=true;radio.hidden=true;expand.hidden=true;
  });
})();
