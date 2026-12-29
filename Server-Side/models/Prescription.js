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

    medicines: [
      {
        name: String,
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
