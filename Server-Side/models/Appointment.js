import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
    },

    labId: { type: mongoose.Schema.Types.ObjectId, ref: "Lab" },
    test: String,
    slotKey: String,
    patientKey: String,
    fee: Number,
    paymentMode: {type:String,default:"facility"},
    paidAt: Date, paidVia: String, receivedBy: String,
    checkout: {type:String,select:false},
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
      required: false,
    },

    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      required: false,
    },

    appointmentDate: {
      type: String,
      required: true,
    },

    appointmentTime: {
      type: String,
      required: true,
    },

    consultationType: {
      type: String,
    },

    symptoms: {
      type: String,
    },

    status: {
      type: String,
      enum: ["Pending", "Approved", "Rejected", "Cancelled", "Completed"],
      default: "Pending",
    },
  },
  {
    timestamps: true,
  },
);

appointmentSchema.index({ slotKey: 1 }, { unique: true, sparse: true });
appointmentSchema.index({ patientKey: 1 }, { unique: true, sparse: true });
export default mongoose.model("Appointment", appointmentSchema);
