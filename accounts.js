// Firebase authenticates the Google account. Supabase owns the durable workspace.
let googleClient
async function loadGoogle(){
 const sdk='https://www.gstatic.com/firebasejs/12.7.0/'
 const [{initializeApp},auth]=await Promise.all([import(sdk+'firebase-app.js'),import(sdk+'firebase-auth.js')])
 const client=auth.initializeAuth(initializeApp(conf.firebase),{
   persistence:auth.inMemoryPersistence,popupRedirectResolver:auth.browserPopupRedirectResolver
 })
 if(location.hostname==='127.0.0.1' && conf.firebase.projectId==='demo-vectordb' && conf.url===location.origin+'/test-auth'){
  auth.connectAuthEmulator(client,'http://127.0.0.1:9099')
 }
 const provider=new auth.GoogleAuthProvider()
 provider.setCustomParameters({prompt:'select_account'})
 return {auth,client,provider}
}
function setupAccounts(){
 const hasWorkspace=Boolean(conf.url&&conf.key)
 const hasFirebase=conf.firebase&&['apiKey','appId','projectId','authDomain'].every(k=>conf.firebase[k])
 $('google').disabled=true
 $('google').setAttribute('aria-describedby','googleState')
 if(!hasWorkspace||!hasFirebase){
  $('googleState').textContent=hasWorkspace
   ? 'Google sign-in is unavailable until Firebase is connected. You can sign in with email below.'
   : 'Account sign-in is unavailable on this server. You can continue as a guest.'
  for(const input of $('auth').elements)input.disabled=!hasWorkspace
  return
 }
 if(conf.firebase.projectId!=='demo-vectordb'){
  $('googleState').textContent='Checking Google sign-in…'
  cloud('/auth/v1/settings').then(settings=>{
   if(settings.external?.google)prepareGoogle()
   else $('googleState').textContent='Google sign-in is disabled in Supabase. You can sign in with email below.'
  }).catch(()=>{$('googleState').textContent='Unable to check sign-in settings. Check your connection and reload.'})
  return
 }
 prepareGoogle()
}
function prepareGoogle(){
 $('googleState').textContent='Loading Google sign-in…'
 loadGoogle().then(result=>{
  googleClient=result
  $('google').disabled=false
  $('googleState').textContent=''
 }).catch(()=>{$('googleState').textContent='Could not load Firebase. Check the network and reload.'})
}

async function openWorkspace(session){
 if(!session.access_token)throw Error('Sign-in did not return an active session.')
 const old=sid
 user=session
 try{
  const [row]=await cloud('/rest/v1/workspaces?select=content,version')
  if(row){
   if((chunks.length||notes.length)&&!confirm('Replace temporary notes and passages with the saved workspace? Cancel to keep working as a guest.')){
    user=null
    return
   }
   await restore(row.content.chunks||[])
   clearBank()
   version=row.version
   historyList=row.content.history||[]
   notes=row.content.notes||[]
  }else await save()
 }catch(e){user=null;sid=old;throw e}
 $('auth').reset()
 $('login').close()
 $('account').textContent='Sign out'
 $('identity').textContent=user.user?.email||'Signed in'
 renderDocs()
 renderNotes()
 tab('docs')
}
$('google').onclick=()=>task(async()=>{
 if(!googleClient)return
 const {auth,client,provider}=googleClient
 $('authMsg').textContent='Complete sign-in in the Google window.'
 try{
  // Launch directly inside the click handler to preserve browser user activation.
  const result=await auth.signInWithPopup(client,provider)
  const credential=auth.GoogleAuthProvider.credentialFromResult(result)
  if(!credential?.idToken)throw Error('Google did not return an identity token. Please retry.')
  await ensureIndex()
  const session=await cloud('/auth/v1/token?grant_type=id_token','POST',{
    provider:'google',id_token:credential.idToken,access_token:credential.accessToken
  })
  $('authMsg').textContent=''
  await openWorkspace(session)
 }catch(e){
  const messages={
    'auth/popup-blocked':'Allow popups for this site and try again.',
    'auth/popup-closed-by-user':'Sign-in cancelled. Your guest work is unchanged.',
    'auth/unauthorized-domain':'This domain is not authorized for Firebase sign-in.',
    'auth/operation-not-allowed':'The Google provider is disabled in Firebase.'
  }
  throw Error(messages[e.code]||'Google sign-in failed. Check provider settings or use email.')
 }finally{await auth.signOut(client)}
})
$('account').onclick=()=>task(async()=>{
 if(!user){$('authMsg').textContent='';$('login').showModal();return}
 try{await Promise.allSettled([api('/reset',{}),cloud('/auth/v1/logout?scope=local','POST')])}
 finally{location.reload()}
})
$('close').onclick=()=>$('login').close()
form('auth',async mode=>{
 if(!conf?.url)throw Error('Accounts are unavailable on this server')
 await ensureIndex()
 const endpoint=mode==='register'?'signup':'token?grant_type=password'
 const session=await cloud('/auth/v1/'+endpoint,'POST',{email:$('email').value,password:$('password').value})
 if(!session.access_token){$('authMsg').textContent='Check your email to confirm, then return here to sign in.';return}
 await openWorkspace(session)
})
