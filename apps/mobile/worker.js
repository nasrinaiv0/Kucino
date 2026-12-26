const version=CACHE_KEY
const files=PRECACHE
const later=KEEP_ON_USE
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(version).then(cache=>cache.addAll(files)))
})
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('kucino-shell-')&&key!==version)await caches.delete(key)
  await self.clients.claim()
 })())
})
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url)
 const kept=later.includes(url.pathname)
 if(url.origin!==self.location.origin||event.request.method!=='GET'||!(kept||files.includes(url.pathname)))return
 event.respondWith((async()=>{
  const stored=await caches.open(version)
  if(kept){
   const held=await stored.match(url.pathname)
   if(held)return held
   const fresh=await fetch(event.request)
   if(fresh.ok)await stored.put(url.pathname,fresh.clone())
   return fresh
  }
  if(url.pathname==='/'){
   try{return await fetch(event.request)}
   catch{return await stored.match('/')||Response.error()}
  }
  return await stored.match(url.pathname)||fetch(event.request)
 })())
})
