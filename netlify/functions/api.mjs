import serverless from 'serverless-http'
let ready
const unavailable=()=>({statusCode:503,headers:{'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify({error:'Backend unavailable. Check the function settings and MongoDB connection.'})})
async function init(){
 const {app,initialize}=await import('../../Server-Side/app.js')
 await initialize()
 return serverless(app,{binary:['application/pdf','image/*','application/octet-stream']})
}
export async function handler(event,context){
 context.callbackWaitsForEmptyEventLoop=false
 if(!process.env.MONGO_URI || !process.env.SESSION_SECRET || process.env.SESSION_SECRET.length<32)return unavailable()
 process.env.LOCAL_DEMO='no'
 process.env.HC_FUNCTION='yes'
 const headers={...event.headers}
 headers['x-forwarded-proto']='https'
 if(headers['x-nf-client-connection-ip'])headers['x-forwarded-for']=headers['x-nf-client-connection-ip']
 const path=event.path.replace(/^\/\.netlify\/functions\/api(?=\/|$)/,'/api')
 let serve
 try{serve=await(ready??=init())}catch(error){
   ready=null
   console.error('HospiCare initialization failed',error.name,error.code||'Check environment and database')
   return unavailable()
 }
 const requestContext={...event.requestContext,identity:{...event.requestContext?.identity,sourceIp:headers["x-nf-client-connection-ip"]||event.requestContext?.identity?.sourceIp||"127.0.0.1"}}
 return serve({...event,path,headers,requestContext},context)
}
