import mongoose from "mongoose";
const File = mongoose.model("StoredAsset",new mongoose.Schema({
  _id:String, bytes:{type:Buffer, required:true}
},{timestamps:true}))
export async function saveFile(name,bytes){
 if(bytes.length>4*1024*1024)throw Error("Oversized file")
 await File.create({_id:name,bytes})
}
export async function removeFile(name){await File.deleteOne({_id:name})}
export async function sendFile(res,name,download){
 const file=await File.findById(name)
 if(!file)return res.status(404).json({error:"File unavailable"})
 if(download)res.attachment(download)
 else res.type("image/webp")
 return res.send(file.bytes)
}
