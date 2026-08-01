/**
 * Client for the Orbit Brain AI server (Phase 6C). The Anthropic key stays on the
 * server; here we only send context + chat history and receive structured drafts.
 * Configure with VITE_BRAIN_API_URL (+ optional VITE_BRAIN_TOKEN shared secret).
 * When no URL is set, the browser uses the current origin. This lets nginx
 * keep the Brain token server-side while proxying /api/brain/* privately.
 */
import type {
  AssistantReply,
  BrainConversationLoad,
  BrainContext,
  RescheduleDraft,
} from "@/types/assistant";
import { supabase } from "@/lib/supabase";

const CONFIGURED_BASE = (import.meta.env.VITE_BRAIN_API_URL ?? "").replace(/\/$/, "");
const BASE = CONFIGURED_BASE || (typeof window !== "undefined" ? window.location.origin : "");
const TOKEN = import.meta.env.VITE_BRAIN_TOKEN;

/** True when a Brain server URL is configured. */
export const brainConfigured = BASE.length > 0;

/** Thrown when the Brain server is unreachable or the AI is disabled (no key). */
export class BrainUnavailableError extends Error {}

async function authHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (TOKEN) headers["authorization"] = `Bearer ${TOKEN}`;
  const { data } = await supabase.auth.getSession();
  if (data.session?.access_token) headers["x-tripzos-session"] = data.session.access_token;
  return headers;
}

async function voiceHeaders(contentType?: string): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (contentType) headers["content-type"] = contentType;
  if (TOKEN) headers["authorization"] = `Bearer ${TOKEN}`;
  const { data } = await supabase.auth.getSession();
  if (data.session?.access_token) headers["x-tripzos-session"] = data.session.access_token;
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
      headers: await authHeaders(),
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
  return post<AssistantReply>("/api/brain/ai-chat", { messages, context, surface: "chat", contextVersion: 2 });
}

export function loadBrainConversation(
  context: BrainContext,
  surface: "global_chat" | "scoped_chat" | "person_agent",
): Promise<BrainConversationLoad> {
  return post<BrainConversationLoad>("/api/brain/conversations/load", { context, surface, limit: 80 });
}

export function resetBrainConversation(
  context: BrainContext,
  surface: "global_chat" | "scoped_chat" | "person_agent",
): Promise<{ cleared: boolean; persisted: boolean; conversationId?: string; warning?: string | null }> {
  return post("/api/brain/conversations/reset", { context, surface });
}

export function fetchBrief(context: BrainContext): Promise<{ summary: string }> {
  return post<{ summary: string }>("/api/brain/brief", { context, surface: "daily_brief", contextVersion: 2 });
}

export function fetchWeeklyReview(
  context: BrainContext,
): Promise<{ summary: string; recommendations: string[] }> {
  return post<{ summary: string; recommendations: string[] }>("/api/brain/weekly-review", { context, surface: "weekly_review", contextVersion: 2 });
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
  return post<RescheduleDraft>("/api/brain/reschedule", { task, reason, context, surface: "reschedule", contextVersion: 2 });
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

export type VoiceCorrection = {
  from: string;
  to: string;
  entityType: string;
  entityId: string | null;
  confidence: number;
};

export type VoiceTranscript = {
  rawTranscript: string;
  normalizedTranscript: string;
  languageCode: string | null;
  corrections: VoiceCorrection[];
  needsReview: boolean;
};

export async function transcribeVoice(audio: Blob): Promise<VoiceTranscript> {
  const response = await voiceResponse("/api/brain/voice/transcribe", {
    method: "POST",
    headers: await voiceHeaders(audio.type || "audio/webm"),
    body: audio,
  });
  const result = (await response.json()) as Partial<VoiceTranscript> & { transcript?: string; language_code?: string | null };
  const rawTranscript = result.rawTranscript?.trim() || result.transcript?.trim() || "";
  const normalizedTranscript = result.normalizedTranscript?.trim() || result.transcript?.trim() || rawTranscript;
  if (!normalizedTranscript) throw new Error("I couldn't hear any speech in that recording.");
  return {
    rawTranscript,
    normalizedTranscript,
    languageCode: result.languageCode ?? result.language_code ?? null,
    corrections: Array.isArray(result.corrections) ? result.corrections : [],
    needsReview: Boolean(result.needsReview),
  };
}

export async function synthesizeVoice(text: string): Promise<Blob> {
  const response = await voiceResponse("/api/brain/voice/speech", {
    method: "POST",
    headers: await voiceHeaders("application/json"),
    body: JSON.stringify({ text }),
  });
  return response.blob();
}
