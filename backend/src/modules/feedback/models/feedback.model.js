import mongoose from "mongoose";

export const FEEDBACK_CATEGORIES = ["GENERAL", "BUG", "FEATURE_REQUEST", "UI_UX"];

const feedbackSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    immutable: true,
  },
  workspace: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Workspace",
    required: true,
    immutable: true,
  },
  workspaceType: {
    type: String,
    enum: ["PERSONAL", "ORGANIZATION"],
    required: true,
    immutable: true,
  },
  organization: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Organization",
    default: null,
    immutable: true,
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5,
    validate: {
      validator: Number.isInteger,
      message: "Rating must be a whole number between 1 and 5.",
    },
  },
  category: {
    type: String,
    enum: FEEDBACK_CATEGORIES,
    required: true,
  },
  comments: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: null,
  },
}, { timestamps: true });

feedbackSchema.index({ workspace: 1, createdAt: -1 }, { name: "idx_feedback_workspace_created" });
feedbackSchema.index({ category: 1, rating: 1, createdAt: -1 }, { name: "idx_feedback_category_rating_created" });

const Feedback = mongoose.models.Feedback || mongoose.model("Feedback", feedbackSchema);
export default Feedback;
