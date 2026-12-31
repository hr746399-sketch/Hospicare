import mongoose from "mongoose";

const prescriptionSchema = new mongoose.Schema(
  {
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
      required: true,
    },

    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
    },

    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
    },

    header: {type: new mongoose.Schema({
      hospital:String,address:String,phone:String,doctor:String,qualification:String,
      registration:String,patient:String,age:Number,gender:String,visitDate:String
    },{_id:false}),default:undefined},
    diagnosis:String,tests:String,followUp:String,
    medicines: [
      {
        name: String,
        strength:String,form:String,frequency:String,instructions:String,
        dosage: String,
        duration: String,
      },
    ],

    notes: {
      type: String,
    },
  },
  {
    timestamps: true,
  },
);

export default mongoose.model("Prescription", prescriptionSchema);
