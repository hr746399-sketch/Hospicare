import mongoose from "mongoose";

const hospitalSchema = new mongoose.Schema(
  {
    hospitalName: { type: String, required: true },
    hospitalType: { type: String, required: true },
    registrationNumber: { type: String, required: true },
    contactPersonName: { type: String, required: true },
    phoneNumber: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    website: { type: String },
    services: { type: String },
    approvalStatus: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending",
    },

    // ✅ NEW FIELD
    hospitalImage: String,
    password: String,
  },
  { timestamps: true },
);

export default mongoose.model("Hospital", hospitalSchema);
