export function requireAuthenticatedUser(userModel) {
  return async function authenticatedUser(req, res, next) {
    try {
      const userId = req.session?.userId;
      if (typeof userId !== "string" || !userId) {
        return res.status(401).json({ error: "Authentication required" });
      }

      const user = await userModel.findById(userId);
      if (!user) return res.status(401).json({ error: "Authentication required" });

      req.authenticatedUser = user;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
