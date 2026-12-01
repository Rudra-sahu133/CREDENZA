"use client";

import { useCallback, useEffect, useState } from "react";
import { AuthApiError, fetchCurrentUser, logout } from "@/services/auth";
import type { AuthStatus, AuthUser } from "@/types/auth";

export function useAuth() {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      const currentUser = await fetchCurrentUser();
      setUser(currentUser);
      setStatus(currentUser ? "authenticated" : "unauthenticated");
    } catch (cause) {
      setUser(null);
      setStatus("error");
      setError(cause instanceof AuthApiError ? cause.message : "The authentication service could not be reached.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchCurrentUser().then((currentUser) => {
      if (!active) return;
      setUser(currentUser);
      setStatus(currentUser ? "authenticated" : "unauthenticated");
    }).catch((cause: unknown) => {
      if (!active) return;
      setUser(null);
      setStatus("error");
      setError(cause instanceof AuthApiError ? cause.message : "The authentication service could not be reached.");
    });
    return () => { active = false; };
  }, []);

  const signOut = useCallback(async () => {
    await logout();
    setUser(null);
    setStatus("unauthenticated");
    setError(null);
  }, []);

  return { status, user, error, refresh, signOut };
}
