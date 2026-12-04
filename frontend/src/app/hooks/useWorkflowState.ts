/**
 * useWorkflowState.ts — Polls the workflow state endpoint with backoff.
 *
 * Features:
 *   - Exponential backoff on consecutive errors (3s → 6s → 12s → 24s max)
 *   - Auto-stops polling after 5 consecutive failures
 *   - Resets backoff on success
 *   - Matches backend WorkflowState response shape
 */
import { useState, useEffect, useRef, useCallback } from "react";
import {
  getWorkflowState,
  resumeWorkflow as apiResume,
  WorkflowState,
  InterruptType,
  ResumePayload,
} from "../../api/workflow";

const USE_MOCK = import.meta.env.VITE_USE_MOCK_DATA === "true";
const MAX_CONSECUTIVE_ERRORS = 5;
const BASE_INTERVAL_MS = 3000;
const MAX_INTERVAL_MS = 24000;

interface UseWorkflowStateResult {
  workflowState: WorkflowState | null;
  currentInterrupt: InterruptType;
  isRunning: boolean;
  isDone: boolean;
  isLoading: boolean;
  error: string | null;
  resumeInterrupt: (payload: ResumePayload) => Promise<void>;
  stopPolling: () => void;
  startPolling: () => void;
}

export function useWorkflowState(
  caseId: string | null | undefined,
  pollIntervalMs = BASE_INTERVAL_MS
): UseWorkflowStateResult {
  const [workflowState, setWorkflowState] = useState<WorkflowState | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [active, setActive] = useState(true);
  const consecutiveErrorsRef = useRef(0);
  const currentIntervalRef = useRef(pollIntervalMs);

  const fetchState = useCallback(async () => {
    if (!caseId || USE_MOCK) return;
    try {
      const state = await getWorkflowState(caseId);
      setWorkflowState(state);
      setError(null);
      // Reset backoff on success
      consecutiveErrorsRef.current = 0;
      currentIntervalRef.current = pollIntervalMs;
    } catch (err: unknown) {
      consecutiveErrorsRef.current += 1;
      const msg =
        (err as { detail?: string })?.detail ?? "Failed to fetch workflow state";
      setError(msg);

      // Exponential backoff
      if (consecutiveErrorsRef.current < MAX_CONSECUTIVE_ERRORS) {
        currentIntervalRef.current = Math.min(
          currentIntervalRef.current * 2,
          MAX_INTERVAL_MS
        );
      }

      // Auto-stop after too many consecutive failures
      if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_ERRORS) {
        setActive(false);
      }
    }
  }, [caseId, pollIntervalMs]);

  const startPolling = useCallback(() => {
    consecutiveErrorsRef.current = 0;
    currentIntervalRef.current = pollIntervalMs;
    setActive(true);
  }, [pollIntervalMs]);
  const stopPolling = useCallback(() => setActive(false), []);

  useEffect(() => {
    if (!caseId || !active || USE_MOCK) return;
    setIsLoading(true);
    fetchState().finally(() => setIsLoading(false));

    // Use the current (possibly backed-off) interval
    const interval = currentIntervalRef.current;
    timerRef.current = setInterval(fetchState, interval);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [caseId, active, fetchState, currentIntervalRef.current]);

  // Re-schedule timer when interval changes due to backoff
  useEffect(() => {
    if (!caseId || !active || USE_MOCK) return;
    if (timerRef.current) clearInterval(timerRef.current);
    const interval = currentIntervalRef.current;
    timerRef.current = setInterval(fetchState, interval);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [currentIntervalRef.current]);

  const resumeInterrupt = useCallback(
    async (payload: ResumePayload) => {
      if (!caseId) return;
      if (USE_MOCK) {
        setWorkflowState((prev) =>
          prev ? { ...prev, awaiting_interrupt: null } : prev
        );
        return;
      }
      setIsLoading(true);
      try {
        const updated = await apiResume(caseId, payload);
        setWorkflowState(updated);
        setError(null);
        // Re-activate polling if it was stopped
        if (!active) {
          consecutiveErrorsRef.current = 0;
          currentIntervalRef.current = pollIntervalMs;
          setActive(true);
        }
      } catch (err: unknown) {
        const msg =
          (err as { detail?: string })?.detail ?? "Failed to resume workflow";
        setError(msg);
      } finally {
        setIsLoading(false);
      }
    },
    [caseId, active, pollIntervalMs]
  );

  // Derive interrupt type from the backend's awaiting_interrupt string
  const currentInterrupt: InterruptType = (() => {
    const raw = workflowState?.awaiting_interrupt;
    if (!raw) return null;
    if (raw === "escalation_approval" || raw === "approval") return "approval";
    if (raw === "consent") return "consent";
    if (raw === "review") return "review";
    if (raw === "escalate") return "escalate";
    return "approval"; // default for unknown interrupt types
  })();

  const status = workflowState?.status;
  const isRunning =
    !currentInterrupt &&
    !!workflowState &&
    status !== "completed" &&
    status !== "escalation_rejected";
  const isDone =
    !!workflowState &&
    (status === "completed" || status === "escalation_rejected");

  return {
    workflowState,
    currentInterrupt,
    isRunning,
    isDone,
    isLoading,
    error,
    resumeInterrupt,
    stopPolling,
    startPolling,
  };
}
