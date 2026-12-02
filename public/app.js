import {motionFilms,necklaceFilm} from './motion-film-markup.js';
import {mountMotionFilms} from './motion-films.js';
import {mountNecklaceFilm} from './necklace-film.js';
import {mountPageScrollbar} from './page-scrollbar.js';

mountPageScrollbar();

const icons={
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  user:'<circle cx="12" cy="8" r="3.3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/>',
  heart:'<path d="M20.5 8.8c0 4.6-8.5 10-8.5 10s-8.5-5.4-8.5-10a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2Z"/>',
  bag:'<path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  gift:'<rect x="4" y="9" width="16" height="4"/><path d="M6 13v8h12v-8M12 21V9m0 0C2 9 7 0 12 9m0 0c10 0 5-9 0 0"/>',
  truck:'<path d="M2 5h13v12H2zm13 5h4l3 4v3h-7"/><circle cx="7" cy="18" r="2" fill="#fbf9f4"/><circle cx="18" cy="18" r="2" fill="#fbf9f4"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>'
};
const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[name]+'</svg>';
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const fmt=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:value%100?2:0}).format(value/100);
const date=value=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date(value*1000));
const opt=(value,label,selected)=>'<option value="'+esc(value)+'" '+(selected===value?'selected':'')+'>'+esc(label)+'</option>';
const main=document.querySelector('#main');
const dialog=document.querySelector('#search-dialog');
const bagKey='aurelle-bag';
const readBag=()=>{try{return JSON.parse(localStorage.getItem(bagKey)) || {};}catch{return {};}};
let products=[],categories=[],user,customerPayment='demo',addresses=[],wishlist=[],bag=readBag();
let adminTab='Products',editing=null,checkoutId,toastTimer,pageVersion=0;
const collection=id=>categories.find(c=>c.id===id);
const piece=id=>products.find(p=>p.id===id);
const image=(src,alt,attributes='')=>'<img src="'+esc(src)+'" alt="'+esc(alt)+'" '+attributes+'>';
const button=(label,attrs='',variant='')=>'<button class="btn '+variant+'" '+attrs+'>'+label+'</button>';
const link=(label,url,variant='')=>'<a class="btn '+variant+'" href="'+esc(url)+'">'+label+'</a>';
const iconButton=(name,label,attrs='')=>'<button class="icon" aria-label="'+label+'" title="'+label+'" '+attrs+'>'+icon(name)+'</button>';
const iconLink=(name,label,url,extra='')=>'<a class="icon" aria-label="'+label+'" title="'+label+'" href="'+url+'">'+icon(name)+extra+'</a>';
function toast(message) {
  clearTimeout(toastTimer);
  document.querySelector('#toast').textContent=message;
  toastTimer=setTimeout(()=>document.querySelector('#toast').textContent='',3400);
}
async function api(path,method='GET',data) {
  const headers={};
  if(data instanceof File) headers['Content-Type']=data.type;
  else if(data!==undefined) headers['Content-Type']='application/json';
  let res;
  try {res=await fetch('/api'+path,{method,headers,body:data instanceof File?data:data===undefined?undefined:JSON.stringify(data)});}
  catch {throw new Error('Connection lost. Check your network and try again.');}
  const payload=await res.json().catch(()=>({}));
  if(!res.ok) throw Object.assign(new Error(payload.error || 'This request could not be completed.'),{status:res.status});
  return payload;
}
async function catalog() {({products,categories}=await api('/catalog'));}
async function profile() {const me=await api('/me');({user,wishlist}=me);customerPayment=me.payment;}
function utilities() {
  const count=Object.values(bag).reduce((sum,n)=>sum+n,0);
  document.querySelector('#utilities').innerHTML=iconButton('search','Search jewellery','data-act="search"')+
    iconLink('user','My account','/account')+iconLink('heart','Wishlist','/wishlist')+
    iconLink('bag','Shopping bag'+(count?' ('+count+' items)':''),'/bag',count?'<span class="badge">'+count+'</span>':'');
}
function navigate(url) { history.pushState({},'',url);render(); }
function setBag(id,qty) {
  if(qty>0) bag[id]=Math.min(qty,10);
  else delete bag[id];
  localStorage.setItem(bagKey,JSON.stringify(bag));utilities();checkoutId=undefined;
}
const bagItems=()=>Object.entries(bag).map(([id,qty])=>({id,qty,p:piece(id)}));
const subtotal=()=>bagItems().reduce((sum,{p,qty})=>sum+(p?.price || 0)*qty,0);
function page(title,copy,html) {
  return '<div class="wrap page"><div class="page-head"><h1>'+title+'</h1>'+(copy?'<p>'+copy+'</p>':'')+'</div>'+html+'</div>';
}
function empty(copy,action=link('Explore jewellery','/shop')) {return '<div class="empty"><p>'+copy+'</p>'+action+'</div>';}
function card(p) {
  const saved=wishlist.includes(p.id);
  const url='/product/'+p.id;
  const photos=image(p.images[0],p.name,'loading="lazy"')+(p.images[1]?image(p.images[1],'','class="alternate-photo" loading="lazy"'):'');
  return '<article class="product"><a class="product-photo" href="'+url+'">'+photos+'</a>'+
    '<button type="button" class="card-add" data-act="add" data-id="'+p.id+'" aria-label="Add '+esc(p.name)+' to bag">+ Add</button>'+
    '<button type="button" class="quick-look" data-act="quick" data-id="'+p.id+'">Quick view</button>'+iconButton('heart',saved?'Remove from wishlist':'Save to wishlist','aria-pressed="'+saved+'" data-act="wish" data-id="'+p.id+'"')+
    '<small class="material">'+esc(p.material)+'</small><h3><a href="'+url+'">'+esc(p.name)+'</a></h3><span class="price">'+fmt(p.price)+'</span></article>';
}
const revealObserver = window.IntersectionObserver ? new IntersectionObserver(entries=>{
  for(const entry of entries) {
    if(!entry.isIntersecting) continue;
    entry.target.classList.add('revealed');
    revealObserver.unobserve(entry.target);
  }
},{threshold:.15}) : null;
function observeReveals() {
  revealObserver?.disconnect();
  main.querySelectorAll('[data-reveal]').forEach(element=>revealObserver?.observe(element));
}
const materialNames={gold:'Gold',silver:'Silver',diamond:'Diamonds'};
const studioDetails={
  gold:{heading:'Gold, in warm light',caption:'Polished curves and fine chains catch warm light. Pair a sculptural shape with a finer piece.',ids:['aria-hoops','amara-pendant']},
  silver:{heading:'Silver, in soft light',caption:'Cool highlights bring out the flowing edges of cuffs and the movement of drop earrings.',ids:['luna-cuff','aurora-drops']},
  diamond:{heading:'Diamonds, in focus',caption:'Look closely at the setting and silhouette. Product galleries show a closer view of each piece.',ids:['celeste-ring','estelle-bracelet']}
};
const giftBands=[['under','Under ₹10,000','Considered gifts for everyday wear.'],['mid','₹10,000–₹40,000','Pieces for birthdays and milestones.'],['over','Above ₹40,000','Statement pieces for special occasions.']];
const pieceTypes=[
  ['earrings','Earrings',/\b(?:earrings?|hoops?|drops?)\b/i],
  ['necklaces','Necklaces & pendants',/\b(?:necklaces?|pendants?)\b/i],
  ['rings','Rings',/\brings?\b/i],
  ['bracelets','Bracelets & cuffs',/\b(?:bracelets?|cuffs?|bangles?)\b/i],
  ['nose-rings','Nose rings & studs']
];
function jewelleryType(name) {
  if(/\bnose\s*(?:rings?|hoops?|studs?)\b/i.test(name)) return 'nose-rings';
  return pieceTypes.find(([, , pattern])=>pattern?.test(name))?.[0]
    ?? (/\bchains?\b/i.test(name) ? 'necklaces' : undefined);
}
function pairingPieces() {
  return ['aria-hoops','amara-pendant'].map(piece).filter(Boolean);
}
function materialStory(id) {
  const details=studioDetails[id];
  const cat=collection(id);
  if(!details || !cat) return '';
  const pieces=details.ids.map(piece).filter(Boolean);
  return '<div class="study-scene" data-material="'+id+'">'+
    '<a class="study-image" href="/shop?category='+id+'">'+image(cat.image,cat.name,'loading="lazy"')+'</a>'+
    '<div class="study-copy"><h3>'+details.heading+'</h3><p>'+details.caption+'</p>'+
    '<div class="study-pieces">'+pieces.map(p=>'<button type="button" data-act="quick" data-id="'+p.id+'">'+image(p.images[0],'','loading="lazy"')+'<span>'+esc(p.name)+'<small>'+fmt(p.price)+'</small></span></button>').join('')+'</div>'+
    link('Shop '+materialNames[id],'/shop?category='+id,'outline')+'</div></div>';
}
function materialStudio() {
  const materials=categories.filter(c=>studioDetails[c.id]);
  if(!materials.length) return '';
  return '<section class="wrap section material-studio"><div class="section-head left-head"><h2>See each material in detail</h2></div>'+
    '<div class="studio-switch" role="group" aria-label="Choose a material">'+materials.map((c,i)=>'<button type="button" aria-pressed="'+(i===0)+'" aria-controls="material-story" data-act="material" data-id="'+c.id+'">'+materialNames[c.id]+'</button>').join('')+'</div>'+
    '<div id="material-story" aria-live="polite">'+materialStory(materials[0].id)+'</div></section>';
}
function silverEdit() {
  if(!collection('silver')) return '';
  return '<section class="wrap silver-edit" aria-labelledby="silver-edit-title"><div class="silver-portrait">'+
    image('/images/silver-campaign-portrait.webp','Silver drop earring styled with an ink-blue outfit','loading="lazy"')+
    '</div><div class="silver-copy"><h2 id="silver-edit-title">The silver edit</h2>'+
    '<p>Fluid shapes, cool reflections and easy pieces for every day.</p>'+
    link('Explore silver','/shop?category=silver')+
    '<div class="actions" aria-label="Shop silver by jewellery type" role="group">'+
    pieceTypes.map(([key,label])=>link(label,'/shop?category=silver&type='+key,'outline')).join('')+'</div></div></section>';
}
const cameraStops=[
  {id:'aria-hoops',label:'Earrings',jump:.198},
  {id:'amara-pendant',label:'Necklaces',jump:.392},
  {id:'celeste-ring',label:'Rings',jump:.49}
];
// Each camera move ends before its product card enters.
const campaignFrames=[
  {at:0,x:.65,y:.50,zoom:1},
  {at:.065,x:.65,y:.50,zoom:1},
  {at:.17,x:.82,y:.435,zoom:2.6},
  {at:.27,x:.82,y:.435,zoom:2.6},
  {at:.36,x:.745,y:.635,zoom:2.75},
  {at:.50,x:.745,y:.635,zoom:2.75},
  {at:.89,x:.745,y:.635,zoom:2.75},
  {at:.933,x:.82,y:.435,zoom:2.28},
  {at:.978,x:.65,y:.50,zoom:1},
  {at:1,x:.65,y:.50,zoom:1}
];
const cameraClamp=value=>Math.max(0,Math.min(1,value));
const cameraProgress=(value,from,to)=>cameraClamp((value-from)/(to-from));
const cameraEase=value=>value*value*(3-2*value);
function campaignFrame(progress) {
  const next=campaignFrames.findIndex(frame=>frame.at>=progress && frame.at>0);
  const a=campaignFrames[next-1],b=campaignFrames[next];
  const blend=cameraEase(cameraProgress(progress,a.at,b.at));
  return {
    x:a.x+(b.x-a.x)*blend,
    y:a.y+(b.y-a.y)*blend,
    zoom:a.zoom+(b.zoom-a.zoom)*blend
  };
}

let disposeCamera=()=>{};
function cameraCampaign() {
  return '<section class="camera-campaign" aria-label="Aurelle jewellery campaign">'+
    '<div class="camera-stage"><div class="camera-portrait"><img src="/images/atelier-finished.webp" alt="Aurelle campaign portrait in a plum dress" fetchpriority="high"></div>'+
    '<div class="camera-ring" aria-hidden="true"><img src="/images/5.webp" alt=""></div>'+
    '<p class="camera-reveal-tip">Scroll to explore Celeste</p>'+
    '<div class="camera-heading"><h1>Jewellery, <em>in focus.</em></h1>'+link('Shop the collection','#collections','light')+'<p>Scroll to explore</p></div>'+
    '<nav class="camera-chapters" aria-label="Campaign chapters">'+cameraStops.map(({label},i)=>'<button type="button" data-camera-stop="'+i+'">'+label+'</button>').join('')+'</nav>'+
    '<div class="camera-cards">'+cameraStops.map(({id},i)=>{
      const p=piece(id);
      if(!p) return '';
      const ring=id==='celeste-ring';
      return '<article class="camera-card'+(ring?' camera-card-ring':'')+'" data-camera-card="'+i+'">'+
        (ring?image(p.images[0],'Celeste solitaire','loading="lazy" class="camera-worn"'):image(p.images[0],''))+
        '<div><h2>'+esc(p.name)+'</h2><p>'+esc(p.material)+' · '+fmt(p.price)+'</p>'+
        '<div class="camera-actions">'+link('View piece','/product/'+p.id,'outline')+button('Add to bag','data-act="add" data-id="'+p.id+'"')+'</div></div></article>';
    }).join('')+'</div></div></section>';
}
function mountCamera() {
  disposeCamera();
  const section=main.querySelector('.camera-campaign');
  if(!section) return;
  const stage=section.querySelector('.camera-stage');
  const portrait=section.querySelector('.camera-portrait img');
  const ringVisual=section.querySelector('.camera-ring');
  const cards=[...section.querySelectorAll('[data-camera-card]')];
  const tabs=[...section.querySelectorAll('[data-camera-stop]')];
  let raf=0,active=-2;
  let geometry;
  const measure=()=>{
    const width=stage.clientWidth,height=stage.clientHeight;
    const position=window.innerWidth<=660?.72:.65;
    const scale=Math.max(width/1536,height/1024);
    const imageWidth=1536*scale,imageHeight=1024*scale;
    geometry={
      width,height,imageWidth,imageHeight,
      cropX:(imageWidth-width)*position,cropY:(imageHeight-height)/2,
      aimX:width*(window.innerWidth<=660?.58:.71),aimY:height*.44,
      travel:Math.max(1,section.offsetHeight-height),
      inset:Number.parseFloat(getComputedStyle(stage).top)||0
    };
  };
  const draw=()=>{
    raf=0;
    if(motionPreference.matches) {
      stage.removeAttribute('data-scene');
      portrait.style.transform='';
      ringVisual.style.opacity='0';
      cards.forEach(card=>card.inert=false);
      return;
    }
    const {width,height,imageWidth,imageHeight,cropX,cropY,aimX,aimY,travel,inset}=geometry;
    const progress=cameraClamp((inset-section.getBoundingClientRect().top)/travel);
    const {x,y,zoom}=campaignFrame(progress);
    const left=Math.max(width*(1-zoom),Math.min(0,aimX-(x*imageWidth-cropX)*zoom));
    const top=Math.max(height*(1-zoom),Math.min(0,aimY-(y*imageHeight-cropY)*zoom));
    portrait.style.transform='translate3d('+left+'px,'+top+'px,0) scale('+zoom+')';

    const ringOpacity=cameraEase(cameraProgress(progress,.455,.49))*(1-cameraEase(cameraProgress(progress,.89,.925)));
    ringVisual.style.opacity=ringOpacity;
    const chapter=progress>=.175 && progress<.278?0:
      progress>=.365 && progress<.452?1:
      progress>=.797 && progress<.89?2:-1;
    const scene=progress>=.455 && progress<.93?'ring':
      progress>=.125 && progress<.967?'detail':'wide';
    if(stage.dataset.scene!==scene) stage.dataset.scene=scene;
    const showTip=progress>=.49 && progress<.69;
    stage.toggleAttribute('data-reveal-tip',showTip);
    const currentStop=scene==='ring'?2:chapter;
    tabs.forEach((tab,i)=>{
      const current=String(i===currentStop);
      if(tab.getAttribute('aria-current')!==current) tab.setAttribute('aria-current',current);
    });
    if(chapter===active) return;
    active=chapter;
    cards.forEach(card=>{
      const on=Number(card.dataset.cameraCard)===chapter;
      card.classList.toggle('is-current',on);
      card.inert=!on;
    });
  };
  const refresh=()=>{if(!raf) raf=requestAnimationFrame(draw);};
  const resize=()=>{measure();refresh();};
  const jump=event=>{
    const tab=event.target.closest('[data-camera-stop]');
    if(!tab) return;
    const stop=cameraStops[Number(tab.dataset.cameraStop)];
    const start=window.scrollY+section.getBoundingClientRect().top-geometry.inset;
    window.scrollTo({top:start+geometry.travel*stop.jump,behavior:'smooth'});
  };
  section.addEventListener('click',jump);
  const onPreference=()=>{active=-2;resize();};
  window.addEventListener('scroll',refresh,{passive:true});
  window.addEventListener('resize',resize);
  motionPreference.addEventListener('change',onPreference);
  resize();
  disposeCamera=()=>{
    section.removeEventListener('click',jump);
    window.removeEventListener('scroll',refresh);
    window.removeEventListener('resize',resize);
    motionPreference.removeEventListener('change',onPreference);
    cancelAnimationFrame(raf);
  };
}
function campaignPage() {
  const pieces=cameraStops.map(({id})=>piece(id)).filter(Boolean);
  return cameraCampaign()+
    '<section class="section wrap campaign-collection" id="collections"><div class="section-head left-head"><h2>Shop the campaign</h2>'+
    link('View the Celeste film','/#amRingTitle','outline')+'</div>'+
    '<div class="product-grid">'+pieces.map(card).join('')+'</div></section>';
}
function home() {
  const tiles=categories.map(c=>'<a class="collection" href="/shop?category='+c.id+'">'+image(c.image,'','loading="lazy"')+
    '<div class="collection-text"><h3>'+esc(materialNames[c.id] || c.name)+'</h3><span>Explore collection</span></div></a>').join('');
  const opening=motionEdit({opening:true});
  return (opening || page('Jewellery with presence.', 'Sculptural gold, luminous silver and diamonds for the way you dress today.', ''))+
    '<section class="section wrap" id="collections"><div class="section-head left-head"><h2>Shop by material</h2>'+link('View all jewellery','/shop','outline')+'</div><div class="collections" data-reveal>'+tiles+'</div></section>'+
    '<section class="section featured"><div class="wrap"><div class="section-head left-head"><h2>The everyday edit</h2>'+link('Shop the edit','/shop','outline')+'</div><div class="product-grid" data-reveal>'+products.slice(0,4).map(card).join('')+'</div></div></section>'+motionFilms+necklaceFilm+silverEdit()+materialStudio()+
    '<section class="section wrap gift-section"><div class="section-head left-head"><h2>Find a gift</h2>'+link('See the gift guide','/gifts','outline')+'</div>'+giftLinks()+'</section>'+
    '<div class="wrap benefits"><div>'+icon('gift')+'<span>Gift-ready packaging</span><small>Presented in an Aurelle jewellery box</small></div><div>'+icon('truck')+'<span>Complimentary shipping</span><small>Delivery across India</small></div><div>'+icon('lock')+'<span>Secure checkout</span><small>Hosted payment when available</small></div></div>';
}
function giftLinks() {
  return '<div class="gift-grid">'+giftBands.map(([key,label,copy])=>'<a href="/shop?price='+key+'"><strong>'+label+'</strong><span>'+copy+'</span></a>').join('')+'</div>';
}
function gifts() {
  return page('The gift guide','Choose a budget or explore jewellery by material.',giftLinks()+'<section class="section gift-collections"><h2>Shop by material</h2><div class="actions">'+categories.map(c=>link(esc(materialNames[c.id] || c.name),'/shop?category='+c.id,'outline')).join('')+'</div></section>');
}
function openShopDialog(title,content) {
  dialog.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+title+'</h2>'+iconButton('close','Close','data-act="dialog-close"')+'</div>'+content;
  if(!dialog.open) dialog.showModal();
}
function openFilm() {
  openShopDialog('Aurelle in Light','<video class="campaign-film" playsinline muted preload="metadata" poster="/images/atelier-gold-edit.webp" src="/films/aurelle-in-light.mp4" aria-label="Aurelle campaign short film"></video>');
  dialog.querySelector('video').play().catch(()=>{});
}
dialog.addEventListener('close',()=>dialog.querySelector('video')?.pause());
function quickView(p) {
  if(!p) return;
  openShopDialog(esc(p.name),'<div class="quick-product">'+image(p.images[0],p.name)+'<div><span class="eyebrow">'+esc(p.material)+'</span><strong>'+fmt(p.price)+'</strong><p>'+esc(p.description)+'</p><div class="actions">'+button('Add to bag','data-act="add" data-id="'+p.id+'"')+link('Full details','/product/'+p.id,'outline')+'</div></div></div>');
}
function openPairings() {
  openShopDialog('Shop the look','<div class="look-drawer"><div class="look-drawer-image">'+
    image('/images/aria-hoops-on-model.webp','Aria Twist Hoops styling illustration')+
    '</div><div class="look-drawer-items"><p class="pairing-intro">The Aria hoops and a pendant to pair them with.</p>'+
    pairingPieces().map(p=>'<article><a href="/product/'+p.id+'">'+image(p.images[0],'')+'<div><h3>'+esc(p.name)+'</h3><p>'+fmt(p.price)+'</p></div></a>'+
    button('Add to bag','data-act="add" data-id="'+p.id+'"','outline')+'</article>').join('')+'</div></div>');
}
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
function motionEdit({opening=false}={}) {
  const hoops=piece('aria-hoops');
  if(hoops?.images[0]!=='/images/4.webp') return '';
  const heading=opening?'':'<div class="wrap motion-edit-head"><h2 id="motion-edit-heading">The twist, in motion</h2><p>See the Aria hoops on the ear, then look closer at their twist and polished finish.</p></div>';
  const lead=opening?'<div class="motion-opening-copy"><span class="eyebrow">The Aurelle campaign</span><h1 id="motion-edit-heading">Jewellery with <br><em>presence.</em></h1>'+
    '<p>Sculptural gold, luminous silver and diamonds for the way you dress today.</p>'+
    '<div class="actions">'+link('Explore the collections','#collections','light')+button('Watch the film','data-act="film"','hero-link')+'</div></div>':'';
  return '<section class="motion-edit'+(opening?' motion-opening':'')+'" aria-labelledby="motion-edit-heading">'+heading+
    '<div class="motion-edit-panels"><div class="motion-look">'+image('/images/aria-hoops-on-model.webp','Styling illustration of the Aria Twist Hoops worn with a plum dress',opening?'fetchpriority="high"':'loading="lazy"')+lead+
    (opening?'':button('Shop the look','data-act="pairings"','light motion-shop'))+'</div>'+
    '<div class="motion-video"><video data-inline-motion loop muted playsinline preload="none" poster="/images/aria-in-detail-poster.webp" aria-label="Studio film with slowly moving close-ups of the gold Aria Twist Hoops">'+
    '<source src="/films/aria-in-detail.mp4" type="video/mp4"></video>'+
    '</div></div></section>';
}
const inlineMotionObserver=window.IntersectionObserver?new IntersectionObserver(entries=>{
  for(const {target,isIntersecting,intersectionRatio} of entries) {
    target.dataset.inView=String(isIntersecting && intersectionRatio>=.4);
    syncInlineMotion(target);
  }
},{threshold:[0,.4]}):null;
function syncInlineMotion(video) {
  const allowed=!video.ended && video.dataset.inView==='true' && !document.hidden && !motionPreference.matches;
  if(allowed) video.play().catch(()=>{});
  else video.pause();
}
function observeInlineMotion() {
  inlineMotionObserver?.disconnect();
  main.querySelectorAll('[data-inline-motion]').forEach(video=>inlineMotionObserver?.observe(video));
}
function syncVisibleMotion() {
  main.querySelectorAll('[data-inline-motion]').forEach(syncInlineMotion);
}
document.addEventListener('visibilitychange',syncVisibleMotion);
motionPreference.addEventListener('change',syncVisibleMotion);
const designChapters=[
  {title:'The silhouette',image:'/images/4.webp',copy:'An open curve gives the Aria hoop its sculptural profile.'},
  {title:'The twist',image:'/images/4-detail.webp',copy:'The raised twist catches light along the edge of the polished gold.'},
  {title:'Worn close',image:'/images/aria-hoops-on-model.webp',copy:'An on-model styling illustration shows the curve beside the face.'},
  {title:'The pairing',image:'/images/atelier-gold-edit.webp',copy:'A fine pendant balances a sculptural earring in the same look.'}
];
function designStories() {
  return '<section class="wrap section design-stories" aria-labelledby="design-heading"><div class="section-head left-head"><h2 id="design-heading">The design story</h2></div>'+
    '<div class="story-tiles">'+designChapters.map((chapter,index)=>'<button type="button" data-act="story" data-index="'+index+'">'+image(chapter.image,'','loading="lazy"')+'<span>'+chapter.title+'</span></button>').join('')+'</div></section>';
}
let storyState=null;
let storyAnimation=null;
function renderStory() {
  storyAnimation?.cancel();
  const {index,playing}=storyState;
  const chapter=designChapters[index];
  const body=dialog.querySelector('.story-viewer');
  body.querySelector('.story-slide').innerHTML=image(chapter.image,'')+'<div class="story-caption"><h3>'+chapter.title+'</h3><p>'+chapter.copy+'</p></div>';
  body.querySelector('.story-meter').innerHTML=designChapters.map((_,i)=>'<span><i style="transform:scaleX('+(i<index?1:0)+')"></i></span>').join('');
  body.querySelector('[data-step="-1"]').disabled=index===0;
  body.querySelector('[data-step="1"]').disabled=index===designChapters.length-1;
  const current=body.querySelector('.story-meter').children[index].firstElementChild;
  storyAnimation=current.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:6500,fill:'both'});
  if(!playing) storyAnimation.pause();
  storyAnimation.finished.then(()=>{
    if(!storyState || !dialog.open) return;
    if(storyState.index<designChapters.length-1) stepStory(1);
    else storyState.playing=false;
  }).catch(()=>{});
}
function openStory(index) {
  if(!designChapters[index]) return;
  storyState={index,playing:!motionPreference.matches};
  openShopDialog('The design story','<div class="story-viewer"><div class="story-meter" aria-hidden="true"></div>'+
    '<div class="story-slide" aria-live="polite"></div><div class="story-controls">'+
    button('Previous','data-act="story-step" data-step="-1"','outline')+
    button('Next','data-act="story-step" data-step="1"','outline')+'</div></div>');
  renderStory();
}
function stepStory(amount) {
  const index=storyState.index+amount;
  if(!designChapters[index]) return;
  storyState.index=index;
  renderStory();
}
dialog.addEventListener('close',()=>{
  storyAnimation?.cancel();
  storyAnimation=null;
  storyState=null;
});
dialog.addEventListener('keydown',event=>{
  if(!storyState || !dialog.querySelector('.story-viewer') || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  stepStory(event.key==='ArrowLeft'?-1:1);
});
function railNavigation(id,group,item) {
  return '<div class="rail-navigation" hidden><div class="rail-progress" aria-hidden="true"><span></span></div>'+
    '<div class="rail-arrows" role="group" aria-label="'+group+'">'+
    button('<span aria-hidden="true">&larr;</span>','data-act="rail-step" data-step="-1" aria-controls="'+id+'" aria-label="Previous '+item+'" disabled')+
    button('<span aria-hidden="true">&rarr;</span>','data-act="rail-step" data-step="1" aria-controls="'+id+'" aria-label="Next '+item+'"')+
    '</div></div>';
}
function relatedRail(p) {
  const alternatives=products.filter(item=>item.id!==p.id);
  alternatives.sort((a,b)=>Number(b.category===p.category)-Number(a.category===p.category));
  if(!alternatives.length) return '';
  return '<section class="wrap section related-section" aria-labelledby="related-heading"><div class="section-head left-head"><h2 id="related-heading">You may also like</h2></div>'+
    '<div class="related-track" data-scroll-rail id="related-products" tabindex="0" role="region" aria-label="Recommended jewellery">'+alternatives.slice(0,8).map(card).join('')+'</div>'+
    railNavigation('related-products','Browse recommended jewellery','products')+'</section>';
}
function refreshRail(track) {
  const max=track.scrollWidth-track.clientWidth;
  const position=Math.min(Math.max(track.scrollLeft,0),max);
  const navigation=track.nextElementSibling;
  navigation.hidden=max<=2;
  navigation.querySelector('[data-step="-1"]').disabled=position<=2;
  navigation.querySelector('[data-step="1"]').disabled=position>=max-2;
  const progress=navigation.querySelector('.rail-progress span');
  const width=track.scrollWidth || 1;
  progress.style.width=100*track.clientWidth/width+'%';
  progress.style.left=100*position/width+'%';
}
const railResize=new ResizeObserver(entries=>entries.forEach(({target})=>refreshRail(target)));
async function prepareHero(hero) {
  if(!hero || motionPreference.matches) return;
  try {
    await Promise.all([...hero.querySelectorAll('.hero-layer')].map(img=>img.decode()));
  } catch { hero.classList.add('hero-fallback'); return; }
  if(!hero.isConnected || motionPreference.matches) return;
  hero.classList.add('hero-motion');
  hero.querySelector('.hero-replay').hidden=false;
}
function shop(params) {
  const cat=collection(params.get('category'));
  const selected=cat?.id || '';
  return page(esc(cat?.name || 'Shop all jewellery'),esc(cat?.description || 'Explore our gold, silver and diamond collections.'),'<form class="filters" id="filters" role="search"><label>Search<input name="q" type="search" value="'+esc(params.get('q'))+'" placeholder="Search jewellery"></label>'+
    '<label>Collection<select name="category">'+opt('','All collections',selected)+categories.map(c=>opt(c.id,c.name,selected)).join('')+'</select></label>'+
    '<label>Price<select name="price">'+[['','Any price'],['under','Under ₹10,000'],['mid','₹10,000–₹40,000'],['over','Above ₹40,000']].map(([id,name])=>opt(id,name,params.get('price') || '')).join('')+'</select></label>'+
    '<label>Jewellery type<select name="type">'+opt('','All types',params.get('type') || '')+pieceTypes.map(([key,label])=>opt(key,label,params.get('type'))).join('')+'</select></label>'+
    '<label>Sort by<select name="sort">'+[['','Featured'],['low','Price: low to high'],['high','Price: high to low'],['name','Name A–Z']].map(([id,name])=>opt(id,name,params.get('sort') || '')).join('')+'</select></label></form><div id="results"></div>');
}
function filterShop() {
  const form=document.querySelector('#filters');
  if(!form) return;
  const data=new FormData(form);
  const query=data.get('q').trim().toLowerCase();
  const cat=data.get('category');
  const price=data.get('price');
  let items=products.filter(p=>(!cat || p.category===cat) && (!query || (p.name+' '+p.material+' '+p.description).toLowerCase().includes(query)));
  const type=data.get('type');
  if(pieceTypes.some(([key])=>key===type)) items=items.filter(p=>jewelleryType(p.name)===type);
  if(price) items=items.filter(p=>({under:p.price<1000000,mid:p.price>=1000000&&p.price<=4000000,over:p.price>4000000})[price]);
  const sort=data.get('sort');
  if(sort) items.sort((a,b)=>sort==='low'?a.price-b.price:sort==='high'?b.price-a.price:a.name.localeCompare(b.name));
  const values=new URLSearchParams([...data].filter(([,v])=>v));
  history.replaceState({},'','/shop'+(values.size?'?'+values:''));
  document.querySelector('#results').innerHTML='<p class="count" aria-live="polite">'+items.length+(items.length===1?' piece':' pieces')+'</p>'+ (items.length?'<div class="product-grid">'+items.map(card).join('')+'</div>':empty('No pieces match your filters.',link('Clear filters','/shop','outline')));
}
function productPhotos(product) {
  const photos=product.images.map((src,index)=>({src,label:index===0?'Studio view':'Detail '+index}));
  // The campaign illustration matches the original sample catalogue piece.
  if(product.id==='aria-hoops' && product.images[0]==='/images/4.webp') {
    photos.unshift({src:'/images/aria-hoops-on-model.webp',label:'On-model styling illustration'});
  }
  return photos;
}
function productGallery(product) {
  const photos=productPhotos(product);
  const tile=(photo,index,small=false)=>'<button type="button" class="'+(small?'gallery-extra':'gallery-tile')+'" data-act="zoom" data-id="'+esc(product.id)+'" data-index="'+index+'" aria-label="Enlarge '+esc(photo.label)+'">'+
    image(photo.src,'',index===0?'fetchpriority="high"':'loading="lazy"')+
    '<span class="gallery-caption">'+esc(photo.label)+'</span><span class="gallery-plus" aria-hidden="true">+</span></button>';
  const carousel=photos.length>1;
  return '<section class="product-gallery" aria-label="Product photos"><div class="gallery-grid'+(carousel?'" id="product-photo-rail" data-scroll-rail tabindex="0" role="region" aria-label="Browse product photos"':' single-photo"')+'>'+
    photos.slice(0,2).map((photo,index)=>tile(photo,index)).join('')+'</div>'+
    (carousel?railNavigation('product-photo-rail','Browse product photos','photo'):'')+
    (photos.length>2?'<div class="gallery-extras">'+photos.slice(2).map((photo,index)=>tile(photo,index+2,true)).join('')+'</div>':'')+
    '</section>';
}
let photoViewer=null;
function updatePhotoViewer() {
  const {photos,index,product}=photoViewer;
  const photo=photos[index];
  const viewport=dialog.querySelector('.viewer-stage');
  viewport.classList.remove('magnified');
  viewport.scrollTo(0,0);
  const img=viewport.querySelector('img');
  img.src=photo.src;
  img.alt=product.name+' — '+photo.label;
  if(!motionPreference.matches) {
    img.getAnimations().forEach(animation=>animation.cancel());
    img.animate([{opacity:.65},{opacity:1}],{duration:220,easing:'ease-out'});
  }
  dialog.querySelector('.viewer-count').textContent=photo.label+' · '+(index+1)+' of '+photos.length;
  const zoom=dialog.querySelector('[data-act="viewer-zoom"]');
  zoom.textContent='Zoom in';
  zoom.setAttribute('aria-pressed','false');
}
function openPhotoViewer(product,index) {
  const photos=productPhotos(product);
  if(!photos[index]) return;
  photoViewer={product,photos,index};
  const controls=photos.length>1?button('Previous','data-act="viewer-step" data-step="-1"','outline')+button('Next','data-act="viewer-step" data-step="1"','outline'):'';
  openShopDialog(esc(product.name),'<div class="photo-viewer"><div class="viewer-stage" tabindex="0" aria-label="Product photo">'+image(photos[index].src,product.name)+'</div>'+
    '<div class="viewer-bar"><span class="viewer-count" aria-live="polite"></span><div class="actions">'+controls+
    button('Zoom in','data-act="viewer-zoom" aria-pressed="false"','outline')+'</div></div></div>');
  updatePhotoViewer();
}
function stepPhoto(amount) {
  if(!photoViewer || !dialog.querySelector('.photo-viewer')) return;
  const {photos,index}=photoViewer;
  photoViewer.index=(index+amount+photos.length)%photos.length;
  updatePhotoViewer();
}
dialog.addEventListener('keydown',event=>{
  if(!photoViewer || photoViewer.photos.length<2 || !dialog.querySelector('.photo-viewer') ||
     (event.target.closest('.viewer-stage') && event.target.closest('.magnified'))) return;
  if(event.key!=='ArrowLeft' && event.key!=='ArrowRight') return;
  event.preventDefault();
  stepPhoto(event.key==='ArrowLeft'?-1:1);
});
dialog.addEventListener('close',()=>{photoViewer=null;});
function detail(p) {
  if(!p) return page('Piece unavailable','',empty('This piece is no longer in the collection.'));
  const cat=collection(p.category);
  const saved=wishlist.includes(p.id);
  return '<div class="product-page"><div class="wrap breadcrumb"><a href="/">Home</a> / <a href="/shop?category='+p.category+'">'+esc(cat?.name)+'</a> / '+esc(p.name)+'</div>'+
    '<div class="product-layout">'+productGallery(p)+
    '<div class="detail-copy"><span class="eyebrow">'+esc(p.material)+'</span><h1>'+esc(p.name)+'</h1><span class="price">'+fmt(p.price)+'</span><p>'+esc(p.description)+'</p><div class="actions">'+
    button('Add to bag','data-act="add" data-id="'+p.id+'"')+button(icon('heart')+(saved?'Saved to wishlist':'Save to wishlist'),'data-act="wish" data-id="'+p.id+'"','outline')+'</div><div class="detail-info"><details open><summary>Materials &amp; details</summary><p>'+esc(p.material)+' · '+esc(cat?.name)+'</p><p>'+esc(p.description)+'</p></details><details><summary>Delivery &amp; packaging</summary><p>Complimentary delivery across India. Presented in an Aurelle jewellery box.</p></details><details><summary>Jewellery care</summary><p>Store separately in a soft pouch and wipe gently with a clean, dry cloth after wearing.</p></details></div></div></div>'+
    (p.id==='aria-hoops' && p.images[0]==='/images/4.webp'?motionEdit()+designStories():'')+relatedRail(p)+'</div>';
}
function summary(checkout=false) {
  return '<aside class="panel summary"><h2>Order summary</h2>'+ (checkout?bagItems().map(({p,qty})=>'<div class="total-line"><span>'+esc(p.name)+' × '+qty+'</span><span>'+fmt(p.price*qty)+'</span></div>').join(''):'<div class="total-line"><span>Subtotal</span><span>'+fmt(subtotal())+'</span></div>')+
    '<div class="total-line"><span>Shipping</span><span>Complimentary</span></div><div class="total-line final"><span>Total</span><span>'+fmt(subtotal())+'</span></div>'+
    (checkout?'':(bagItems().some(({p})=>!p)?'<p class="form-error">Remove unavailable items to continue.</p>':link('Continue to checkout','/checkout')))+'</aside>';
}
function bagPage() {
  const lines=bagItems().map(({id,p,qty})=>'<div class="line-item">'+(p?image(p.images[0],p.name):'<span></span>')+'<div><strong>'+(p?'<a href="/product/'+id+'">'+esc(p.name)+'</a>':'Unavailable piece')+'</strong><br><small>'+(p?fmt(p.price):'Remove from bag')+'</small><br><button class="plain" data-act="qty" data-id="'+id+'" data-qty="0">Remove</button></div>'+
    '<div class="quantity"><button aria-label="Decrease quantity" data-act="qty" data-id="'+id+'" data-qty="'+(qty-1)+'">−</button><span>'+qty+'</span><button aria-label="Increase quantity" data-act="qty" data-id="'+id+'" data-qty="'+(qty+1)+'" '+(qty>=10 || !p?'disabled':'')+'>+</button></div></div>').join('');
  return page('Shopping bag','',lines?'<div class="split"><div class="panel">'+lines+'</div>'+summary()+'</div>':empty('Your shopping bag is empty.'));
}
function field(label,name,attrs='',value='') {return '<label>'+label+'<input name="'+name+'" value="'+esc(value)+'" '+attrs+'></label>';}
function auth(admin=false,register=false) {
  return page(admin?'Admin sign in':register?'Create an account':'Welcome back',admin?'':'', '<div class="panel narrow"><form class="form" id="auth" data-admin="'+admin+'" data-register="'+register+'">'+
    (register?field('Full name','name','autocomplete="name" required minlength="2" maxlength="80"'):'')+
    field('Email','email','type="email" required autocomplete="username" maxlength="254"')+
    field('Password','password','type="password" required maxlength="128" autocomplete="'+(register?'new-password" minlength="10"':'current-password"'))+
    '<div class="form-error" role="alert"></div>'+button(register?'Create account':'Sign in')+'</form>'+
    (admin?'':'<p class="inline-note">'+(register?'Already registered? <a class="plain" href="/account">Sign in</a>':'New to Aurelle? <a class="plain" href="/register">Create an account</a>')+'</p>')+'</div>');
}
function addressFields(data={}) {
  return '<div class="form-grid">'+
    field('Recipient name','name','autocomplete="shipping name" required minlength="2" maxlength="80"',data.name??user.name)+
    field('Phone number','phone','type="tel" autocomplete="shipping tel" required maxlength="15" pattern="[+]?[0-9]{10,14}"',data.phone)+
    '<label class="full">Street address<textarea name="address" autocomplete="shipping street-address" required minlength="8" maxlength="240">'+esc(data.address)+'</textarea></label>'+
    field('City','city','autocomplete="shipping address-level2" required minlength="2" maxlength="80"',data.city)+
    field('State','state','autocomplete="shipping address-level1" required minlength="2" maxlength="80"',data.state)+
    field('PIN code','pin','inputmode="numeric" autocomplete="shipping postal-code" required maxlength="6" pattern="[1-9][0-9]{5}"',data.pin)+'</div>';
}
function addressBook() {
  return '<section class="panel address-book"><div class="section-head"><h2>Saved addresses</h2>'+
    button('Add address','type="button" data-act="address-edit"','outline')+'</div>'+
    (addresses.length?'<div class="address-list">'+addresses.map(a=>'<article><h3>'+esc(a.name)+'</h3><p>'+[a.address,a.city,a.state,a.pin].map(esc).join(', ')+'</p><p>'+esc(a.phone)+'</p><div class="actions">'+
    button('Edit','type="button" data-act="address-edit" data-id="'+esc(a.id)+'"','outline')+
    button('Remove','type="button" data-act="address-remove" data-id="'+esc(a.id)+'"','outline')+'</div></article>').join('')+'</div>':'<p>Save a delivery address to use at checkout.</p>')+'</section>';
}
function showAddressEditor(id) {
  const address=addresses.find(item=>item.id===id);
  openShopDialog(address?'Edit address':'Add address','<form id="address-editor" class="form" data-id="'+esc(address?.id)+'">'+
    addressFields(address)+'<div class="form-error" role="alert"></div>'+button('Save address')+'</form>');
}
function fillDelivery(form,address) {
  for(const name of ['name','phone','address','city','state','pin']) {
    form.elements[name].value=address?.[name]??(name==='name'?user.name:'');
  }
  checkoutId=undefined;
}
function account() {
  return user?page('My account','Signed in as '+esc(user.email),'<div class="panel"><h2>Hello, '+esc(user.name)+'.</h2><div class="actions center">'+link('Order history','/orders','outline')+link('Wishlist','/wishlist','outline')+(user.role==='admin'?link('Admin dashboard','/admin','outline'):'')+button('Sign out','data-act="logout"')+'</div></div>'+addressBook()):auth();
}
function checkout() {
  if(!user) return page('Checkout','',empty('Sign in to enter delivery details and place your order.',link('Sign in','/account?next=checkout')));
  if(!bagItems().length || bagItems().some(({p})=>!p)) return page('Checkout','',empty('Add available pieces to your bag first.',link('View bag','/bag')));
  const live=customerPayment==='razorpay-live';
  const unavailable=customerPayment==='unavailable';
  const saved=addresses.length?'<label>Use a saved address<select name="saved-address"><option value="">Enter a different address</option>'+
    addresses.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name+' · '+a.address+' · '+a.pin)+'</option>').join('')+'</select></label>':'';
  const method=live?'Secure Razorpay checkout. Cards, UPI, netbanking, wallets and EMI are shown when enabled for your merchant account.':
    unavailable?'Online payments are temporarily unavailable.':
    customerPayment==='razorpay'?'Razorpay test mode. No real money is charged.':'Demo payment. No real money is charged.';
  return page('Checkout','Delivery within India.','<div class="split"><div class="panel"><div class="section-head"><h3>Delivery details</h3>'+
    button('Add saved address','type="button" data-act="address-edit"','outline')+'</div><form id="checkout" class="form">'+saved+
    addressFields()+'<div class="checkout-payment"><h3>Payment</h3><p>'+method+'</p></div><div class="form-error" role="alert"></div>'+
    button(live?'Pay '+fmt(subtotal()):customerPayment==='razorpay'?'Continue to test checkout':'Continue to demo payment',unavailable?'disabled':'')+
    '</form></div>'+summary(true)+'</div>');
}
const shortId=id=>'AU-'+id.slice(0,8).toUpperCase();
const pending=o=>['Awaiting payment','Payment failed'].includes(o.status);
function orderCard(o) {
  const controls=pending(o)?'<div class="actions">'+button('Continue payment','data-act="resume" data-id="'+o.id+'"','outline')+(o.provider!=='demo'?button('Check payment','data-act="reconcile" data-id="'+o.id+'"','outline'):'')+'</div>':'';
  const delivery='<details class="order-delivery"><summary>Delivery address</summary><p>'+
    [o.shipping.name,o.shipping.address,o.shipping.city,o.shipping.state,o.shipping.pin,o.shipping.phone].map(esc).join(' · ')+'</p></details>';
  return '<article class="panel"><div class="order-top"><div><h3>'+shortId(o.id)+'</h3><small>'+date(o.created)+'</small></div><span class="status">'+esc(o.status)+'</span></div><p class="order-items">'+o.cart.map(p=>esc(p.name)+' × '+p.qty).join(' · ')+'</p><p><strong>'+fmt(o.total)+'</strong></p>'+delivery+controls+'</article>';
}
let orderCache=[];
async function orders(confirmed) {
  if(!user) return page('Order history','',empty('Sign in to see your orders.',link('Sign in','/account?next=orders')));
  ({orders:orderCache}=await api('/orders'));
  const order=orderCache.find(o=>o.id===confirmed);
  if(order?.payment_id) return page('Order confirmed',order.provider==='razorpay-live'?'Thank you. Your payment was confirmed.':'Thank you. Your test payment was confirmed.','<div class="order-list">'+orderCard(order)+'<div class="actions">'+link('View order history','/orders','outline')+link('Continue shopping','/shop')+'</div></div>');
  return page('Order history','See purchases and track their progress.',orderCache.length?'<div class="order-list">'+orderCache.map(orderCard).join('')+'</div>':empty('You haven’t placed an order yet.'));
}
let adminData;
const nextStatus={'Awaiting payment':'Cancelled','Payment failed':'Cancelled',Paid:'Processing',Processing:'Shipped',Shipped:'Delivered'};
const table=(headers,rows)=>'<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(cells=>'<tr>'+cells.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function editor(item,category=false) {
  const images=category?[item.image]:(item?.images || []);
  const categorySelect='<label>Category<select name="category">'+adminData.categories.map(c=>opt(c.id,c.name,item?.category)).join('')+'</select></label>';
  return '<div class="panel admin-editor"><h2>'+(category?'Edit category':item?'Edit product':'Add product')+'</h2><form class="form" id="editor" data-category="'+category+'" data-id="'+(item?.id || '')+'"><div class="form-grid">'+
    field(category?'Collection name':'Product name','name','required minlength="2" maxlength="80"',item?.name)+
    (category?'':categorySelect+field('Material','material','required minlength="2" maxlength="70"',item?.material)+field('Price (₹)','price','type="number" required step="0.01" min="0.01" max="1000000"',item?item.price/100:'')+
    '<label>Availability<select name="active">'+opt('1','Visible',item?.active===0?'0':'1')+opt('0','Hidden',item?.active===0?'0':'1')+'</select></label>')+
    '<label class="full">Description<textarea name="description" required maxlength="'+(category?240:2000)+'">'+esc(item?.description)+'</textarea></label>'+
    '<label class="full">Upload '+(category?'collection image':'product images')+'<input type="file" name="files" accept="image/jpeg,image/png,image/webp" '+(category?'':'multiple')+'></label>'+
    '<label class="full">Existing image paths <small>Keep the existing paths or upload replacement images. Use one path per line.</small><textarea name="images">'+images.map(esc).join('\n')+'</textarea></label>'+
    '</div><div class="form-error" role="alert"></div><div class="actions">'+button('Save changes')+button('Cancel','type="button" data-act="cancel-edit"','outline')+'</div></form></div>';
}
function adminView() {
  const d=adminData;
  let content='';
  if(adminTab==='Products') content=button('Add product','data-act="edit-product"')+(editing!==null?editor(d.products.find(p=>p.id===editing)):'')+
    table(['Image','Product','Collection','Price','Visibility','Actions'],d.products.map(p=>[image(p.images[0],''),esc(p.name),esc(d.categories.find(c=>c.id===p.category)?.name),fmt(p.price),p.active?'Visible':'Hidden',
      '<button class="plain" data-act="edit-product" data-id="'+p.id+'">Edit</button>'+(p.active?'<button class="plain" data-act="delete-product" data-id="'+p.id+'">Delete</button>':'')]));
  if(adminTab==='Categories') content=(editing?editor(d.categories.find(c=>c.id===editing),true):'')+
    table(['Image','Collection','Description','Actions'],d.categories.map(c=>[image(c.image,''),esc(c.name),esc(c.description),'<button class="plain" data-act="edit-category" data-id="'+c.id+'">Edit</button>']));
  if(adminTab==='Orders') content=d.orders.length?'<div class="order-list">'+d.orders.map(o=>{
    const next=nextStatus[o.status];
    const canChange=next && !(o.provider!=='demo' && next==='Cancelled');
    return '<article class="panel"><div class="order-top"><div><h3>'+shortId(o.id)+'</h3><small>'+date(o.created)+' · '+esc(o.email)+'</small></div><span class="status">'+esc(o.status)+'</span></div>'+
      '<p class="order-items">'+o.cart.map(p=>esc(p.name)+' × '+p.qty).join(' · ')+'</p><details><summary>Delivery details</summary><p>'+[o.shipping.name,o.shipping.address,o.shipping.city,o.shipping.state,o.shipping.pin,o.shipping.phone].map(esc).join(' · ')+'</p></details>'+
      '<div class="order-top"><strong>'+fmt(o.total)+'</strong>'+(canChange?button(next==='Cancelled'?'Cancel order':'Mark '+next.toLowerCase(),'data-act="order-status" data-id="'+o.id+'" data-status="'+next+'"','outline'):'')+'</div></article>';
  }).join('')+'</div>':empty('No orders have been placed.','');
  if(adminTab==='Customers') content=table(['Name','Email','Joined','Orders','Sales'],d.customers.map(c=>[esc(c.name),esc(c.email),date(c.created),c.order_count,fmt(c.sales)]));
  if(adminTab==='Sales') {
    const paid=d.orders.filter(o=>o.payment_id);
    const sales=paid.reduce((acc,o)=>acc+o.total,0);
    const periods=new Map();
    const month=new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'Asia/Kolkata'});
    for(const o of paid) {
      const key=month.format(new Date(o.created*1000));
      const value=periods.get(key) || [0,0];
      value[0]++;value[1]+=o.total;periods.set(key,value);
    }
    content='<div class="metrics"><div class="panel">Test sales<strong>'+fmt(sales)+'</strong></div><div class="panel">Paid orders<strong>'+paid.length+'</strong></div><div class="panel">Average order<strong>'+fmt(Math.round(sales/(paid.length || 1)))+'</strong></div></div>'+
      (periods.size?table(['Month','Paid orders','Sales'],Array.from(periods,([name,[count,total]])=>[name,count,fmt(total)])):empty('Sales will appear after a payment succeeds.',''));
  }
  return page('Store dashboard','Manage your catalogue, customers and orders.','<div class="tabs">'+['Products','Categories','Orders','Customers','Sales'].map(t=>button(t,'data-act="admin-tab" data-tab="'+t+'"',adminTab===t?'':'outline')).join('')+button('Sign out','data-act="logout"','outline')+'</div><div class="panel">'+content+'</div>');
}
async function admin(refresh) {
  if(user?.role!=='admin') return auth(true);
  if(refresh || !adminData) adminData=await api('/admin/overview');
  return adminView();
}
let disposeMotionFilms;
async function render({local=false}={}) {
  const revision=++pageVersion;
  const {pathname,search}=location;
  const params=new URLSearchParams(search);
  let html;
  try {
    if(user && ['/account','/checkout'].includes(pathname)) {
      const {addresses:saved}=await api('/addresses');
      if(revision!==pageVersion) return;
      addresses=saved;
    }
    if(pathname==='/') html=home();
    else if(pathname==='/campaign') html=campaignPage();
    else if(pathname==='/shop') html=shop(params);
    else if(pathname.startsWith('/product/')) html=detail(piece(pathname.slice(9)));
    else if(pathname==='/gifts') html=gifts();
    else if(pathname==='/bag') html=bagPage();
    else if(pathname==='/account') html=account();
    else if(pathname==='/register') html=auth(false,true);
    else if(pathname==='/checkout') html=checkout();
    else if(pathname==='/orders') html=await orders(params.get('confirmed'));
    else if(pathname==='/wishlist') {
      const items=products.filter(p=>wishlist.includes(p.id));
      html=page('Wishlist','Your saved pieces in one place.',!user?empty('Sign in to save pieces to your wishlist.',link('Sign in','/account?next=wishlist')):items.length?'<div class="product-grid">'+items.map(card).join('')+'</div>':empty('Your wishlist is empty.'));
    } else if(pathname==='/admin') html=await admin(!local);
    else html=page('Page unavailable','',empty('Find your next piece in the collection.'));
    if(revision!==pageVersion) return;
    main.querySelectorAll('[data-inline-motion]').forEach(video=>video.pause());
    disposeMotionFilms?.();
    railResize.disconnect();
    main.innerHTML=html;
    const disposeEditorial=mountMotionFilms(main);
    const disposeNecklace=mountNecklaceFilm(main);
    disposeMotionFilms=()=>{disposeEditorial?.();disposeNecklace?.();};
    observeInlineMotion();
    mountCamera();
    main.querySelectorAll('[data-scroll-rail]').forEach(track=>{
      track.addEventListener('scroll',()=>refreshRail(track),{passive:true});
      railResize.observe(track);
      refreshRail(track);
    });
    if(pathname==='/') {
      if(!local) observeReveals();
      prepareHero(main.querySelector('.hero'));
    }
    document.title=(main.querySelector('h1')?.textContent || 'Shop')+' | Aurelle Fine Jewellery';
    utilities();
    if(pathname==='/shop') filterShop();
    if(!local && !location.hash) window.scrollTo(0,0);
    if(['#collections','#amRingTitle','#amNecklaceTitle'].includes(location.hash)) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  } catch(error) {
    if(revision===pageVersion) main.innerHTML=page('Something went wrong',esc(error.message),'<button class="btn" data-act="reload">Try again</button>');
  }
}
function paymentClose() { if(dialog.open) dialog.close(); }
async function settle(order,data) {
  const {order:updated}=await api('/orders/'+order.id+'/payment','POST',data);
  if(checkoutId===order.id) {
    for(const item of order.cart) setBag(item.id,Math.max(0,(bag[item.id] || 0)-item.qty));
  }
  paymentClose();
  navigate('/orders?confirmed='+updated.id);
}
let razorpayScript;
function loadGateway() {
  if(window.Razorpay) return Promise.resolve();
  razorpayScript ??= new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://checkout.razorpay.com/v1/checkout.js';
    script.onload=resolve;
    script.onerror=()=>{razorpayScript=null;script.remove();reject(new Error('Could not load Razorpay checkout. Try again.'));};
    document.head.append(script);
  });
  return razorpayScript;
}
async function pay(order,keyId) {
  if(order.payment_id) return settle(order,{reconcile:true});
  if(order.provider==='demo') {
    dialog.innerHTML='<div class="dialog-head"><h2 id="dialog-title">Demo payment</h2>'+iconButton('close','Close payment','data-act="dialog-close"')+'</div><p>Simulate a payment of <strong>'+fmt(order.total)+'</strong>. No payment details are required.</p><div class="actions center">'+
      button('Approve test payment','data-act="simulate" data-result="approve" data-id="'+order.id+'"')+button('Decline test payment','data-act="simulate" data-result="decline" data-id="'+order.id+'"','outline')+'</div><p class="form-error" role="alert"></p>';
    if(!dialog.open) dialog.showModal();
    orderCache=[order,...orderCache.filter(o=>o.id!==order.id)];
    return;
  }
  if(!keyId) keyId=(await api('/payment/config')).keyId;
  if(!keyId || (order.provider==='razorpay-live')!==keyId.startsWith('rzp_live_')) throw new Error('This order’s payment mode is currently unavailable.');
  await loadGateway();
  const checkout=new window.Razorpay({
    key:keyId,order_id:order.gateway_id,amount:order.total,currency:'INR',name:'Aurelle Fine Jewellery',
    prefill:{name:order.shipping.name,email:user.email,contact:order.shipping.phone},
    theme:{color:'#35251e'},
    handler:async response=>{
      try {await settle(order,{paymentId:response.razorpay_payment_id,signature:response.razorpay_signature});}
      catch(error) {toast(error.message);navigate('/orders');}
    },
    modal:{ondismiss:()=>navigate('/orders')}
  });
  checkout.on('payment.failed',()=>toast('Payment failed. Retry from order history.'));
  checkout.open();
}
function searchDialog() {
  dialog.innerHTML='<div class="dialog-head"><h2 id="dialog-title">Search jewellery</h2>'+iconButton('close','Close search','data-act="dialog-close"')+'</div><form id="search-form" class="form"><label>Search by name or material<input type="search" name="q" placeholder="Try gold hoop earrings" required autofocus></label>'+button('Search')+'</form>';
  if(!dialog.open) dialog.showModal();
}
document.querySelector('#menu').innerHTML=icon('menu');
document.querySelector('#menu').addEventListener('click',event=>{
  const open=document.querySelector('#nav').classList.toggle('open');
  event.currentTarget.setAttribute('aria-expanded',String(open));
});
document.addEventListener('click',async event=>{
  const action=event.target.closest('[data-act]');
  const anchor=event.target.closest('a');
  if(!action && anchor && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button===0 && anchor.origin===location.origin && anchor.getAttribute('href')?.startsWith('/')) {
    event.preventDefault();paymentClose();document.querySelector('#nav').classList.remove('open');document.querySelector('#menu').setAttribute('aria-expanded','false');navigate(anchor.pathname+anchor.search+anchor.hash);return;
  }
  if(!action) return;
  const {act,id,index,qty,result,tab,status}=action.dataset;
  try {
    if(act==='address-edit') showAddressEditor(id);
    else if(act==='address-remove') {
      if(confirm('Remove this saved address?')) {
        await api('/addresses/'+id,'DELETE');
        await render({local:true});
        toast('Address removed.');
      }
    } else if(act==='search') searchDialog();
    else if(act==='dialog-close') paymentClose();
    else if(act==='reload') location.reload();
    else if(act==='hero-replay') {
      const hero=action.closest('.hero');
      hero.classList.remove('hero-motion');
      void hero.offsetWidth;
      hero.classList.add('hero-motion');
    } else if(act==='film') {
      openFilm();
    } else if(act==='material') {
      if(action.getAttribute('aria-pressed')==='true') return;
      const story=materialStory(id);
      if(!story) return;
      action.closest('.studio-switch').querySelectorAll('button').forEach(item=>item.setAttribute('aria-pressed',String(item===action)));
      document.querySelector('#material-story').innerHTML=story;
    } else if(act==='story') {
      openStory(Number(index));
    } else if(act==='story-step') {
      stepStory(Number(action.dataset.step));
    } else if(act==='rail-step') {
      const track=document.getElementById(action.getAttribute('aria-controls'));
      const amount=track.firstElementChild.getBoundingClientRect().width+Number.parseFloat(getComputedStyle(track).columnGap);
      track.scrollBy({left:amount*Number(action.dataset.step),behavior:motionPreference.matches?'instant':'smooth'});
    } else if(act==='pairings') {
      openPairings();
    } else if(act==='quick') {
      quickView(piece(id));
    } else if(act==='zoom') {
      const product=piece(id);
      if(product) openPhotoViewer(product,Number(index));
    } else if(act==='viewer-step') {
      stepPhoto(Number(action.dataset.step));
    } else if(act==='viewer-zoom') {
      const viewport=dialog.querySelector('.viewer-stage');
      const zoomed=viewport.classList.toggle('magnified');
      action.textContent=zoomed?'Zoom out':'Zoom in';
      action.setAttribute('aria-pressed',String(zoomed));
      viewport.scrollTo(zoomed?(viewport.scrollWidth-viewport.clientWidth)/2:0,zoomed?(viewport.scrollHeight-viewport.clientHeight)/2:0);
    } else if(act==='add') {
      if((bag[id] || 0)>=10) return toast('You can add up to 10 of each piece.');
      setBag(id,(bag[id] || 0)+1);toast('Added to your shopping bag.');
    } else if(act==='qty') {setBag(id,Number(qty));render({local:true});}
    else if(act==='wish') {
      if(!user) {sessionStorage.setItem('aurelle-return',location.pathname+location.search);navigate('/account');return;}
      const saved=!wishlist.includes(id);
      await api('/wishlist','POST',{id,saved});
      wishlist=saved?[...wishlist,id]:wishlist.filter(x=>x!==id);
      await render({local:true});toast(saved?'Saved to your wishlist.':'Removed from wishlist.');
    } else if(act==='logout') {await api('/auth/logout','POST');await profile();adminData=null;checkoutId=undefined;render({local:true});}
    else if(act==='simulate') {
      action.disabled=true;
      try {await settle(orderCache.find(o=>o.id===id),{result});}
      catch(error) {
        if(error.status===402) {paymentClose();navigate('/orders');toast(error.message);}
        else dialog.querySelector('.form-error').textContent=error.message;
      } finally {action.disabled=false;}
    } else if(act==='resume') await pay(orderCache.find(o=>o.id===id));
    else if(act==='reconcile') await settle(orderCache.find(o=>o.id===id),{reconcile:true});
    else if(['admin-tab','edit-product','edit-category','cancel-edit'].includes(act)) {
      if(act==='admin-tab') adminTab=tab;
      editing=act.startsWith('edit')?(id || ''):null;
      await render({local:true});
      if(act.startsWith('edit')) document.querySelector('#editor input')?.focus();
    } else if(act==='delete-product') {
      if(confirm('Remove this piece from the storefront? Existing orders will keep its details.')) {await api('/admin/products/'+id,'DELETE');editing=null;await render();toast('Product removed from the storefront.');}
    } else if(act==='order-status') {await api('/admin/orders/'+id,'PUT',{status});await render();toast('Order status updated.');}
  } catch(error) {toast(error.message);}
});
document.addEventListener('input',event=>{if(event.target.name==='q' && event.target.closest('#filters')) filterShop();});
document.addEventListener('change',event=>{
  if(event.target.closest('#filters')) filterShop();
  const form=event.target.closest('#checkout');
  if(!form) return;
  checkoutId=undefined;
  if(event.target.name==='saved-address') fillDelivery(form,addresses.find(a=>a.id===event.target.value));
});
document.addEventListener('submit',async event=>{
  const form=event.target;
  if(!['filters','auth','checkout','editor','address-editor','search-form'].includes(form.id)) return;
  event.preventDefault();
  if(form.id==='filters') return filterShop();
  const formData=new FormData(form);
  const data=Object.fromEntries(formData);
  if(form.id==='search-form') {paymentClose();navigate('/shop?'+new URLSearchParams({q:data.q}));return;}
  const errorBox=form.querySelector('.form-error');
  const submit=form.querySelector('button[type="submit"],button:not([type])');
  if(submit.disabled) return;
  submit.disabled=true;errorBox.textContent='';
  try {
    if(form.id==='auth') {
      const adminMode=form.dataset.admin==='true';
      await api('/auth/'+(form.dataset.register==='true'?'register':'login'),'POST',{...data,admin:adminMode});
      await profile();
      const stored=sessionStorage.getItem('aurelle-return');
      sessionStorage.removeItem('aurelle-return');
      const next=new URLSearchParams(location.search).get('next');
      navigate(adminMode?'/admin':['checkout','orders','wishlist'].includes(next)?'/'+next:stored?.startsWith('/')&&!stored.startsWith('//')?stored:'/account');
    } else if(form.id==='address-editor') {
      const id=form.dataset.id;
      const {address}=await api('/addresses'+(id?'/'+id:''),id?'PUT':'POST',data);
      paymentClose();
      await render({local:true});
      const delivery=main.querySelector('#checkout');
      if(delivery) {
        delivery.elements['saved-address'].value=address.id;
        fillDelivery(delivery,address);
      }
      toast('Address saved.');
    } else if(form.id==='checkout') {
      checkoutId ??= crypto.randomUUID();
      const {order,keyId}=await api('/orders','POST',{...data,requestId:checkoutId,items:bagItems().map(({id,qty})=>({id,qty}))});
      await pay(order,keyId);
    } else {
      const category=form.dataset.category==='true';
      const id=form.dataset.id;
      const files=formData.getAll('files').filter(file=>file.size);
      let images=data.images.split(/\s+/).filter(Boolean);
      if(category && files.length) images=[];
      if(images.length+files.length>6) throw new Error('Keep up to six images.');
      for(const file of files) {
        if(file.size>4_194_304) throw new Error('Images must be up to 4 MB.');
        const {url}=await api('/admin/upload','POST',file);
        images.push(url);
        form.elements.images.value=images.join('\n');
      }
      if(category) await api('/admin/categories/'+id,'PUT',{name:data.name,description:data.description,image:images[0]});
      else await api('/admin/products'+(id?'/'+id:''),id?'PUT':'POST',{name:data.name,description:data.description,category:data.category,material:data.material,price:Math.round(Number(data.price)*100),images,active:data.active==='1'});
      editing=null;await catalog();await render();toast('Changes saved.');
    }
  } catch(error) {errorBox.textContent=error.message;}
  finally {submit.disabled=false;}
});
window.addEventListener('popstate',()=>render());
Promise.all([catalog(),profile()]).then(()=>render()).catch(error=>{
  utilities();
  main.innerHTML=page('Store temporarily unavailable',esc(error.message),button('Try again','data-act="reload"'));
});
