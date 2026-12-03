import { getApiBaseUrl } from "@/services/auth";
import type { Course, CourseAssignment, CourseAssignmentInput, CourseAssignmentListResponse, CourseInput, CourseListResponse, CourseProfessionalOption, CourseSortField, CourseStatus, AssignmentSortField, AssignmentStatusFilter } from "@/types/course";

export class CourseApiError extends Error { constructor(message: string, public readonly status: number, public readonly code?: string) { super(message); this.name = "CourseApiError"; } }
async function request<T>(root: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${root}${path}`, { ...init, credentials: "include", cache: "no-store", headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers } });
  const payload = await response.json().catch(() => ({})); if (!response.ok) throw new CourseApiError(payload.error || "Course request failed.", response.status, payload.code); return payload as T;
}
export function listCourses(input: { search?: string; category?: string; status?: CourseStatus | "ALL"; page?: number; limit?: number; sortBy?: CourseSortField; sortOrder?: "asc" | "desc" }, signal?: AbortSignal): Promise<CourseListResponse> {
  const query = new URLSearchParams(); for (const [key, value] of Object.entries({ ...input, search: input.search?.trim(), page: input.page ?? 1, limit: input.limit ?? 20, sortBy: input.sortBy ?? "name", sortOrder: input.sortOrder ?? "asc" })) if (value !== undefined && value !== "") query.set(key, String(value)); return request("/api/courses", `?${query}`, { signal });
}
export function getCourse(id: string, signal?: AbortSignal): Promise<{ course: Course }> { return request("/api/courses", `/${encodeURIComponent(id)}`, { signal }); }
export function createCourse(input: CourseInput): Promise<{ course: Course }> { return request("/api/courses", "", { method: "POST", body: JSON.stringify(input) }); }
export function updateCourse(id: string, input: CourseInput): Promise<{ course: Course }> { return request("/api/courses", `/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }); }
export function archiveCourse(id: string): Promise<{ course: Course }> { return request("/api/courses", `/${encodeURIComponent(id)}`, { method: "DELETE" }); }
export function listCourseAssignments(input: { courseId?: string; professionalId?: string; status?: AssignmentStatusFilter; page?: number; limit?: number; sortBy?: AssignmentSortField; sortOrder?: "asc" | "desc" }, signal?: AbortSignal): Promise<CourseAssignmentListResponse> {
  const query = new URLSearchParams(); for (const [key, value] of Object.entries({ ...input, page: input.page ?? 1, limit: input.limit ?? 20, sortBy: input.sortBy ?? "assignedAt", sortOrder: input.sortOrder ?? "desc" })) if (value !== undefined && value !== "") query.set(key, String(value)); return request("/api/course-assignments", `?${query}`, { signal });
}
export function getCourseAssignment(id: string, signal?: AbortSignal): Promise<{ assignment: CourseAssignment }> { return request("/api/course-assignments", `/${encodeURIComponent(id)}`, { signal }); }
export function createCourseAssignment(input: CourseAssignmentInput): Promise<{ assignment: CourseAssignment }> { return request("/api/course-assignments", "", { method: "POST", body: JSON.stringify(input) }); }
export function updateCourseAssignment(id: string, input: CourseAssignmentInput): Promise<{ assignment: CourseAssignment }> { return request("/api/course-assignments", `/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }); }
export function cancelCourseAssignment(id: string): Promise<{ assignment: CourseAssignment }> { return request("/api/course-assignments", `/${encodeURIComponent(id)}`, { method: "DELETE" }); }
export async function listCourseProfessionals(signal?: AbortSignal): Promise<CourseProfessionalOption[]> {
  const response = await fetch(`${getApiBaseUrl()}/api/professionals?status=ALL&limit=100&sortBy=lastName&sortOrder=asc`, { credentials: "include", cache: "no-store", signal, headers: { Accept: "application/json" } }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new CourseApiError(payload.error || "Professional list request failed.", response.status, payload.code); return payload.professionals;
}
