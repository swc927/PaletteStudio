// Palette Studio by SWC
// Helper conversions and WCAG contrast
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function hexToRgb(hex){
  const s = hex.replace('#','');
  const b = s.length === 3 ? s.split('').map(c => c + c).join('') : s;
  const n = parseInt(b,16);
  return { r:(n>>16)&255, g:(n>>8)&255, b:n&255 };
}
function rgbToHex({r,g,b}){
  const toHex = v => v.toString(16).padStart(2,'0');
  return '#' + toHex(r) + toHex(g) + toHex(b);
}
function rgbToHsl({r,g,b}){
  r/=255; g/=255; b/=255;
  const max=Math.max(r,g,b), min=Math.min(r,g,b);
  let h,s,l=(max+min)/2;
  if(max===min){h=s=0;} else{
    const d=max-min;
    s=l>0.5 ? d/(2-max-min): d/(max+min);
    switch(max){
      case r: h=(g-b)/d+(g<b?6:0); break;
      case g: h=(b-r)/d+2; break;
      case b: h=(r-g)/d+4; break;
    }
    h*=60;
  }
  return {h,s,l};
}
function hslToRgb({h,s,l}){
  h = ((h%360)+360)%360;
  const c=(1-Math.abs(2*l-1))*s;
  const x=c*(1-Math.abs((h/60)%2-1));
  const m=l-c/2;
  let r=0,g=0,b=0;
  if(h<60){r=c;g=x;b=0;}
  else if(h<120){r=x;g=c;b=0;}
  else if(h<180){r=0;g=c;b=x;}
  else if(h<240){r=0;g=x;b=c;}
  else if(h<300){r=x;g=0;b=c;}
  else{r=c;g=0;b=x;}
  return {r:Math.round((r+m)*255), g:Math.round((g+m)*255), b:Math.round((b+m)*255)};
}

function relativeLuminance({r,g,b}){
  // sRGB to linear
  const toLin = v => {
    v/=255;
    return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4);
  };
  const R=toLin(r), G=toLin(g), B=toLin(b);
  return 0.2126*R + 0.7152*G + 0.0722*B;
}
function contrastRatio(rgb1, rgb2){
  const L1=relativeLuminance(rgb1);
  const L2=relativeLuminance(rgb2);
  const lighter=Math.max(L1,L2), darker=Math.min(L1,L2);
  return (lighter + 0.05) / (darker + 0.05);
}

// Harmony generators
function genAnalogous(base,count){
  const res=[];
  const step=30;
  for(let i=-(Math.floor(count/2)); i<=Math.floor(count/2); i++){
    const hsl=rgbToHsl(base);
    const h=hsl.h + i*step;
    res.push(hslToRgb({h,s:hsl.s,l:hsl.l}));
  }
  return trimCount(res,count);
}
function genComplementary(base,count){
  const res=[];
  const hsl=rgbToHsl(base);
  const comp=(hsl.h+180)%360;
  res.push(hslToRgb({h:hsl.h,s:hsl.s,l:hsl.l}));
  res.push(hslToRgb({h:comp,s:hsl.s,l:hsl.l}));
  // fill with tints
  for(let i=1;res.length<count;i++){
    const l=clamp(hsl.l + (i%2? i:-i)*0.08, 0.12, 0.88);
    res.push(hslToRgb({h: i%2? hsl.h:comp, s:hsl.s, l}));
  }
  return trimCount(res,count);
}
function genTriadic(base,count){
  const hsl=rgbToHsl(base);
  const hs=[hsl.h, hsl.h+120, hsl.h+240];
  const res=hs.map(h=>hslToRgb({h,s:hsl.s,l:hsl.l}));
  while(res.length<count){
    const l = 0.15 + (res.length%5)*0.15;
    res.push(hslToRgb({h:hs[res.length%3], s:hsl.s, l:clamp(l,0.12,0.85)}));
  }
  return trimCount(res,count);
}
function genTetradic(base,count){
  const hsl=rgbToHsl(base);
  const hs=[hsl.h, hsl.h+90, hsl.h+180, hsl.h+270];
  const res=hs.map(h=>hslToRgb({h,s:hsl.s,l:hsl.l}));
  while(res.length<count){
    const l = 0.2 + (res.length%4)*0.15;
    res.push(hslToRgb({h:hs[res.length%4], s:hsl.s, l:clamp(l,0.12,0.88)}));
  }
  return trimCount(res,count);
}
function genMonochrome(base,count){
  const hsl=rgbToHsl(base);
  const res=[];
  for(let i=0;i<count;i++){
    const l = 0.15 + i*(0.7/(count-1));
    res.push(hslToRgb({h:hsl.h, s:hsl.s, l}));
  }
  return res;
}

function trimCount(arr, count){ return arr.slice(0, count); }

// Planned smart set that ensures contrast between text and a background
function genPlanned(base,count){
  const res=genAnalogous(base, count);
  // ensure there is at least one dark and one light for text on bg
  res.sort((a,b)=>relativeLuminance(a)-relativeLuminance(b));
  let dark = res[0];
  let light = res[res.length-1];
  // adjust if contrast too low
  let ratio = contrastRatio(dark, light);
  let steps=0;
  while(ratio<7 && steps<12){
    // darken dark and lighten light
    const dh=rgbToHsl(dark), lh=rgbToHsl(light);
    dark = hslToRgb({h:dh.h,s:dh.s,l:clamp(dh.l-0.05,0.05,0.5)});
    light = hslToRgb({h:lh.h,s:lh.s,l:clamp(lh.l+0.05,0.5,0.95)});
    ratio = contrastRatio(dark, light);
    steps++;
  }
  // place dark at index 0 for text, light at index 1 for backgrounds
  const set=[dark, light, ...res.filter(c=>c!==dark && c!==light)];
  return trimCount(set, count);
}

// Image extraction using canvas and simple quantisation
async function extractFromImage(file, count){
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = 120; canvas.height = Math.round(bmp.height * (120/bmp.width));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bmp,0,0,canvas.width,canvas.height);
  const data = ctx.getImageData(0,0,canvas.width,canvas.height).data;
  // K-means like quantisation
  const pixels=[];
  for(let i=0;i<data.length;i+=4){
    const a=data[i+3];
    if(a<200) continue;
    pixels.push({r:data[i],g:data[i+1],b:data[i+2]});
  }
  const k = clamp(count,3,8);
  const centroids=[];
  for(let i=0;i<k;i++){
    const p = pixels[Math.floor(Math.random()*pixels.length)];
    centroids.push({...p});
  }
  for(let iter=0;iter<8;iter++){
    const buckets=Array.from({length:k},()=>({r:0,g:0,b:0,n:0}));
    for(const p of pixels){
      let best=0, bestD=1e9;
      for(let i=0;i<k;i++){
        const c=centroids[i];
        const d=(p.r-c.r)**2 + (p.g-c.g)**2 + (p.b-c.b)**2;
        if(d<bestD){bestD=d; best=i;}
      }
      buckets[best].r+=p.r; buckets[best].g+=p.g; buckets[best].b+=p.b; buckets[best].n++;
    }
    for(let i=0;i<k;i++){
      if(buckets[i].n>0){
        centroids[i]={
          r:Math.round(buckets[i].r/buckets[i].n),
          g:Math.round(buckets[i].g/buckets[i].n),
          b:Math.round(buckets[i].b/buckets[i].n)
        };
      }
    }
  }
  // sort by luminance
  centroids.sort((a,b)=>relativeLuminance(a)-relativeLuminance(b));
  return centroids;
}

// UI state
const swatchesEl = document.getElementById('swatches');
const baseColorEl = document.getElementById('baseColor');
const harmonyEl = document.getElementById('harmony');
const countEl = document.getElementById('count');
const imageInputEl = document.getElementById('imageInput');

const fgEl = document.getElementById('fg');
const bgEl = document.getElementById('bg');
const ratioEl = document.getElementById('ratio');
const aaLEl = document.getElementById('aaLarge');
const aaEl = document.getElementById('aa');
const aaaEl = document.getElementById('aaa');
const previewEl = document.getElementById('contrastPreview');

document.getElementById('btnGenerate').addEventListener('click', renderPalette);
document.getElementById('btnSuggest').addEventListener('click', suggestPerfect);
document.getElementById('btnRandom').addEventListener('click', randomPlanned);
document.getElementById('btnReset').addEventListener('click', ()=>{
  baseColorEl.value = '#6a5cf7';
  harmonyEl.value = 'analogous';
  countEl.value = 5;
  swatchesEl.innerHTML='';
});

document.getElementById('btnCopy').addEventListener('click', copyCodes);
document.getElementById('btnDownloadCSS').addEventListener('click', downloadCSS);
document.getElementById('btnDownloadJSON').addEventListener('click', downloadJSON);
document.getElementById('btnDownloadPNG').addEventListener('click', downloadPNG);

fgEl.addEventListener('input', updateContrastPreview);
bgEl.addEventListener('input', updateContrastPreview);

imageInputEl.addEventListener('change', async e => {
  const file = e.target.files[0];
  if(!file) return;
  const cols = await extractFromImage(file, Number(countEl.value));
  drawSwatches(cols);
  setPreviewFromPalette(cols);
});

function pickGenerator(mode){
  const base = hexToRgb(baseColorEl.value);
  const count = Number(countEl.value);
  switch(mode){
    case 'analogous': return genAnalogous(base, count);
    case 'complementary': return genComplementary(base, count);
    case 'triadic': return genTriadic(base, count);
    case 'tetradic': return genTetradic(base, count);
    case 'monochrome': return genMonochrome(base, count);
    case 'planned': return genPlanned(base, count);
    default: return genAnalogous(base, count);
  }
}

function renderPalette(){
  const cols = pickGenerator(harmonyEl.value);
  drawSwatches(cols);
  setPreviewFromPalette(cols);
}
function suggestPerfect(){
  // chooses planned then tweaks to ensure good text on background
  const cols = pickGenerator('planned');
  drawSwatches(cols);
  // set fg as darkest, bg as lightest
  const sorted = [...cols].sort((a,b)=>relativeLuminance(a)-relativeLuminance(b));
  fgEl.value = rgbToHex(sorted[0]);
  bgEl.value = rgbToHex(sorted[sorted.length-1]);
  updateContrastPreview();
  setPreviewFromPalette(cols);
}
function randomPlanned(){
  // seed base with a random bright hue
  const h = Math.floor(Math.random()*360);
  const s = 0.6 + Math.random()*0.2;
  const l = 0.5;
  const base = hslToRgb({h,s,l});
  baseColorEl.value = rgbToHex(base);
  const cols = genPlanned(base, Number(countEl.value));
  drawSwatches(cols);
  setPreviewFromPalette(cols);
}

function drawSwatches(cols){
  swatchesEl.innerHTML = '';
  cols.forEach((c,idx)=>{
    const hex = rgbToHex(c);
    const div = document.createElement('div');
    div.className = 'swatch';
    div.style.background = hex;
    const info = document.createElement('div');
    info.className = 'info';
    info.innerHTML = `<span>${hex.toUpperCase()}</span>
      <span class="copy" data-hex="${hex}" data-idx="${idx}">Copy</span>`;
    div.appendChild(info);
    swatchesEl.appendChild(div);
  });
  swatchesEl.querySelectorAll('.copy').forEach(el=>{
    el.addEventListener('click', e=>{
      const hex = e.target.getAttribute('data-hex');
      navigator.clipboard.writeText(hex);
      e.target.textContent = 'Copied';
      setTimeout(()=>e.target.textContent='Copy', 900);
    });
  });
}

function setPreviewFromPalette(cols){
  if(!cols || cols.length<2) return;
  const sorted=[...cols].sort((a,b)=>relativeLuminance(a)-relativeLuminance(b));
  const darkest = rgbToHex(sorted[0]);
  const lightest = rgbToHex(sorted[sorted.length-1]);
  document.documentElement.style.setProperty('--accent', lightest);
  document.documentElement.style.setProperty('--ring', darkest);
  fgEl.value = darkest;
  bgEl.value = lightest;
  updateContrastPreview();
}

function updateContrastPreview(){
  const fg = hexToRgb(fgEl.value);
  const bg = hexToRgb(bgEl.value);
  const r = contrastRatio(fg,bg);
  ratioEl.textContent = r.toFixed(2)+':1';
  const passAALarge = r>=3;
  const passAA = r>=4.5;
  const passAAA = r>=7;
  aaLEl.textContent = passAALarge ? 'Pass' : 'Fail';
  aaEl.textContent = passAA ? 'Pass' : 'Fail';
  aaaEl.textContent = passAAA ? 'Pass' : 'Fail';
  // Apply to preview
  previewEl.style.color = rgbToHex(fg);
  previewEl.style.background = rgbToHex(bg);
  previewEl.querySelector('.demo-btn').style.background = rgbToHex(fg);
  previewEl.querySelector('.demo-btn').style.color = rgbToHex(bg);
  // Mock site theme
  document.documentElement.style.setProperty('--text', rgbToHex(fg));
  document.documentElement.style.setProperty('--bg-1', rgbToHex(bg));
}

// Exporters
function currentPalette(){
  const nodes = Array.from(document.querySelectorAll('.swatch'));
  if(nodes.length===0) return [];
  return nodes.map(n=>{
    const bg = getComputedStyle(n).backgroundColor;
    const m = bg.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
    const rgb = {r:Number(m[1]), g:Number(m[2]), b:Number(m[3])};
    return { hex: rgbToHex(rgb), rgb, hsl: rgbToHsl(rgb) };
  });
}

function generateCSSVars(palette){
  const lines = palette.map((c,i)=>`  --col-${i+1}: ${c.hex};`);
  return `:root{\n${lines.join('\n')}\n}`;
}

function copyCodes(){
  const palette = currentPalette();
  if(palette.length===0) return alert('Generate a palette first');
  const lines = [];
  for(const c of palette){
    const {r,g,b} = c.rgb;
    const h = c.hsl;
    lines.push(`${c.hex}    rgb(${r}, ${g}, ${b})    hsl(${Math.round(h.h)} ${Math.round(h.s*100)}% ${Math.round(h.l*100)}%)`);
  }
  navigator.clipboard.writeText(lines.join('\n'));
  alert('Codes copied');
}

function download(filename, content, type='text/plain'){
  const blob = new Blob([content], {type});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href=url; a.download=filename; a.click();
  URL.revokeObjectURL(url);
}

function downloadCSS(){
  const palette = currentPalette();
  if(palette.length===0) return alert('Generate a palette first');
  const css = generateCSSVars(palette);
  download('palette.css', css, 'text/css');
}
function downloadJSON(){
  const palette = currentPalette();
  if(palette.length===0) return alert('Generate a palette first');
  download('palette.json', JSON.stringify(palette,null,2), 'application/json');
}
function downloadPNG(){
  const nodes = Array.from(document.querySelectorAll('.swatch'));
  if(nodes.length===0) return alert('Generate a palette first');
  const w = 120*nodes.length;
  const h = 140;
  const canvas = document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  const ctx = canvas.getContext('2d');
  nodes.forEach((n,i)=>{
    const bg = getComputedStyle(n).backgroundColor;
    ctx.fillStyle = bg;
    ctx.fillRect(i*120,0,120,120);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(i*120+6,90,108,24);
    ctx.fillStyle = '#fff';
    ctx.font = '12px ui-sans-serif, system-ui';
    ctx.fillText(rgbToHex(cssColorToRgb(bg)).toUpperCase(), i*120+12, 108);
  });
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href=url; a.download='palette.png'; a.click();
}

function cssColorToRgb(s){
  const m = s.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  return {r:Number(m[1]), g:Number(m[2]), b:Number(m[3])};
}

// initial render
renderPalette();
updateContrastPreview();

// Swap contrast colours
;(() => {
  const field = id => document.getElementById(id);
  const control = field('toolExtra');
  control.addEventListener('click', () => {
    const fg = field('fg'), bg = field('bg');
    [fg.value, bg.value] = [bg.value, fg.value];
    fg.dispatchEvent(new Event('input', {bubbles: true}));
  });
})();
