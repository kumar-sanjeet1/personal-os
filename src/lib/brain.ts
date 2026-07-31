/**
 * Client for the Orbit Brain AI server (Phase 6C). The Anthropic key stays on the
 * server; here we only send context + chat history and receive structured drafts.
 * Configure with VITE_BRAIN_API_URL (+ optional VITE_BRAIN_TOKEN shared secret).
 * When no URL is set, the browser uses the current origin. This lets nginx
 * keep the Brain token server-side while proxying /api/brain/* privately.
 */
import type {
  AssistantReply,
  BrainContext,
  RescheduleDraft,
} from "@/types/assistant";

const CONFIGURED_BASE = (import.meta.env.VITE_BRAIN_API_URL ?? "").replace(/\/$/, "");
const BASE = CONFIGURED_BASE || (typeof window !== "undefined" ? window.location.origin : "");
const TOKEN = import.meta.env.VITE_BRAIN_TOKEN;

/** True when a Brain server URL is configured. */
export const brainConfigured = BASE.length > 0;

/** Thrown when the Brain server is unreachable or the AI is disabled (no key). */
export class BrainUnavailableError extends Error {}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (TOKEN) headers["authorization"] = `Bearer ${TOKEN}`;
  return headers;
}

function voiceHeaders(contentType?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (contentType) headers["content-type"] = contentType;
  if (TOKEN) headers["authorization"] = `Bearer ${TOKEN}`;
  return headers;
}

export const brainApiUrl = BASE;
export const brainAuthHeaders = authHeaders;

async function post<T>(path: string, body: unknown): Promise<T> {
  if (!brainConfigured) {
    throw new BrainUnavailableError("Brain server not configured (set VITE_BRAIN_API_URL).");
  }
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });
  } catch {
    throw new BrainUnavailableError("Can't reach the Brain server.");
  }
  if (res.status === 503) {
    throw new BrainUnavailableError("AI is offline — configure the Brain server's model provider.");
  }
  if (res.status === 401) {
    throw new Error("Brain server rejected the token (check VITE_BRAIN_TOKEN).");
  }
  if (!res.ok) {
    const detail = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(detail.error || `Brain request failed (${res.status}).`);
  }
  return res.json() as Promise<T>;
}

export type ChatTurn = { role: "user" | "assistant"; content: string };

export function aiChat(messages: ChatTurn[], context: BrainContext): Promise<AssistantReply> {
  return post<AssistantReply>("/api/brain/ai-chat", { messages, context });
}

export function fetchBrief(context: BrainContext): Promise<{ summary: string }> {
  return post<{ summary: string }>("/api/brain/brief", { context });
}

export function fetchWeeklyReview(
  context: BrainContext,
): Promise<{ summary: string; recommendations: string[] }> {
  return post<{ summary: string; recommendations: string[] }>("/api/brain/weekly-review", { context });
}

export function fetchReschedule(
  task: {
    id?: string;
    title: string;
    description?: string | null;
    status?: string;
    priority?: string;
    effort?: string;
    effortMinutes?: number | null;
    area?: string;
    due?: string;
    dueAt?: string | null;
    project?: string;
    stream?: string;
    owner?: string;
    assigneeId?: string | null;
  },
  reason: string,
  context: BrainContext,
): Promise<RescheduleDraft> {
  return post<RescheduleDraft>("/api/brain/reschedule", { task, reason, context });
}

async function voiceResponse(path: string, init: RequestInit): Promise<Response> {
  if (!brainConfigured) {
    throw new BrainUnavailableError("Brain server not configured (set VITE_BRAIN_API_URL).");
  }

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, init);
  } catch {
    throw new BrainUnavailableError("Can't reach the Brain voice service.");
  }
  if (response.status === 401) throw new Error("Brain server rejected the token (check VITE_BRAIN_TOKEN).");
  if (!response.ok) {
    const detail = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(detail.error || `Voice request failed (${response.status}).`);
  }
  return response;
}

export async function transcribeVoice(audio: Blob): Promise<string> {
  const response = await voiceResponse("/api/brain/voice/transcribe", {
    method: "POST",
    headers: voiceHeaders(audio.type || "audio/webm"),
    body: audio,
  });
  const result = (await response.json()) as { transcript?: string };
  const transcript = result.transcript?.trim();
  if (!transcript) throw new Error("I couldn't hear any speech in that recording.");
  return transcript;
}

export async function synthesizeVoice(text: string): Promise<Blob> {
  const response = await voiceResponse("/api/brain/voice/speech", {
    method: "POST",
    headers: voiceHeaders("application/json"),
    body: JSON.stringify({ text }),
  });
  return response.blob();
}
