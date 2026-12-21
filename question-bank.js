// Practice stays in this tab. Only explicit notebook saves use account storage.
let bankSources=[],practice=[],setTitle=''
function refreshBankSources(){
 const grouped=new Map()
 for(const {title,preview} of chunks){
  const name=title.replace(/ · p\. \d+$/,'')
  if(!grouped.has(name))grouped.set(name,[])
  grouped.get(name).push({source:title,text:preview})
 }
 bankSources=Array.from(grouped,([name,parts])=>({name,parts}))
 const old=$('bankSource').selectedOptions[0]?.text
 $('bankSource').replaceChildren(new Option('Upload a PDF',''))
 for(const [i,doc] of bankSources.entries())$('bankSource').add(new Option(doc.name,String(i)))
 const idx=bankSources.findIndex(d=>d.name===old)
 $('bankSource').value=idx<0?'':String(idx)
 $('bankSource').onchange()
}
$('bankSource').onchange=()=>{$('pdfLabel').hidden=$('bankSource').value!==''}
function splitPages(name,text){
 return text.split('\f').map((page,i)=>({text:page,source:name+' · p. '+(i+1)}))
}
const stopWords=new Set(('the this that with from about other their there these those which where when while between during being have been has had will would could should may can must are were was not also such than into over under after before more most only many some both each different using used often known called through because however within without first second important example examples following page chapter introduction section figure table book answer questions provide describes includes include contains found made takes place plays role helps make makes like help allow allows very they them your what then here how why and but for its our his her').split(' '))
const fold=s=>s.toLowerCase().normalize('NFKC').replace(/\s+/g,' ').trim().replace(/[.!?]+$/,'')
const calendars=[
 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split(' '),
 'January February March April May June July August September October November December'.split(' ')
]
const calendarFor=word=>calendars.find(group=>group.includes(word))
const sample=a=>{
 const result=[...a]
 for(let i=result.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1))
  ;[result[i],result[j]]=[result[j],result[i]]
 }
 return result
}
function makeQuestions(parts,kind,limit){
 const seen=new Set(),facts=[],freq=new Map()
 const splitter=new Intl.Segmenter('en',{granularity:'sentence'})
 for(const part of parts){
  for(const {segment} of splitter.segment(part.text)){
   const text=segment.replace(/\s+/g,' ').trim()
   if(text.length<18||text.length>360||text.endsWith('?')||seen.has(fold(text)))continue
   const tokens=Array.from(text.matchAll(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu))
   if(tokens.length<4)continue
   const words=tokens.filter(([w])=>calendarFor(w)||(!stopWords.has(fold(w))&&(w.length>=4||/^(?:[A-Z]{2,}|\d{2,})$/.test(w))))
   if(!words.length)continue
   seen.add(fold(text))
   for(const [word] of words)freq.set(fold(word),(freq.get(fold(word))||0)+1)
   const def=text.match(/^([\p{L}][\p{L}\p{N} -]{1,55}?) (is|are|means|refers to|describes|stands for) (.{6,})$/iu)
   facts.push({text,words,def,source:part.source})
  }
 }
 const pool=new Map()
 for(const fact of facts){
  const score=([w])=>Math.min(freq.get(fold(w)),6)+Math.min(w.length,12)/5+(/^[A-Z]{2,}$/.test(w)?2:0)+(calendarFor(w)?10:0)
  fact.words.sort((a,b)=>score(b)-score(a))
  for(const [word] of fact.words)pool.set(fold(word),word)
 }
 const termPool=[...pool.values()],chosen=[],used=new Set()
 // Take one fact from each page before selecting more from the same page.
 const buckets=new Map()
 for(const fact of facts){
  if(!buckets.has(fact.source))buckets.set(fact.source,[])
  buckets.get(fact.source).push(fact)
 }
 const ordered=[]
 for(const bucket of buckets.values())bucket.sort((a,b)=>Number(!!b.def)-Number(!!a.def))
 for(let i=0;ordered.length<facts.length;i++)for(const bucket of buckets.values())if(bucket[i])ordered.push(bucket[i])
 for(const {text,words,source,def} of ordered){
  if(chosen.length>=limit)break
  const mode=kind==='mixed'?['short','blank','choice'][chosen.length%3]:kind
  const base={source,text,options:[]}
  if(mode==='short'&&def&&!/^(it|this|there|they|these|that|he|she)\b/i.test(def[1])){
   const [_,term,verb,meaning]=def
   const prompt=verb==='is'||verb==='are'?'What '+verb+' '+term+'?':'What does '+term+' '+({'means':'mean','refers to':'refer to','describes':'describe','stands for':'stand for'}[verb.toLowerCase()]||'mean')+'?'
   chosen.push({...base,prompt,answer:meaning,type:'Short answer',manual:true})
   continue
  }
  const viable=words.filter(([w])=>fold(text).split(fold(w)).length===2)
  const token=viable.find(([w])=>!used.has(fold(w)))||viable[0]
  if(!token)continue
  const answer=token[0],stem=text.slice(0,token.index)+'_____'+text.slice(token.index+answer.length)
  used.add(fold(answer))
  if(mode==='short'){
   chosen.push({...base,type:'Short answer',prompt:'Which term completes this statement? '+stem,answer})
   continue
  }
  if(mode==='choice'){
   const candidates=calendarFor(answer)||termPool
   const choices=sample(candidates.filter(w=>!fold(text).includes(fold(w))&&/^\d/.test(w)===/^\d/.test(answer))).slice(0,3)
   if(choices.length===3){
    chosen.push({...base,type:'Multiple choice',prompt:stem,answer,options:sample([...choices,answer])})
    continue
   }
   if(kind==='choice')continue
  }
  chosen.push({...base,type:'Fill in the blank',prompt:stem,answer})
 }
 return chosen
}

function generate(name,parts){
 const count=Number($('bankCount').value)
 const set=makeQuestions(parts,$('bankType').value,count)
 if(!set.length)throw Error('No suitable questions found. Try more complete sentences or choose mixed practice.')
 practice=set
 $('notice').textContent=''
 setTitle=name
 $('bankInfo').textContent=set.length+' questions generated.'+(set.length<count?' The source supports fewer distinct questions than requested.':'')
 renderPractice()
}
function clearBank(){
 practice=[]
 bankSources=[]
 $('bankForm').reset()
 $('bankSource').replaceChildren(new Option('Upload a PDF',''))
 $('pdfLabel').hidden=false
 $('setName').textContent='Practice set'
 $('bankScore').textContent='0 questions'
 $('questionList').textContent='Choose a PDF or an indexed document.'
 $('answerKey').replaceChildren()
 $('bankControls').hidden=$('gradeTools').hidden=true
 $('bankInfo').textContent=''
}
$('fromStudy').onclick=()=>task(()=>{
 const text=$('body').value,name=$('title').value.trim()||'Study text'
 tab('bank')
 if(text.trim()){
  bankSources.unshift({name,parts:splitPages(name,text)})
  $('bankSource').replaceChildren(new Option('Upload a PDF',''),...bankSources.map((s,i)=>new Option(s.name,String(i))))
 }else if(!bankSources.length){$('bankInfo').textContent='Choose a PDF to start.';return}
 $('bankSource').value='0'
 $('bankSource').onchange()
 generate(bankSources[0].name,bankSources[0].parts)
})
form('bankForm',async()=>{
 const info=$('bankInfo')
 try{
  const id=$('bankSource').value
  if(id!==''){
   const doc=bankSources[Number(id)]
   generate(doc.name,doc.parts)
   return
  }
  const file=$('bankFile').files[0]
  if(!file||!file.name.toLowerCase().endsWith('.pdf'))throw Error('Select a PDF first.')
  if(file.size>8*1024*1024)throw Error('Choose a PDF up to 8 MB.')
  const text=await readPDF(file,info,250000)
  generate(file.name,splitPages(file.name,text))
 }catch(e){info.textContent=e.message}
})

function renderPractice(){
 $('setName').textContent=setTitle
 $('bankScore').textContent=practice.length+' questions'
 $('bankControls').hidden=$('gradeTools').hidden=false
 $('gradeText').textContent=''
 $('questionList').replaceChildren()
 $('answerKey').replaceChildren(el('h2','Answer key'))
 practice.forEach((q,i)=>{
  const card=el('article','','practiceItem'),heading=el('h3',(i+1)+'. '+q.prompt)
  card.append(el('small',q.type+' · '+q.source),heading)
  if(q.options.length){
   for(const option of q.options){
    const label=el('label',''),input=el('input','')
    input.type='radio'
    input.name='choice'+i
    input.value=option
    label.append(input,document.createTextNode(option))
    card.append(label)
   }
  }else{
   const input=el(q.manual?'textarea':'input','')
   input.placeholder='Your answer'
   input.setAttribute('aria-label','Answer '+(i+1))
   input.maxLength=1500
   card.append(input)
  }
  const feedback=el('div','','feedback')
  feedback.hidden=true
  card.append(feedback)
  $('questionList').append(card)
  $('answerKey').append(el('p',(i+1)+'. '+q.answer+' · '+q.source))
 })
}
$('grade').onclick=()=>{
 let correct=0,manual=0
 practice.forEach((q,i)=>{
  const card=$('questionList').children[i]
  const value=card.querySelector('input:checked,input:not([type=radio]),textarea')?.value||''
  const hit=fold(value)===fold(q.answer)
  if(q.manual)manual++
  else if(hit)correct++
  const feedback=card.querySelector('.feedback')
  feedback.hidden=false
  feedback.replaceChildren(el('strong',(q.manual?'Compare your answer':hit?'Correct':value?'Review':'Unanswered')+' · '+q.answer),el('p',q.text))
 })
 const result=correct+' / '+(practice.length-manual)+' correct'
 $('bankScore').textContent=manual===practice.length?'Self-review':result
 $('gradeText').textContent=manual===practice.length?'Compare each response with the source.':result+(manual?' · '+manual+' to self-review':'')
}
$('retry').onclick=renderPractice
$('questionList').oninput=()=>{
 $('bankScore').textContent=practice.length+' questions'
 $('gradeText').textContent=''
 for(const row of $('questionList').querySelectorAll('.feedback'))row.hidden=true
}
$('bankPrint').onclick=()=>window.print()
$('bankExport').onclick=()=>{
 const lines=['# '+setTitle,'']
 practice.forEach((q,i)=>{
  lines.push((i+1)+'. '+q.prompt,...q.options.map((o,j)=>'   '+String.fromCharCode(65+j)+') '+o),'')
 })
 lines.push('## Answer key','',...practice.map((q,i)=>(i+1)+'. '+q.answer+' — '+q.source))
 download('question-bank.md',lines.join('\n'),'text/markdown')
}
