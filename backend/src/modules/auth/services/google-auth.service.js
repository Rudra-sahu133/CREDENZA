import { AppError } from "../../../utils/app-error.js";

export function createGoogleAuthService(userModel) {
  return {
    async findOrCreateUser(identity) {
      try {
        const { googleId, ...profile } = identity;
        const result = await userModel.findOneAndUpdate(
          { googleId },
          { $set: profile },
          { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, includeResultMetadata: true },
        );
        if (result && typeof result === "object" && "value" in result) {
          return {
            user: result.value,
            isNewUser: result.lastErrorObject?.updatedExisting === false,
          };
        }
        return { user: result, isNewUser: false };
      } catch (error) {
        if (error?.code === 11000) {
          const existingGoogleUser = await userModel.findOne({ googleId: identity.googleId });
          if (existingGoogleUser) return { user: existingGoogleUser, isNewUser: false };
          throw new AppError(409, "This Google identity cannot be linked to an existing account.");
        }
        throw error;
      }
    },
  };
}
