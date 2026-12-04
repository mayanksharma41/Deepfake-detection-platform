/**
 * chat.ts — Legal Chatbot API calls for DeepGuard AI.
 * Mirrors: POST /chat/session  POST /chat/{id}/message  GET /chat/{id}/stream
 *
 * SSE streaming is handled via the native browser EventSource API — no extra lib needed.
 */
import { apiRequest } from "./client";
import { getStoredToken } from "./client";

// ── Types ─────────────────────────────────────────────────────────────
export interface ChatSession {
  session_id: string;
  case_id: string | null;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  detected_language?: string;
  referenced_sections?: string[];
}

export interface MessageResponse {
  session_id: string;
  role: "assistant";
  content: string;
  detected_language: string;
  referenced_sections: string[];
}

export interface StreamTokenEvent {
  token: string;
  done: boolean;
  full_response?: string;
  detected_language?: string;
  referenced_sections?: string[];
}

// ── API calls ─────────────────────────────────────────────────────────
export const createChatSession = (
  caseId?: string,
  caseSummary?: string
): Promise<ChatSession> =>
  apiRequest("/chat/session", {
    method: "POST",
    body: { case_id: caseId ?? null, case_summary: caseSummary ?? null },
  });

export const sendMessage = (
  sessionId: string,
  content: string
): Promise<MessageResponse> =>
  apiRequest(`/chat/${sessionId}/message`, {
    method: "POST",
    body: { content },
  });

/**
 * Connect to the SSE stream endpoint.
 * Returns a cleanup function — call it to close the connection.
 *
 * @param sessionId  — chat session ID
 * @param message    — the user message to send
 * @param onToken    — called for each streamed token
 * @param onDone     — called when stream is complete with full response
 * @param onError    — called on connection error
 */
export function streamMessage(
  sessionId: string,
  message: string,
  onToken: (token: string) => void,
  onDone: (event: StreamTokenEvent) => void,
  onError: (error: Event) => void
): () => void {
  const API_BASE =
    import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1";
  const token = getStoredToken();
  const encodedMsg = encodeURIComponent(message);

  // EventSource doesn't support custom headers; pass token as query param
  const url = `${API_BASE}/chat/${sessionId}/stream?message=${encodedMsg}${
    token ? `&auth_token=${token}` : ""
  }`;

  const es = new EventSource(url);

  es.onmessage = (event: MessageEvent) => {
    try {
      const data: StreamTokenEvent = JSON.parse(event.data);
      if (data.done) {
        onDone(data);
        es.close();
      } else {
        onToken(data.token);
      }
    } catch {
      // Ignore malformed events
    }
  };

  es.onerror = (err) => {
    onError(err);
    es.close();
  };

  // Return cleanup fn
  return () => es.close();
}
