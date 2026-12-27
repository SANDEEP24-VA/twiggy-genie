import type {
  EvalTokenPayload,
  LoginPayload,
  ProfileUpdatePayload,
  SessionStatusResponse,
  SignupPayload,
  UserProfile,
} from "@/types/api";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
    if (Array.isArray(body.detail) && body.detail.length > 0) {
      const first = body.detail[0] as { msg?: string; loc?: unknown[] };
      return first.msg ?? "Validation error.";
    }
    if (body.detail && typeof body.detail === "object") {
      return JSON.stringify(body.detail);
    }
  } catch {
    // ignore parse failure
  }
  return `Request failed with status ${res.status}.`;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res));
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const apiClient = {
  login: (payload: LoginPayload) =>
    requestJson<SessionStatusResponse>("/api/session/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  signup: (payload: SignupPayload) =>
    requestJson<SessionStatusResponse>("/api/session/signup", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createEvalSession: (payload: EvalTokenPayload) =>
    requestJson<SessionStatusResponse>("/api/session/eval", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  logout: () =>
    requestJson<SessionStatusResponse>("/api/session/logout", {
      method: "POST",
    }),

  getProfile: () => requestJson<UserProfile>("/api/proxy/me"),

  updateProfile: (payload: ProfileUpdatePayload) =>
    requestJson<UserProfile>("/api/proxy/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
