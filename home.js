/* Copyright (c) 2026 Mohammadamin Zare. All rights reserved. See LICENSE. */
(function(){
  // Fade out before moving to another page (only where the browser has no built-in page transitions)
  if(document.documentElement.classList.contains('vt-fallback')&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    document.addEventListener('click',function(e){
      var a=e.target.closest('a[href]');
      if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||a.target==='_blank')return;
      var href=a.getAttribute('href');
      if(!href||href.charAt(0)==='#'||/^(https?:|mailto:|tel:)/.test(href))return;
      e.preventDefault();
      document.body.classList.add('leaving');
      setTimeout(function(){location.href=a.href},280);
    });
    window.addEventListener('pageshow',function(){document.body.classList.remove('leaving')});
  }
})();
(function(){
  // Hero video: plays the clips below (6-second shots of fieldwork scenes, placed next to this page) in a loop.
  // Each clip starts playing just before the previous one ends, then fades in slowly over it while both keep moving.
  // Sizes: -m (1080x1920 portrait) on phones, -hd (1440p) on large or high-density screens, plain (1080p) otherwise.
  // A missing size falls back to the plain file; a missing clip is skipped.
  var FADE=1.6;
  var small=window.matchMedia('(max-width: 760px)').matches;
  var saveData=!!(navigator.connection&&navigator.connection.saveData);
  var dpr=window.devicePixelRatio||1;
  var big=!small&&!saveData&&Math.max(window.innerWidth,(screen&&screen.width)||0)*dpr>=2200;
  var sizes=small?['-m','']:big?['-hd','']:[''];
  var clips=['hero-1','hero-2','hero-8','hero-3','hero-7','hero-4','hero-5','hero-9','hero-6'];
  var vids=[document.getElementById('vA'),document.getElementById('vB')];
  var ctrl=document.getElementById('vidCtrl');
  var reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ok=clips.map(function(){return true});
  var front=0,paused=reduce,started=false,switching=false,waiting=false;
  function nextIdx(from){
    for(var n=1;n<=clips.length;n++){var k=(from+n)%clips.length;if(ok[k])return k}
    return -1;
  }
  function load(v,k,level){
    level=level||0;
    v.dataset.k=k;v.dataset.level=level;
    v.src=clips[k]+sizes[level]+'.mp4';v.load();
  }
  function play(v){if(paused)return;var p=v.play();if(p&&p.catch)p.catch(function(){})}
  function ready(v){return v.readyState>=3}
  function first(v){
    started=true;front=vids.indexOf(v);
    v.parentNode.classList.add('top','on');play(v);
  }
  // Runs fn once the clip is really showing moving pictures, so the fade never starts on a frozen or empty frame
  function whenMoving(v,fn){
    var done=false,go=function(){if(!done){done=true;fn()}};
    if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(go);else v.addEventListener('timeupdate',go,{once:true});
    setTimeout(go,250);
  }
  // Fade the waiting clip in over the current one.
  function bringIn(v){
    var old=vids[front],a=v.parentNode,b=old.parentNode;
    if(v===old||switching)return;
    switching=true;waiting=false;
    try{v.currentTime=0}catch(e){}
    play(v);
    whenMoving(v,function(){
      b.classList.remove('top');a.classList.add('top','on');
      front=vids.indexOf(v);
      if(a.animate)a.animate([{opacity:0},{opacity:1}],{duration:FADE*1000,easing:'cubic-bezier(.37,0,.63,1)'});
      setTimeout(function(){
        b.classList.remove('on');old.pause();switching=false;
        var n=nextIdx(+v.dataset.k);
        if(n>=0)load(old,n);
      },FADE*1000+80);
    });
  }
  function advance(){
    if(switching||waiting)return;
    var cur=vids[front],other=vids[1-front];
    var k=+other.dataset.k;
    if(!ok[k]||k===+cur.dataset.k)return;   // only one clip available: it simply loops
    if(ready(other)){bringIn(other);return}
    waiting=true;
    other.addEventListener('canplay',function once(){other.removeEventListener('canplay',once);waiting=false;if(vids[1-front]===other)bringIn(other)});
  }
  vids.forEach(function(v){
    v.addEventListener('error',function(){
      var k=+v.dataset.k,level=+v.dataset.level;
      if(level+1<sizes.length){load(v,k,level+1);return}
      ok[k]=false;
      var n=nextIdx(k);if(n<0)return;
      var otherK=+vids[1-vids.indexOf(v)].dataset.k;
      if(!started||n!==otherK)load(v,n);
    });
    v.addEventListener('canplay',function(){if(!started&&v===vids[0])first(v)});
    v.addEventListener('timeupdate',function(){
      if(v===vids[front]&&!paused&&v.duration&&v.duration-v.currentTime<=FADE+0.45)advance();
    });
    v.addEventListener('ended',function(){
      if(v!==vids[front]||switching)return;
      var other=vids[1-front];
      if(!ok[+other.dataset.k]||+other.dataset.k===+v.dataset.k){v.currentTime=0;play(v);return}
      advance();   // the last frame stays on screen until the next clip is ready
    });
  });
  // If the first clip can't load at all, start with whichever loads first.
  vids[1].addEventListener('canplay',function(){if(!started&&!ok[0])first(vids[1])});
  load(vids[0],0);load(vids[1],1);
  function setPaused(p){
    paused=p;
    if(p)vids.forEach(function(v){v.pause()});else play(vids[front]);
    ctrl.setAttribute('aria-pressed',String(p));
    ctrl.querySelector('span').textContent=p?'Play video':'Pause video';
    ctrl.querySelector('svg').innerHTML=p?'<path d="M3 1.5l9 5.5-9 5.5z" fill="currentColor"/>':'<rect x="2" y="1" width="3.5" height="12" fill="currentColor"/><rect x="8.5" y="1" width="3.5" height="12" fill="currentColor"/>';
  }
  if(reduce)setPaused(true);
  ctrl.addEventListener('click',function(){setPaused(!paused)});

  // Contact: copy the email address
  var copyBtn=document.getElementById('copyEmail');
  if(copyBtn){copyBtn.addEventListener('click',function(){
    var email=copyBtn.getAttribute('data-email');
    function done(ok){copyBtn.textContent=ok?'Copied':'Press Ctrl+C to copy';setTimeout(function(){copyBtn.textContent='Copy address'},2200)}
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(email).then(function(){done(true)},function(){done(false)})}
    else{var r=document.createRange();r.selectNodeContents(document.querySelector('.contact-mail'));var sel=getSelection();sel.removeAllRanges();sel.addRange(r);var ok=false;try{ok=document.execCommand('copy')}catch(e){}done(ok)}
  })}

  // Top bar turns solid after the hero
  var bar=document.getElementById('bar');
  var hero=document.querySelector('.hero');
  function onScroll(){bar.classList.toggle('solid',window.scrollY>hero.offsetHeight-80)}
  window.addEventListener('scroll',onScroll,{passive:true});onScroll();

  // Menu overlay
  var menu=document.getElementById('menu'),toggle=document.getElementById('menuToggle');
  function setMenu(o){
    menu.classList.toggle('open',o);bar.classList.toggle('menu-open',o);
    toggle.setAttribute('aria-expanded',String(o));
    toggle.querySelector('.label').textContent=o?'Close':'Menu';
    toggle.setAttribute('aria-label',o?'Close menu':'Open menu');
    menu.inert=!o;
  }
  menu.inert=true;
  // The page stays still behind the menu, but its scrollbar stays too: hiding it would shift everything sideways
  function hold(e){
    if(!menu.classList.contains('open'))return;
    if(e.type==='keydown'){if(/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End)$/.test(e.key)||(e.key===' '&&!e.target.closest('a,button')))e.preventDefault();return}
    if(!menu.contains(e.target)||menu.scrollHeight<=menu.clientHeight)e.preventDefault();
  }
  document.addEventListener('wheel',hold,{passive:false});
  document.addEventListener('touchmove',hold,{passive:false});
  document.addEventListener('keydown',hold);
  toggle.addEventListener('click',function(){setMenu(!menu.classList.contains('open'))});
  menu.querySelectorAll('[data-close]').forEach(function(a){a.addEventListener('click',function(){setMenu(false)})});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&menu.classList.contains('open')){setMenu(false);toggle.focus()}});
})();
