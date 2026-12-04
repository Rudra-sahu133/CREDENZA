import { getApiBaseUrl } from "@/services/auth";
import type { WorkspaceContext, WorkspaceListResponse } from "@/types/workspace";

const STALE_OR_SELECTION_CODES = new Set([
  "ACTIVE_WORKSPACE_REQUIRED",
  "WORKSPACE_CONTEXT_STALE",
  "WORKSPACE_CONTEXT_INVALID",
  "ORGANIZATION_WORKSPACE_REQUIRED",
  "WORKSPACE_ACCESS_DENIED",
  "WORKSPACE_NOT_FOUND",
]);

export class WorkspaceApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "WorkspaceApiError";
  }
}

export function isStaleWorkspaceError(cause: unknown): cause is WorkspaceApiError {
  return cause instanceof WorkspaceApiError
    && (cause.status === 409 || STALE_OR_SELECTION_CODES.has(cause.code ?? ""));
}

async function readWorkspaceResponse<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new WorkspaceApiError(
      payload.error || "Workspace request failed.",
      response.status,
      payload.code,
    );
  }
  return payload as T;
}

export async function fetchWorkspaces(): Promise<WorkspaceListResponse> {
  const response = await fetch(`${getApiBaseUrl()}/api/workspaces`, {
    credentials: "include",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  return readWorkspaceResponse<WorkspaceListResponse>(response);
}

export async function fetchCurrentWorkspace(): Promise<WorkspaceContext> {
  const response = await fetch(`${getApiBaseUrl()}/api/workspaces/current`, {
    credentials: "include",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  return readWorkspaceResponse<WorkspaceContext>(response);
}

export async function ensurePersonalWorkspace(): Promise<WorkspaceContext> {
  const response = await fetch(`${getApiBaseUrl()}/api/workspaces/personal/ensure`, {
    method: "POST",
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  return readWorkspaceResponse<WorkspaceContext>(response);
}

export async function switchActiveWorkspace(workspaceId: string): Promise<WorkspaceContext> {
  const response = await fetch(`${getApiBaseUrl()}/api/workspaces/active`, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ workspaceId }),
  });
  return readWorkspaceResponse<WorkspaceContext>(response);
}
