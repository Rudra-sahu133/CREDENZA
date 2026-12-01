import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  googleId: {
    type: String,
    required: true,
    trim: true,
    immutable: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 320,
    match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  },
  picture: {
    type: String,
    default: null,
    maxlength: 2048,
  },
  emailVerified: {
    type: Boolean,
    required: true,
    default: false,
  },
}, { timestamps: true });

userSchema.index({ googleId: 1 }, { unique: true, name: "uniq_user_google_id" });
userSchema.index({ email: 1 }, { unique: true, name: "uniq_user_email" });

const User = mongoose.models.User || mongoose.model("User", userSchema);

export default User;
