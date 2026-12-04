import { apiRequest } from "./client";

export interface EmailRequest {
  type: string;
  to_email: string;
  context?: Record<string, any>;
}

export async function triggerEmail(data: EmailRequest): Promise<{ status: string; message: string }> {
  // Using the exact endpoint from the backend
  return apiRequest("/notify/email", {
    method: "POST",
    body: data
  });
}
