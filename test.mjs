import assert from 'node:assert/strict'
const base=process.argv[2]||'http://localhost:18765'
const guest=crypto.randomUUID()
async function api(route,data,method=data?'POST':'GET',id=guest,status=200){
 const r=await fetch(base+route,{method,headers:{'X-Session':id,'Content-Type':'application/json'},body:JSON.stringify(data)})
 assert.equal(r.status,status,route)
 return r.json()
}
const seeds=await api('/items')
assert.equal(seeds.length,55)
assert.equal(new Set(seeds.map(i=>i.category)).size,11)
for(const category of new Set(seeds.map(i=>i.category))){
 const group=seeds.filter(i=>i.category===category)
 assert.equal(group.length,5)
 const hits=(await api('/search?v='+group[0].embedding)).results
 assert.equal(hits.length,5)
 assert.ok(hits.every(i=>i.category===category),category)
}
let v=Array(16).fill(0)
let {id}=await api('/insert',{metadata:'Example',category:'math',embedding:v})
let recall=[]
for(const metric of ['cosine','euclidean','manhattan']){
 for(const q of [v,...(await api('/items')).slice(0,5).map(i=>i.embedding)]){
 const search=async algo=>(await api('/search?v='+q+'&metric='+metric+'&algo='+algo)).results.map(i=>i.id)
 const exact=await search('bruteforce')
 assert.deepEqual(await search('kdtree'),exact)
 recall.push((await search('hnsw')).filter(id=>exact.includes(id)).length/5)
 }
}
console.log('Mean recall',recall.reduce((a,b)=>a+b)/recall.length)
assert.equal((await api('/benchmark?v='+v)).itemCount,seeds.length+1)
assert.ok((await api('/delete/'+id,undefined,'DELETE')).ok)
await api('/search?v=1,2',undefined,'GET',guest,400)
const result=await api('/doc/insert',{title:'Policy',text:'Our refund period is thirty days. The cafeteria sells hot chocolate.'})
const question='How long do I have to get a refund?'
const answer=await api('/doc/ask',{question})
console.log(answer)
assert.match(answer.answer,/thirty/)
const other=crypto.randomUUID()
assert.deepEqual(await api('/doc/list',undefined,'GET',other),[])
assert.equal((await api('/doc/delete/'+result.ids[0],undefined,'DELETE',other)).ok,false)
assert.equal((await api('/doc/search',{question})).contexts[0].id,result.ids[0])
await api('/doc/delete/'+result.ids[0],undefined,'DELETE')
assert.equal((await api('/doc/list')).length,1)
await api('/reset',{})
const report=await api('/benchmark?v='+v)
assert.equal(report.report.bruteforce.recall,1)
assert.equal(report.report.kdtree.samples,15)
await api('/dataset/import',{items:[seeds[0],{...seeds[1],embedding:[1]}]},'POST',guest,400)
assert.equal((await api('/items')).length,seeds.length)
await api('/dataset/import',{items:seeds.slice(0,3)})
assert.equal((await api('/items')).length,3)
assert.equal((await api('/items',undefined,'GET',other)).length,seeds.length)
await api('/dataset/reset',{})
assert.equal((await api('/items')).length,seeds.length)
await api('/doc/insert',{title:'Guide',text:'The lab is open on Fridays.\fThe lesson covers planetary orbits.'})
const scoped=await api('/doc/search',{question:'What does the lesson cover?',source:'Guide · p. 2'})
assert.equal(scoped.contexts.length,1)
assert.match(scoped.contexts[0].text,/planetary/)
await api('/reset',{})
console.log('Passed')
