const $=s=>document.querySelector(s)
const frame=$('iframe'),menu=$('select'),nav=$('nav'),result=$('#result')
const store='ignota-dec12:'
let key,book,page,controller,observer,urls=[]
const answers=new Map()
function persist(id,item){
 answers.set(id,item)
 try{localStorage.setItem(store+id,JSON.stringify(item))}catch{$('#count').title='Salvataggio non disponibile'}
 update()
}
async function read(id,signal){
 const r=await fetch('data/'+id,{signal})
 if(!r.ok)throw Error('media')
 const bytes=new Uint8Array(await r.arrayBuffer())
 return crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:new TextEncoder().encode(id)},key,bytes.slice(12))
}
$('form').onsubmit=async e=>{
 e.preventDefault()
 const raw=$('input').value.trim()
 $('#msg').textContent='Apertura…'
 try{
 if(!/^[a-f0-9]{32}$/i.test(raw))throw Error()
 key=await crypto.subtle.importKey('raw',Uint8Array.from(raw.match(/../g),v=>parseInt(v,16)),'AES-GCM',false,['decrypt'])
 book=JSON.parse(new TextDecoder().decode(await read('book')))
 }catch{$('#msg').textContent='Controlla la chiave e la connessione.';return}
 $('input').value=''
 for(const id of Object.keys(localStorage))if(id.startsWith(store))answers.set(id.slice(store.length),JSON.parse(localStorage.getItem(id)))
 $('main').hidden=true
 for(const s of ['header','footer','iframe'])$(s).hidden=false
 for(const p of book)menu.add(new Option('',p.code))
 menu.onchange=()=>openPage(menu.value)
 openPage('T03')
}
function entries(){
 return [...answers].filter(([,v])=>v.choice||v.note.trim()).sort(([a],[b])=>a.localeCompare(b))
}
function update(){
 const items=entries()
 $('#count').textContent=items.length+' risposte'
 for(const [i,p] of book.entries()){
 const n=items.filter(([id])=>id.startsWith(p.code+'.')).length
 menu.options[i].textContent=(i===0?'Attuale':'Archivio')+' · '+p.code+' · '+p.title+(n?' ('+n+')':'')
 }
 for(const b of nav.children)b.textContent=b.dataset.name+(items.some(([id])=>id===b.dataset.id)?' ✓':'')
 $('#copy').textContent='Copia tutto'
}
function report(){
 return ['Vita Ignota / 12.12.2026',...entries().map(([id,v])=>id+' '+v.label+(v.choice?' = '+v.choice:'')+(v.note.trim()?' | '+v.note.trim():''))].join('\n')
}
function summary(){
 $('#result textarea').value=report()
 result.showModal()
}
async function copy(){
 try{await navigator.clipboard.writeText(report())
 const b=result.open?$('#again'):$('#copy')
 b.textContent='Copiato ✓'
 setTimeout(()=>b.textContent='Copia tutto',2200)
 }catch{if(!result.open)summary();$('#result textarea').select()}
}
$('#copy').onclick=$('#again').onclick=copy
$('#summary').onclick=summary
$('#back').onclick=()=>result.close()
$('#lock').onclick=()=>location.reload()
const zoom=$('#zoom'),large=$('#zoom img')
$('#zoom button').onclick=()=>zoom.close()
large.onclick=()=>large.style.width=large.style.width?'':Math.max(large.naturalWidth,innerWidth*2)+'px'
function openPage(code){
 controller?.abort()
 observer?.disconnect()
 controller=new AbortController()
 for(const url of urls)URL.revokeObjectURL(url)
 urls=[]
 nav.replaceChildren()
 page=book.find(p=>p.code===code)
 frame.onload=()=>mount(frame.contentDocument,page,controller.signal)
 frame.srcdoc='<!doctype html>'+page.html
 update()
}
function mount(d,p,signal){
 const all=s=>[...d.querySelectorAll(s)]
 const style=d.createElement('style')
 style.textContent=`
 body{padding-bottom:30px!important;overflow-wrap:anywhere}
 header{position:static!important}button{touch-action:manipulation}
 .remoteNote{display:block;clear:both;margin:10px 0 22px;color:#c3dacc;font:13px monospace;text-align:left;grid-column:1/-1}
 .remoteNote textarea{display:block;font:16px system-ui;color:white;background:#161b1e;border:1px solid #606763;padding:9px;margin-top:6px;width:100%;box-sizing:border-box;border-radius:4px}
 [aria-pressed=true]{outline:3px solid #90deaa!important;outline-offset:-3px}
 [data-asset]:not([src]){aspect-ratio:1.6;background:#24292a}
 .cmp,.sl{touch-action:pan-y!important}
 img{max-width:100%}.remoteZoom{background:#202326;color:white;border:1px solid #666;border-radius:4px;padding:8px;margin:5px 4px 5px 0;cursor:pointer}
 @media(max-width:650px){body{padding:10px!important;margin:auto!important} .pick{flex-wrap:wrap} .row,.cards,.grid:not(.pick){grid-template-columns:minmax(0,1fr)!important} .pick button{white-space:normal} .ref img{max-height:none!important}}
 `
 d.head.append(style)
 const showImage=x=>{if(!x.src)return;large.style.width='';large.src=x.src;zoom.showModal();zoom.scrollTop=zoom.scrollLeft=0}
 const cache=new Map()
 function load(x){
 const id=p.media[+x.dataset.asset]
 if(!cache.has(id))cache.set(id,read(id,signal).then(bytes=>{
 if(signal.aborted)return
 const type=id.includes('.mp4.')?'video/mp4':id.includes('.png.')?'image/png':'image/jpeg'
 const url=URL.createObjectURL(new Blob([bytes],{type}))
 urls.push(url);return url
 }))
 cache.get(id).then(url=>{if(url&&!signal.aborted)x.src=url}).catch(()=>{
 if(signal.aborted)return
 cache.delete(id)
 const retry=d.createElement('button');retry.textContent='Ricarica immagine'
 retry.onclick=()=>{retry.remove();load(x)};x.after(retry)
 })
 }
 observer=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){observer.unobserve(e.target);load(e.target)}},{root:d,rootMargin:'600px'})
 for(const x of all('[data-asset]')){
 if(p.code==='T03')load(x);else observer.observe(x)
 if(x.tagName==='IMG'&&!x.closest('.cmp,.sl,button,.opt,.c,[role=button],a')){
 x.style.cursor='zoom-in';x.onclick=()=>showImage(x)
 }
 }
 for(const box of all('.sl,.cmp:has(.top)')){
 function move(e){
 const r=box.getBoundingClientRect(),pos=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*100+'%'
 box.style.setProperty('--x',pos)
 if(box.querySelector('.top')){
 box.querySelector('.top').style.clipPath='inset(0 0 0 '+pos+')'
 box.querySelector('.bar').style.left=pos
 }}
 box.onpointerdown=e=>{box.setPointerCapture(e.pointerId);move(e)}
 box.onpointermove=e=>{if(box.hasPointerCapture(e.pointerId))move(e)}
 const row=d.createElement('div')
 box.querySelectorAll('img').forEach((x,i)=>{
 const b=d.createElement('button');b.className='remoteZoom';b.textContent=i?'＋ Dopo':'＋ Prima';b.onclick=()=>showImage(x);row.append(b)
 })
 box.after(row)
 }
 function bind(group,buttons,index,label){
 const id=p.code+'.'+String(index).padStart(2,'0')
 const item=answers.get(id)||{choice:'',note:'',label}
 const line=d.createElement('label'),note=d.createElement('textarea')
 line.className='remoteNote'
 line.textContent=id+' · '+label
 note.placeholder='Commento facoltativo';note.rows=1;note.value=item.note
 note.oninput=()=>{item.note=note.value;persist(id,item)}
 line.append(note);group.after(line)
 const value=b=>b.dataset.v||b.dataset.name||b.dataset.k||'Tengo'
 function paint(){
 for(const b of buttons){
 const on=item.choice===value(b)
 b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))
 }}
 for(const b of buttons){
 b.onclick=e=>{if(e.target.closest('a'))return;item.choice=item.choice===value(b)?'':value(b);persist(id,item);paint()}
 if(b.tagName!=='BUTTON'){b.tabIndex=0;b.setAttribute('role','button');b.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();b.click()}}}
 }
 paint()
 }
 let groups=all('.pick,.row[data-q],.q[data-q],.bt')
 // The three flower alternatives use separate figure captions for one decision.
 if(p.code==='F05')groups=[...new Set(groups.map(g=>g.closest('section[data-key="bocca"]')||g))]
 if(p.code==='I02')groups=[d.querySelector('.card').parentElement]
 if(p.code==='I03')groups=[d.querySelector('.row')]
 if(p.code==='R03')groups=all('.c')
 groups.forEach((g,i)=>{
 const parent=g.closest('[data-key],[data-q],section,article')
 const label=p.code==='R03'?'Riferimento '+(i+1):parent?.dataset.key||parent?.dataset.q||parent?.querySelector('h2')?.textContent.trim()||p.title
 const buttons=g.matches('.c')?[g]:[...g.querySelectorAll('[data-v],[data-name],.opt[data-k]')]
 bind(g,buttons,i+1,label)
 if(g.matches('.c')){
 const b=d.createElement('button')
 b.className='remoteZoom';b.textContent='＋ Foto';b.onclick=()=>showImage(g.querySelector('img'))
 g.nextElementSibling.prepend(b)

 const wrap=d.createElement('div');g.before(wrap);wrap.append(g,g.nextElementSibling)
 }
 })
 if(p.code==='T03'){
 const sections=all('section')
 function show(i){
 all('video').forEach(v=>v.pause())
 sections.forEach((s,j)=>s.hidden=i!==j)
 Array.from(nav.children).forEach((b,j)=>b.classList.toggle('on',i===j))
 d.defaultView.scrollTo(0,0)
 }
 groups.forEach((g,i)=>{
 const b=document.createElement('button');b.dataset.name=g.dataset.key;b.dataset.id='T03.0'+(i+1)
 b.onclick=()=>show(i);nav.append(b)
 })
 const tools=d.createElement('div')
 groups[0].after(tools)
 for(const card of all('button.image')){
 const b=d.createElement('button')
 b.className='remoteZoom';b.textContent='＋ '+card.dataset.v
 b.onclick=()=>showImage(card.querySelector('img:not([hidden])'))
 tools.append(b)
 }
 for(const name of ['desk','mobile'])d.getElementById(name).onclick=()=>{
 all('.phone,.desk').forEach(x=>x.hidden=x.classList.contains('phone')!==(name==='mobile'))
 for(const n of ['desk','mobile'])d.getElementById(n).classList.toggle('active',name===n)
 }
 d.getElementById(innerWidth<650?'mobile':'desk').click()
 show(0)
 }
 const bottom=d.createElement('div');d.body.append(bottom);bind(bottom,[],0,p.title+' · Generale')
 update()
}
