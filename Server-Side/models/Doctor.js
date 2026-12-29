import mongoose from "mongoose";

const doctorSchema = new mongoose.Schema(
  {
    // Basic Details

    name: {
      type: String,
      required: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
    },

    password: {
      type: String,
      required: true,
    },

    phone: {
      type: String,
      required: true,
    },

    speciality: {
      type: String,
      required: true,
    },

    experience: {
      type: Number,
      default: 0,
    },

    consultationFee: {
      type: Number,
      required: true,
    },

    doctorImage: {
      type: String,
      default: "",
    },

    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
    },

    // Complete Profile

    qualification: {
      type: String,
      default: "",
    },

    about: {
      type: String,
      default: "",
    },

    gender: {
      type: String,
      enum: ["", "Male", "Female", "Other"],
      default: undefined,
    },

    dateOfBirth: {
      type: Date,
    },

    address: {
      type: String,
      default: "",
    },

    city: {
      type: String,
      default: "",
    },

    state: {
      type: String,
      default: "",
    },

    languages: [
      {
        type: String,
      },
    ],

    // Verification

    medicalRegistrationNumber: {
      type: String,
      default: "",
    },

    registrationCertificate: {
      type: String,
      default: "",
    },

    degreeCertificate: {
      type: String,
      default: "",
    },

    governmentId: {
      type: String,
      default: "",
    },

    verificationStatus: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending",
    },

    rejectionReason: {
      type: String,
      default: "",
    },

    profileCompleted: {
      type: Boolean,
      default: false,
    },

    // Availability

    availableSlots: [
      {
        day: String,

        startTime: String,

        endTime: String,
      },
    ],

    // Rating

    averageRating: {
      type: Number,
      default: 0,
    },

    totalReviews: {
      type: Number,
      default: 0,
    },
    resetOTP: {
      type: String,
      default: "",
    },
    resetOTPExpiry: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

export default mongoose.model("Doctor", doctorSchema);
