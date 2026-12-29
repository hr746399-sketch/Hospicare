import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const labSchema = new mongoose.Schema(
  {
    labName: {
      type: String,
      required: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
    },

    phoneNumber: {
      type: String,
      required: true,
    },

    password: {
      type: String,
      required: true,
    },

    profileCompleted: {
      type: Boolean,
      default: false,
    },

    resetOTP: {
      type: String,
      default: "",
    },
    resetOTPExpiry: {
      type: Date,
      default: null,
    },
    approvalStatus: {
      type: String,
      enum: ["Pending", "Approved", "Blocked"],
      default: "Pending",
    },

    // Complete Profile Fields

    labType: String,

    registrationNumber: String,

    contactPerson: String,

    address: String,

    city: String,

    state: String,

    website: String,

    servicesOffered: [String],

    testsAvailable: [String],

    labImage: String,
  },
  {
    timestamps: true,
  },
);

labSchema.pre("save", async function () {
  if (!this.isModified("password")) {
    return;
  }

  this.password = await bcrypt.hash(this.password, 10);
});

export default mongoose.model("Lab", labSchema);
