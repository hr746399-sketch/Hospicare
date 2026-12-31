import multer from "multer";
import { accounts } from "./data.js";
import { storePhoto, photoPattern } from "./extras.js";
import { removeFile, sendFile } from "./files.js";

const roles = ["hospital", "lab", "ngo", "doctor"];
const max = 12;
const live = {reviewPassed:true, approvalStatus:"Approved", disabled:{$ne:true}};
function approved(role) {
  return role === "doctor" ? {reviewPassed:true,verificationStatus:"Approved",hospitalConfirmed:true,disabled:{$ne:true}} : live;
}
const upload = multer({limits:{fileSize:4*1024*1024,files:1}}).single("file");

export function gallery(api, {gate,check}) {
  api.post("/gallery",gate(...roles),upload,async(req,res)=>{
    let file;
    try {
      file = await storePhoto(req.file.buffer);
    } catch {
      check(false,"Choose a valid JPG, PNG or WebP up to 4 MB and 20 megapixels.",400);
    }
    // Enforce the limit in the same operation that appends the photo.
    const result = await accounts[req.role].updateOne(
      {_id:req.user.id,...approved(req.role),["gallery."+(max-1)]:{$exists:false}},
      {$push:{gallery:file}}
    );
    if (!result.modifiedCount) {
      await removeFile(file);
      check(false,"Gallery unavailable or full. The limit is 12 photos.",409);
    }
    res.status(201).json({file});
  });
  api.delete("/gallery/:file",gate(...roles),async(req,res)=>{
    const {file} = req.params;
    check(photoPattern.test(file),"Invalid file.",400);
    const result = await accounts[req.role].updateOne(
      {_id:req.user.id,gallery:file},{$pull:{gallery:file}}
    );
    check(result.modifiedCount,"Photo not found.",404);
    await removeFile(file);
    res.json({ok:true});
  });
  api.get("/gallery/:role/:id/:file",async(req,res)=>{
    const {role,id,file} = req.params;
    if(role==="doctor"){
      const d=await accounts.doctor.findById(id,"hospitalId");
      check(d && await accounts.hospital.exists({_id:d.hospitalId,...live}),"Photo not found.",404);
    }
    check(roles.includes(role) && photoPattern.test(file) &&
      await accounts[role].exists({_id:id,...approved(role),gallery:file}),"Photo not found.",404);
    await sendFile(res,file);
  });
}
