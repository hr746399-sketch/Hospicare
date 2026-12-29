import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: String,
    email: { type: String, required: true, unique: true },
    phone: { type: String, required: true },
    password: { type: String, required: true },
    profilePic: {
      type: String,
      default: "",
    },
    role: { type: String, default: "user" },

    isVerified: { type: Boolean, default: false },

    otp: String,
    otpExpires: Date,
    resetOTP: String,
    resetOTPExpires: Date,
    phoneOTP: String,
    phoneOTPExpire: Date,
    isPhoneVerified: {
      type: Boolean,
      default: false,
    },
  },

  { timestamps: true },
);

export default mongoose.model("User", userSchema);
