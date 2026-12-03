export function getSingleQueryString(value, fieldName, { required = true, maxLength = 4096 } = {}) {
  if (value === undefined && !required) return undefined;
  if (typeof value !== "string" || value.length === 0 || value.length > maxLength) {
    const error = new Error(`Invalid OAuth ${fieldName}.`);
    error.status = 400;
    throw error;
  }
  return value;
}

export function getSafePostAuthReturnTo(value) {
  if (value === undefined) return undefined;
  if (value !== "/invitations/accept") {
    const error = new Error("Invalid post-authentication destination.");
    error.status = 400;
    throw error;
  }
  return value;
}

export function assertVerifiedGoogleIdentity(payload, expectedNonce) {
  const email = typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : "";
  const subject = typeof payload?.sub === "string" ? payload.sub.trim() : "";
  const name = typeof payload?.name === "string" ? payload.name.trim() : "";

  if (!subject || !name || !email || payload.email_verified !== true || payload.nonce !== expectedNonce) {
    const error = new Error("Google did not provide a valid verified account identity.");
    error.status = 401;
    throw error;
  }

  return {
    googleId: subject,
    name,
    email,
    picture: typeof payload.picture === "string" ? payload.picture : null,
    emailVerified: true,
  };
}
