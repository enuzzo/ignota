import './atlas.css';
import { changeLayout, layoutOf, layouts, saveTank, tankURL, type Layout } from './catalog';
import { fishNames, plates, sections, titles, type Section, type Plate } from './plates';

type Page = 'gallery'|'atlas';
const glyph = (path:string)=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
const close = glyph('M5 5l14 14M5 19 19 5');
const arrow = glyph('M5 18 18 5m-11 0h11v11');
const base = import.meta.env.BASE_URL+'aquarium/';
const caption:Record<Layout,string>={iwagumi:fishNames.cardinal,ryuboku:fishNames.rummy,sanzon:fishNames.ember,reef:'Ignota spp.'};
const number=(i:number)=>String(i+1).padStart(2,'0');

// A dedicated index link can open before the renderer is started.
// When used at the glass the same book sits above the running scene.
export function library(url:URL, start:Page, show?:(plate?:Plate)=>void) {
  const layout=layoutOf(url.searchParams);
  const direct=url.searchParams.has('gallery') || url.searchParams.has('atlas');
  const italian=navigator.language.startsWith('it') || direct;
  const locale=Number(italian);
  const panel=document.createElement('dialog');
  panel.id='aquatic-atlas';
  panel.lang=italian?'it':'en';
  panel.innerHTML=`<div class="volume">
    <header>
      <h1></h1>
      <button class="other"></button>
      <button class="leave" aria-label="${italian?'Chiudi':'Close'}">${close}</button>
    </header>
    <nav></nav>
    <div class="plates"></div>
  </div>`;
  const heading=panel.querySelector('h1')!;
  const next=panel.querySelector<HTMLButtonElement>('.other')!;
  const nav=panel.querySelector('nav')!;
  const grid=panel.querySelector<HTMLDivElement>('.plates')!;
  let filter:Section|'all'='all';
  function choose(id:Layout,plate?:Plate) {
    if(id===layout && show && !(plate?.section==='fish' && url.searchParams.get('fish')==='0')){
      panel.close();
      show(plate);
      return;
    }
    const dest=changeLayout(url,id);
    // Inspecting a plate is a visit. It should never stock a user's
    // empty tank or change a saved choice of light or population.
    if(plate) {
      if(plate.at) dest.searchParams.set('focus',plate.id);
      else {
        if(dest.searchParams.get('fish')==='0') dest.searchParams.set('fish','1');
        dest.searchParams.set('follow','1');
      }
    } else saveTank(dest);
    location.assign(dest);
  }
  function card(id:Layout,i:number,plate?:Plate) {
    const b=document.createElement('button');
    b.className='print';
    b.dataset.id=plate?.id??id;
    b.setAttribute('aria-label',plate?plate.name+' · '+plate.detail[locale]:titles[id]);
    if(!plate && id===layout&&!direct)b.setAttribute('aria-current','true');
    const photo=plate?.id??id;
    const label=plate?.name??titles[id];
    const detail=plate?plate.detail[locale]:caption[id];
    b.innerHTML=`<img src="${base+photo}.jpg" alt="" draggable="false" width="${plate?512:1280}" height="${plate?320:640}"/>
      <span class="legend"><small>${number(i)}</small>
      <span><em>${label}</em><span>${detail}</span></span>${arrow}</span>`;
    b.onclick=()=>choose(id,plate);
    return b;
  }
  function render(page:Page) {
    const tanks=page==='gallery';
    panel.dataset.page=page;
    heading.textContent=tanks?(italian?'SCEGLI':'CHOOSE'):(italian?'INDICE':'INDEX');
    panel.setAttribute('aria-label',heading.textContent);
    next.textContent=tanks?(italian?'Indice naturale':'Natural history'):(italian?'Vasche':'Aquariums');
    next.onclick=()=>render(tanks?'atlas':'gallery');
    nav.hidden=tanks;
    nav.replaceChildren();
    panel.scrollTop=0;
    if(tanks) grid.replaceChildren(...layouts.map((id,i)=>card(id,i)));
    else {
      const apply=(key:Section|'all')=>{
        filter=key;
        for(const b of nav.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset.id===key));
        grid.replaceChildren(...plates.flatMap((p,i)=>key==='all'||p.section===key?[card(p.layout,i,p)]:[]));
        panel.scrollTop=0;
      };
      for(const key of ['all',...Object.keys(sections)] as (Section|'all')[]) {
        const b=document.createElement('button');
        b.dataset.id=key;
        b.textContent=key==='all'?(italian?'Tutto':'All'):sections[key][locale];
        b.onclick=()=>apply(key);
        nav.append(b);
      }
      apply(filter);
    }
  }
  const leave=()=>{
    if(show)panel.close();
    else {
      const dest=new URL(url);
      dest.searchParams.delete('gallery');
      dest.searchParams.delete('atlas');
      location.assign(dest);
    }
  };
  panel.querySelector<HTMLButtonElement>('.leave')!.onclick=leave;
  panel.oncancel=e=>{e.preventDefault();leave()};
  panel.onclose=()=>panel.remove();
  panel.addEventListener('keydown',e=>e.stopPropagation());
  render(start);
  document.body.append(panel);
  panel.showModal();
}

export function openIndex() {
  const url=tankURL();
  document.title='SCEGLI · Aquarium · Vita Ignota';
  document.body.classList.add('aquarium');
  for(const el of document.querySelectorAll('.chrome,#sheet'))el.remove();
  library(url,url.searchParams.has('atlas')?'atlas':'gallery');
  document.getElementById('genesis')?.dispatchEvent(new Event('ready'));
}
