// Uses the Firebase Auth emulator. The Supabase exchange and workspace are test doubles.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const base='http://127.0.0.1:18810'
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
  const p=await b.newPage()
  p.setDefaultTimeout(10000)
  let exchanged=false
  p.on('pageerror',e=>console.error(e.message))
  p.on('requestfailed',r=>console.error(new URL(r.url()).pathname,r.failure()?.errorText))
  await p.route(base+'/status',async route=>{
   const status=await (await route.fetch()).json()
   await route.fulfill({json:{...status,url:base+'/test-auth',key:'test-only',firebase:{
     projectId:'demo-vectordb',authDomain:'demo-vectordb.firebaseapp.com',appId:'demo-app',apiKey:'demo-key'
   }}})
  })
  await p.route(base+'/test-auth/**',async route=>{
   const req=route.request()
   const url=new URL(req.url())
   if(url.pathname.endsWith('/token')){
    const body=req.postDataJSON()
    assert.equal(body.provider,'google')
    assert.equal(url.searchParams.get('grant_type'),'id_token')
    assert.ok(body.id_token)
    exchanged=true
    return route.fulfill({json:{access_token:'stub',user:{email:'local@example.test'}}})
   }
   assert.equal(req.headers().authorization,'Bearer stub')
   await route.fulfill({json:[{version:'test',content:{chunks:[],notes:[{topic:'Demo',body:'Example'}]}}]})
  })
  await p.goto(base)
  await p.click('#account')
  await p.waitForSelector('#google:enabled')
  const [popup]=await Promise.all([p.waitForEvent('popup'),p.click('#google')])
  await popup.waitForLoadState()
  console.log(await popup.locator('body').innerText())
  await popup.getByText(/Add new account/i).click()
  await popup.getByText(/Auto-generate user information/i).click()
  await popup.getByRole('button',{name:/sign in/i}).click()
  await p.waitForSelector('#login',{state:'hidden'})
  assert.ok(exchanged)
  await p.click('#notesTab')
  assert.match(await p.innerText('#noteList'),/Example/)
  console.log('Firebase emulator and test workspace restore passed')
 }finally{await b.close()}
})()
