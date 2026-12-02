export function mountPageScrollbar() {
  const rail = document.querySelector('.page-scrollbar');
  const thumb = rail.querySelector('span');
  const page = document.scrollingElement;
  let thumbHeight = 0;
  let travel = 0;
  let limit = 0;
  let grab;
  let frame;

  function update() {
    frame = undefined;
    limit = Math.max(0,page.scrollHeight-page.clientHeight);
    rail.hidden = limit < 1;
    const height = rail.clientHeight;
    if (!height || !limit) return;
    thumbHeight = Math.min(height,Math.max(36,height*page.clientHeight/page.scrollHeight));
    travel = height-thumbHeight;
    const progress = Math.min(1,Math.max(0,page.scrollTop/limit));
    thumb.style.height = thumbHeight+'px';
    thumb.style.transform = 'translateY('+travel*progress+'px)';
    rail.setAttribute('aria-valuenow',String(Math.round(progress*100)));
  }

  function requestUpdate() {
    if (frame === undefined) frame = requestAnimationFrame(update);
  }

  function seek(y) {
    if (!travel) return;
    const position = y-rail.getBoundingClientRect().top-grab;
    page.scrollTo({top:limit*Math.min(1,Math.max(0,position/travel)),behavior:'instant'});
  }

  rail.addEventListener('pointerdown',event=>{
    if (event.button!==0 || !event.isPrimary || !travel) return;
    const offset = event.clientY-thumb.getBoundingClientRect().top;
    grab = offset>=0 && offset<=thumbHeight ? offset : thumbHeight/2;
    rail.setPointerCapture(event.pointerId);
    seek(event.clientY);
  });
  rail.addEventListener('pointermove',event=>{
    if (rail.hasPointerCapture(event.pointerId)) seek(event.clientY);
  });
  rail.addEventListener('keydown',event=>{
    const positions = {
      ArrowUp:page.scrollTop-40, ArrowDown:page.scrollTop+40,
      PageUp:page.scrollTop-page.clientHeight, PageDown:page.scrollTop+page.clientHeight,
      Home:0, End:limit,
    };
    if (!Object.hasOwn(positions,event.key)) return;
    event.preventDefault();
    page.scrollTo({top:positions[event.key],behavior:'instant'});
  });
  window.addEventListener('scroll',requestUpdate,{passive:true});
  window.addEventListener('resize',requestUpdate);
  new ResizeObserver(requestUpdate).observe(document.body);
  document.documentElement.classList.add('has-page-scrollbar');
  update();
}
