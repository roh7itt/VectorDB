const views={lab:'labTab',dataset:'datasetTab',docs:'docTab',bank:'bankTab',notes:'notesTab'}
function tab(id){
 for(const [view,control] of Object.entries(views)){
  $(view).hidden=view!==id
  $(control).classList.toggle('active',view===id)
  $(control).setAttribute('aria-current',view===id?'page':'false')
 }
 if(id==='lab')draw()
 if(id==='notes')renderNotes()
 if(id==='bank')refreshBankSources()
 window.scrollTo(0,0)
}
for(const [id,control] of Object.entries(views))$(control).onclick=()=>tab(id)
function action(label,fn,cls=''){
 const button=el('button',label,cls)
 button.type='button'
 button.onclick=()=>task(fn)
 return button
}
function download(filename,content,type='application/json'){
 const anchor=el('a','')
 anchor.download=filename
 anchor.href=URL.createObjectURL(new Blob([content],{type}))
 anchor.click()
 setTimeout(()=>URL.revokeObjectURL(anchor.href),3000)
}
function inspectVector(item){
 const panel=$('point')
 panel.hidden=false
 const bars=el('div','','vectorBars')
 const scale=Math.max(.001,...item.embedding.map(Math.abs))
 item.embedding.forEach((v,i)=>{
  const bar=el('span','')
  bar.style.height=Math.max(2,Math.abs(v)*100/scale)+'%'
  bar.style.background=v<0?'#ff939d':colors[item.category]||'#84e9d3'
  bar.title='Dimension '+(i+1)+' · '+v
  bars.append(bar)
 })
 panel.replaceChildren(el('strong',item.metadata),bars,el('small','16 dimensions · Bar height shows magnitude'),
 action('Close',()=>{panel.hidden=true}))
}
$('compare').onclick=()=>task(async()=>{
 if(!items.length)throw Error('Add a vector before benchmarking.')
 await search()
 const params=settings(),data=await api('/benchmark?'+params),bench=$('benchmark')
 const headings={bruteforce:'Brute force',kdtree:'KD-tree',hnsw:'HNSW'}
 const report=data.report
 const high=Math.max(...Object.values(report).map(r=>r.medianUs),.001)
 const rows=el('div','','benchRows')
 for(const [key,name] of Object.entries(headings)){
  const r=report[key],line=el('div','','benchLine'),meter=el('meter','')
  meter.max=high
  meter.value=r.medianUs
  meter.setAttribute('aria-label',name+' median latency')
  line.append(el('strong',name),meter,el('span',r.medianUs.toFixed(2)+' μs'),el('span',Math.round(r.recall*100)+'% recall'))
  rows.append(line)
 }
 const header=el('div','','row')
 header.append(el('h2','Benchmark results'),action('Export report',()=>download('benchmark.json',JSON.stringify({metric:params.get('metric'),k:+params.get('k'),...data},null,2)),'end'))
 bench.replaceChildren(header,el('small','Median search time over 15 runs. Recall measures agreement with exact search for this query.'),rows)
 bench.hidden=false
})

for(const [code,name] of Object.entries(names))$('group').add(new Option(name,code))
function renderDataset(info){
 const groups=new Map()
 for(const item of items)groups.set(item.category,(groups.get(item.category)||0)+1)
 const metrics=[['Vectors',items.length],['Dimensions',16],['Categories',groups.size],['Graph layers',info.nodesPerLayer.length]]
 $('metrics').replaceChildren(...metrics.map(([name,value])=>{
  const box=el('div','','card')
  box.append(el('small',name),el('strong',value))
  return box
 }))
 $('distribution').replaceChildren()
 for(const [code,count] of [...groups].sort((a,b)=>b[1]-a[1])){
  const line=el('div','','distRow'),track=el('div','','track'),bar=el('div','')
  bar.style.background=colors[code]||'#72839c'
  bar.style.width=count/Math.max(...groups.values())*100+'%'
  track.append(bar)
  line.append(el('span',names[code]||code),track,el('strong',count))
  $('distribution').append(line)
 }
 renderRecords()
}
function renderRecords(){
 const term=$('filter').value.toLowerCase().trim(),group=$('group').value
 const filtered=items.filter(i=>(!group||group===i.category)&&i.metadata.toLowerCase().includes(term))
 $('visibleRows').textContent=filtered.length+' of '+items.length
 $('records').replaceChildren()
 for(const item of filtered){
  const row=el('div','','record'),copy=el('div','')
  copy.append(el('strong',item.metadata),el('small','#'+item.id+' · '+(names[item.category]||item.category)))
  row.append(copy,action('Inspect',async()=>{
   $('query').value=item.metadata.split(':')[0]
   tab('lab')
   await search(item.embedding)
   inspectVector(item)
   $('plot').scrollIntoView({block:'center'})
  }))
  $('records').append(row)
 }
 if(!filtered.length)$('records').textContent='No matching vectors.'
}
$('filter').oninput=renderRecords
$('group').onchange=renderRecords
$('exportData').onclick=()=>download('vectors.json',JSON.stringify(items,null,2))
$('sample').onclick=()=>download('sample.json',JSON.stringify(Object.keys(names).map(category=>({metadata:names[category],category,embedding:textToEmbedding(names[category],category)})),null,2))
$('importData').onclick=()=>$('datasetFile').click()
$('datasetFile').onchange=()=>task(async()=>{
 const file=$('datasetFile').files[0]
 $('datasetFile').value=''
 if(!file)return
 if(file.size>512000)throw Error('Use a JSON file under 500 KB.')
 let rows
 try{rows=JSON.parse(await file.text())}catch{throw Error('This file is not valid JSON. Download the sample to check the format.')}
 if(!Array.isArray(rows)||!rows.length||rows.length>100)throw Error('Provide an array of 1–100 records.')
 if(!confirm('Replace this session’s vectors with '+rows.length+' imported records?'))return
 await api('/dataset/import',{items:rows})
 await refreshDataset()
 notify('Imported '+rows.length+' vectors')
})
async function refreshDataset(){
 $('group').value=''
 $('filter').value=''
 await reload()
}
$('seed').onclick=()=>task(async()=>{
 if(!confirm('Replace the current vectors with the original demo?'))return
 await api('/dataset/reset',{})
 await refreshDataset()
})

function renderSources(){
 const source=$('source'),last=source.value
 source.replaceChildren(new Option('All passages',''))
 for(const title of new Set(chunks.map(c=>c.title)))source.add(new Option(title,title))
 if(chunks.some(c=>c.title===last))source.value=last
 $('capacity').textContent=chunks.length+' / 64 passages indexed'
}
async function readPDF(file,status=$('fileInfo'),limit=12000){
 const pdf=await import('/pdf.min.mjs')
 pdf.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs'
 const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false})
 try{
  const doc=await task.promise
  if(doc.numPages>64)throw Error('Use an excerpt with up to 64 pages.')
  const pages=[]
  for(let n=1;n<=doc.numPages;n++){
   status.textContent='Reading page '+n+' of '+doc.numPages+'…'
   const page=await doc.getPage(n)
   const content=await page.getTextContent()
   const text=content.items.map(it=>it.str||'').join(' ').replace(/\s+/g,' ').trim()
   pages.push(text)
   page.cleanup()
   if(pages.join('\f').length>limit)throw Error('PDF text exceeds '+limit.toLocaleString()+' characters. Choose a shorter excerpt.')
  }
  if(!pages.some(Boolean))throw Error('This PDF has no selectable text. Scans need OCR first.')
  return pages.join('\f')
 }finally{await task.destroy()}
}
$('file').onchange=()=>task(async()=>{
 const file=$('file').files[0]
 if(!file)return
 $('fileInfo').textContent=''
 $('body').value=''
 $('title').value=''
 try{
  if(file.size>8*1024*1024)throw Error('Select a file up to 8 MB.')
  const isPdf=/\.pdf$/i.test(file.name)||file.type==='application/pdf'
  if(!isPdf&&!/\.(txt|md)$/i.test(file.name))throw Error('Choose PDF, TXT or Markdown.')
  const text=isPdf?await readPDF(file):await file.text()
  if(!text.trim()||text.length>12000)throw Error('Choose a file with 1–12,000 characters.')
  $('title').value=file.name.slice(0,105)
  $('body').value=text
  $('fileInfo').textContent=(isPdf?text.split('\f').length+' pages · ':'')+text.length+' characters · Ready to index'
 }catch(e){$('fileInfo').textContent=e.message;$('file').value='';throw e}
})

let notes=[],cardIndex=0
async function addNote(topic,body){
 if(!topic.trim()||!body.trim())throw Error('Enter a question and answer.')
 if(notes.length>=30)throw Error('Export or remove notes before adding more. Limit 30.')
 notes.unshift({topic:topic.trim(),body:body.trim(),known:false})
 cardIndex=0
 renderNotes()
 await save()
 notify(user?'Note saved':'Added to your temporary notebook')
}
form('newNote',async()=>{
 await addNote($('topic').value,$('noteText').value)
 $('newNote').reset()
})
function renderNotes(){
 $('noteStatus').textContent=user?'Your notes and review progress sync to your workspace.':'Guest notes last until reload. Export them or sign in to keep them.'
 $('exportNotes').disabled=!notes.length
 $('noteList').replaceChildren()
 for(const note of notes){
  const row=el('article',''),line=el('div','','row')
  line.append(el('strong',note.topic),action('Delete',async()=>{
   if(!confirm('Delete this note and its review card?'))return
   notes=notes.filter(n=>n!==note)
   renderNotes()
   await save()
  },'end remove'))
  row.append(line,el('p',note.body))
  $('noteList').append(row)
 }
 renderReview()
}
function renderReview(){
 const active=notes.filter(n=>!n.known)
 $('progress').textContent=(notes.length-active.length)+' / '+notes.length+' learned'
 const box=$('review')
 box.replaceChildren()
 if(!notes.length){box.append(el('p','Save a note or a study answer to make your first card.'));return}
 if(!active.length){
  box.append(el('h2','All cards reviewed'),action('Start again',async()=>{
   notes.forEach(n=>n.known=false)
   cardIndex=0
   renderReview()
   await save()
  }))
  return
 }
 cardIndex%=active.length
 const note=active[cardIndex]
 const reveal=action('Show answer',()=>{
  const tools=el('div','','row')
  tools.append(action('Review again',()=>{cardIndex++;renderReview()}),action('Got it',async()=>{
   note.known=true
   renderReview()
   await save()
  },'primary'))
  reveal.replaceWith(el('p',note.body),tools)
 })
 box.append(el('h2',note.topic),reveal)
}
$('exportNotes').onclick=()=>download('notebook.md',notes.map(n=>'## '+n.topic+'\n\n'+n.body).join('\n\n'),'text/markdown')
