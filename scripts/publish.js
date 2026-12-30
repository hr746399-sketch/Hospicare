import {cp,rm,access} from 'node:fs/promises'
await rm('publish',{recursive:true,force:true})
await cp('Client-Side/dist','publish',{recursive:true})
await cp('AdminDashboard/dist','publish/admin',{recursive:true})
await cp('ProviderDashboard/dist','publish/provider',{recursive:true})
for(const f of ['publish/provider/index.html','publish/index.html','publish/admin/index.html'])await access(f)
