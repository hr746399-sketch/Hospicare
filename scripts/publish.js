import {cp,rm,access} from 'node:fs/promises'
await rm('publish',{recursive:true,force:true})
await cp('Client-Side/dist','publish',{recursive:true})
await cp('AdminDashboard/dist','publish/admin',{recursive:true})
await cp('ProviderDashboard/dist','publish/provider',{recursive:true})
for(const f of ['publish/provider/index.html','publish/index.html','publish/admin/index.html'])await access(f)

// Reject a deployment that accidentally includes staff entry points in the patient UI.
const {readdir,readFile} = await import("node:fs/promises")
for(const name of await readdir("publish/assets")){
  if(!name.endsWith(".js"))continue
  const bundle = await readFile("publish/assets/"+name,"utf8")
  for(const marker of ["/provider/", "Provider sign in", "Provider registration", "Join as provider", "Provider portal", "Register as a doctor", "Update listing photo", "List an NGO"]){
    if(bundle.includes(marker))throw Error("Unexpected staff control in the patient build: "+marker)
  }
}
