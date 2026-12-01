import { AppError } from "../../../utils/app-error.js";

export function createGoogleAuthService(userModel) {
  return {
    async findOrCreateUser(identity) {
      try {
        const { googleId, ...profile } = identity;
        return await userModel.findOneAndUpdate(
          { googleId },
          { $set: profile },
          { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
        );
      } catch (error) {
        if (error?.code === 11000) {
          const existingGoogleUser = await userModel.findOne({ googleId: identity.googleId });
          if (existingGoogleUser) return existingGoogleUser;
          throw new AppError(409, "This Google identity cannot be linked to an existing account.");
        }
        throw error;
      }
    },
  };
}
