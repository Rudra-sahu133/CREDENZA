export type AuthUser = {
  id: string;
  name: string;
  email: string;
  picture: string | null;
  emailVerified: boolean;
};

export type AuthStatus = "loading" | "unauthenticated" | "authenticated" | "error";
