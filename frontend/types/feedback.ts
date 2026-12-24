export type FeedbackCategory = "GENERAL" | "BUG" | "FEATURE_REQUEST" | "UI_UX";

export type FeedbackSubmissionInput = {
  rating: number;
  category: FeedbackCategory;
  comments?: string;
};

export type FeedbackSubmissionResult = {
  id: string;
  rating: number;
  category: FeedbackCategory;
  comments: string | null;
  workspaceType: "PERSONAL" | "ORGANIZATION";
  createdAt: string | null;
};

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  GENERAL: "General",
  BUG: "Bug",
  FEATURE_REQUEST: "Feature Request",
  UI_UX: "UI/UX",
};
