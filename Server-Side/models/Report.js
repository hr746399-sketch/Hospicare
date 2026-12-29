import mongoose from "mongoose";

const reportSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
    },

    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
    },

    labId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lab",
      required: true,
    },

    reportName: {
      type: String,
      required: true,
    },

    reportFile: {
      type: String,
      required: true,
    },

    remarks: String,
  },
  {
    timestamps: true,
  },
);

export default mongoose.model("Report", reportSchema);
