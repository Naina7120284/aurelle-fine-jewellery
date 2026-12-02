const width = 1000;
const height = 1250;
const chapter = 6600;
const materials = ['diamond', 'gold', 'silver'];

// The source portraits share the same framing. These bands constrain the fine-chain masks.
const goldChain = [
  [[466,251],[481,245],[495,249],[520,253],[550,273],[600,307],[650,339],[700,377],[750,410],[800,441],[850,478],[870,493]],
  [[503,716],[520,724],[550,713],[600,689],[650,661],[700,629],[750,599],[800,572],[850,541],[870,525]],
];
const silverChain = [
  [[475,246],[495,249],[520,256],[550,270],[600,301],[650,336],[700,372],[750,405],[800,436],[850,474],[875,493]],
  [[505,717],[520,724],[550,714],[600,690],[650,663],[700,634],[750,604],[800,576],[850,539],[875,521]],
];
const collar = 'M 190 510 L 275 435 Q 245 525 310 590 Q 390 657 500 650 Q 660 650 703 500 L 685 435 Q 766 478 781 534 Q 803 606 739 667 L 689 722 L 650 761 L 595 800 L 565 818 L 586 899 L 578 960 L 537 997 L 504 1010 L 458 986 L 412 953 L 403 906 L 430 832 L 408 795 L 360 779 L 321 748 L 281 711 L 234 665 L 196 606 Z';
const clamp = (value, min = 0, max = 1) => Math.min(Math.max(value, min), max);
const smooth = value => { const t = clamp(value); return t*t*(3-2*t); };
const mix = (a,b,t) => a+(b-a)*t;

function chainX(points,y) {
  const end = points.findIndex(([row]) => row >= y);
  if (end < 1) return points[end < 0 ? points.length-1 : 0][1];
  const [top,x] = points[end-1];
  const [bottom,to] = points[end];
  return mix(x,to,(y-top)/(bottom-top));
}

function makeCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function portraitPixels(image) {
  const context = makeCanvas().getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0,0,width,height);
}

function necklaceBands(y, material) {
  const isGold = material === 'gold';
  const chains = isGold ? goldChain : silverChain;
  const bands = [];
  for (const points of chains) {
    const first = points[0][0];
    const last = points.at(-1)[0];
    if (y < first || y > last) continue;
    const x = Math.round(chainX(points,y));
    const radius = 15;
    if (y>=839 && x>=460 && x<=552) continue;
    bands.push([x-radius,x+radius]);
  }
  const bottom = isGold ? 945 : 980;
  if (y>=836 && y<=bottom) {
    const radius = isGold ? 58 : mix(56,32,smooth((y-857)/54));
    bands.push([Math.round(506-radius),Math.round(506+radius)]);
  }
  return bands;
}

function isolateNecklace(source, plate, material) {
  const canvas = makeCanvas();
  const context = canvas.getContext('2d');
  let collarAlpha;
  if (material === 'diamond') {
    const mask = makeCanvas().getContext('2d', {willReadFrequently:true});
    mask.fill(new Path2D(collar));
    collarAlpha = mask.getImageData(0,0,width,height).data;
  }
  const pixels = context.createImageData(width,height);
  for (let y=435; y<1010; y++) {
    const regions = material === 'diamond' ? [[187,802]] : necklaceBands(y,material);
    for (const [left,right] of regions) for (let x=left; x<right; x++) {
      const i = (y*width+x)*4;
      if (collarAlpha && !collarAlpha[i+3]) continue;
      const dr = source.data[i]-plate.data[i];
      const dg = source.data[i+1]-plate.data[i+1];
      const db = source.data[i+2]-plate.data[i+2];
      // Mask cool metal highlights and darker contact shadows while suppressing
      // the small warmth and exposure changes between the source portraits.
      const contrast = Math.max(Math.abs(dr),Math.abs(dg),Math.abs(db));
      const metal = Math.max(db-dr,dg-dr,0);
      const strength = material === 'diamond'
        ? Math.max(contrast*.6,metal) : Math.max(contrast*.84,metal);
      const alpha = smooth((strength-12)/44)*(collarAlpha ? collarAlpha[i+3]/255 : 1);
      if (alpha < .025) continue;
      for (let channel=0; channel<3; channel++) {
        pixels.data[i+channel] = plate.data[i+channel] + (source.data[i+channel]-plate.data[i+channel])/alpha;
      }
      pixels.data[i+3] = alpha*255;
    }
  }
  context.putImageData(pixels,0,0);
  return canvas;
}

export function mountNecklaceFilm(container) {
  const section = container.querySelector('.am-necklace');
  if (!section) return;
  const stage = section.querySelector('.necklace-reel');
  const controls = section.querySelector('.necklace-controls');
  const toggle = controls.querySelector('.necklace-toggle');
  const looks = [...stage.querySelectorAll('.necklace-look')];
  const photos = looks.map(look => look.querySelector('img'));
  const buttons = [...controls.querySelectorAll('[data-necklace-choice]')];
  const label = stage.querySelector('.necklace-look-label');
  const progress = section.querySelector('.reel-progress span');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let alive = true;
  let visible = false;
  let playing = !reduce.matches;
  let ready = false;
  let time = 0;
  let last;
  let frame;
  let selected = -1;
  let plate;
  let jewels;
  const canvas = makeCanvas();
  const context = canvas.getContext('2d');
  canvas.className = 'necklace-motion-layer';
  canvas.setAttribute('aria-hidden','true');

  function select(index) {
    if (selected === index) return;
    selected = index;
    label.textContent = buttons[index].textContent;
    buttons.forEach((button,i) => button.setAttribute('aria-pressed',String(i===index)));
    looks.forEach((look,i) => look.classList.toggle('is-selected',i===index));
  }

  function draw() {
    const index = Math.floor(time/chapter);
    const local = time%chapter;
    select(index);
    progress.style.transform = 'scaleX('+local/chapter+')';
    label.style.opacity = ready && playing && !reduce.matches
      ? smooth((local-210)/360)*smooth((chapter-local)/430) : 1;
    if (!ready) return;
    const arrival = smooth((local-430)/1800);
    const departure = smooth((local-5260)/1070);
    const seated = smooth((local-2320)/470)*(1-smooth((local-4860)/400));
    context.globalAlpha = 1;
    context.drawImage(plate,0,0,width,height);
    if (local>430 && local<6330 && seated<1) {
      const settleTime = Math.max(0,(local-1900)/1000);
      const swing = local>1900 ? Math.sin(settleTime*13)*Math.exp(-settleTime*6) : 0;
      const lift = (1-arrival)*340 + departure*340;
      const drift = (1-arrival)*-52 + departure*50;
      const angle = ((1-arrival)*-5 + departure*5 + swing*1.2)*Math.PI/180;
      const scale = 1 + lift*.0003;
      context.save();
      context.translate(502+drift,680-lift+swing*7);
      context.rotate(angle);
      context.scale(scale,scale*(1-lift*.00018));
      context.globalAlpha = smooth((local-430)/550)*(1-smooth((local-5870)/460));
      context.drawImage(jewels[index],-502,-680);
      context.restore();
    }
    if (seated>0) {
      context.globalAlpha = seated;
      context.drawImage(photos[index],0,0,width,height);
      context.globalAlpha = 1;
    }
  }

  function tick(now) {
    if (last !== undefined) time = (time+Math.min(now-last,75))%(chapter*looks.length);
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    const active = ready && visible && playing && !reduce.matches && !document.hidden;
    if (active && frame === undefined) frame = requestAnimationFrame(tick);
    if (!active && frame !== undefined) {
      cancelAnimationFrame(frame);
      frame = undefined;
      last = undefined;
    }
    const pause = ready && playing && !reduce.matches;
    toggle.hidden = !ready || reduce.matches;
    toggle.textContent = pause ? 'Pause film' : 'Play film';
    stage.classList.toggle('has-motion',ready && !reduce.matches);
  }

  function onToggle() {
    playing = !playing;
    draw();
    sync();
  }

  function onChoose(event) {
    const button = event.target.closest('[data-necklace-choice]');
    if (!button) return;
    const index = Number(button.dataset.necklaceChoice);
    time = index*chapter+(ready && playing && !reduce.matches ? 0 : 3400);
    last = undefined;
    draw();
  }

  function onPreference() {
    playing = !reduce.matches;
    time = selected*chapter+(playing ? 0 : 3400);
    draw();
    sync();
  }

  select(0);
  controls.hidden = false;
  controls.addEventListener('click',onChoose);
  toggle.addEventListener('click',onToggle);
  reduce.addEventListener('change',onPreference);
  document.addEventListener('visibilitychange',sync);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }, {threshold:.25});
  observer.observe(stage);
  sync();

  plate = new Image();
  plate.src = '/images/necklace-bare-portrait.webp';
  Promise.all([plate,...photos].map(photo => photo.decode())).then(() => {
    if (!alive) return;
    const pixels = photos.map(portraitPixels);
    const bare = portraitPixels(plate);
    jewels = pixels.map((source,index) => isolateNecklace(source,bare,materials[index]));
    ready = true;
    stage.append(canvas);
    draw();
    sync();
  }).catch(error => {
    if (!alive) return;
    ready = false;
    sync();
    console.warn("Necklace film could not load",error);
  });

  return () => {
    alive = false;
    observer.disconnect();
    cancelAnimationFrame(frame);
    controls.removeEventListener('click',onChoose);
    toggle.removeEventListener('click',onToggle);
    reduce.removeEventListener('change',onPreference);
    document.removeEventListener('visibilitychange',sync);
  };
}
