import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import * as casesApi from "../../api/cases";
import type { CaseResponse } from "../../api/cases";

export interface ScanResult {
  id: string;
  confidence: number;
  verdict: "deepfake" | "authentic" | "uncertain";
  layer1: number;
  layer2: number;
  layer3: number;
  layer4: number;
  heatmapUrl?: string;
  fileHash?: string;
  scannedAt: string;
}

export interface TakedownStatus {
  platform: string;
  status: "pending" | "submitted" | "removed" | "rejected";
  submittedAt?: string;
  resolvedAt?: string;
}

export interface Case {
  id: string;
  contentType: "video" | "image" | "audio";
  platformFound: string;
  isIntimate: boolean;
  isMinor: boolean;
  contentUrl?: string;
  status: "open" | "in_progress" | "resolved";
  scanResult?: ScanResult;
  evidenceArchived?: boolean;
  evidencePdfUrl?: string;
  dmcaDrafted?: boolean;
  takedowns: TakedownStatus[];
  createdAt: string;
}

interface CaseContextType {
  activeCase: Case | null;
  cases: Case[];
  isLoading: boolean;
  triageAnswers: {
    contentType?: "video" | "image" | "audio";
    platformFound?: string;
    isIntimate?: boolean;
    contentUrl?: string;
  };
  setTriageAnswers: (answers: Partial<CaseContextType["triageAnswers"]>) => void;
  createCase: (data: Partial<Case> & { contentUrl?: string }) => Promise<Case>;
  getCaseFromApi: (id: string) => Promise<Case | null>;
  refreshCases: () => Promise<void>;
  updateCase: (id: string, data: Partial<Case>) => void;
  setActiveCase: (c: Case | null) => void;
}

const CaseContext = createContext<CaseContextType | null>(null);

const USE_MOCK = import.meta.env.VITE_USE_MOCK_DATA === "true";

// ── Mock data kept for mock mode ─────────────────────────────────────
const MOCK_CASES: Case[] = [
  {
    id: "case-001",
    contentType: "video",
    platformFound: "instagram",
    isIntimate: false,
    status: "in_progress",
    scanResult: {
      id: "scan-001",
      confidence: 87.4,
      verdict: "deepfake",
      layer1: 91,
      layer2: 82,
      layer3: 88,
      layer4: 76,
      fileHash:
        "a3f5d8e2c1b94067f8a3d5e2c1b94067f8a3d5e2c1b94067f8a3d5e2c1b94067",
      scannedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    },
    evidenceArchived: true,
    evidencePdfUrl: "/mock-evidence.pdf",
    dmcaDrafted: true,
    takedowns: [
      {
        platform: "Instagram",
        status: "submitted",
        submittedAt: new Date(
          Date.now() - 1 * 24 * 60 * 60 * 1000
        ).toISOString(),
      },
      { platform: "Google", status: "pending" },
    ],
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

/** Map a backend CaseResponse to our frontend Case shape. */
function mapApiCase(c: CaseResponse): Case {
  const scanResult: ScanResult | undefined = (c.verdict && c.confidence !== undefined) ? {
    id: c.id,
    confidence: c.confidence,
    verdict: c.verdict as "deepfake" | "authentic" | "uncertain",
    layer1: 0,
    layer2: 0,
    layer3: 0,
    layer4: 0,
    fileHash: c.file_hash || undefined,
    scannedAt: c.updated_at || c.created_at,
  } : undefined;

  return {
    id: c.id,
    contentType: c.content_type,
    platformFound: c.platform_found,
    isIntimate: c.is_intimate,
    isMinor: (c as any).is_minor ?? false,
    contentUrl: (c as any).content_url ?? "",
    status: c.status,
    scanResult,
    evidencePdfUrl: c.evidence_pdf_url,
    takedowns: [],
    createdAt: c.created_at,
  };
}

export function CaseProvider({ children }: { children: ReactNode }) {
  const [cases, setCases] = useState<Case[]>(USE_MOCK ? MOCK_CASES : []);
  const [activeCase, setActiveCase] = useState<Case | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [triageAnswers, setTriageAnswersState] = useState<
    CaseContextType["triageAnswers"]
  >({});

  const setTriageAnswers = useCallback(
    (answers: Partial<CaseContextType["triageAnswers"]>) => {
      setTriageAnswersState((prev) => ({ ...prev, ...answers }));
    },
    []
  );

  // ── Load cases from API on mount (non-mock mode) ──────────────────
  useEffect(() => {
    if (!USE_MOCK) {
      refreshCases();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshCases = useCallback(async () => {
    if (USE_MOCK) return;
    setIsLoading(true);
    try {
      const apiCases = await casesApi.getCases();
      setCases(apiCases.map(mapApiCase));
    } catch {
      // Silent fail — cases will be empty
    } finally {
      setIsLoading(false);
    }
  }, []);

  // ── createCase ────────────────────────────────────────────────────
  const createCase = useCallback(
    async (data: Partial<Case> & { contentUrl?: string }): Promise<Case> => {
      if (USE_MOCK) {
        const newCase: Case = {
          id: `case-${Date.now()}`,
          contentType: data.contentType ?? "video",
          platformFound: data.platformFound ?? "other",
          isIntimate: data.isIntimate ?? false,
          isMinor: (data as any).isMinor ?? false,
          contentUrl: data.contentUrl ?? "",
          status: "open",
          takedowns: [],
          createdAt: new Date().toISOString(),
          ...data,
        };
        setCases((prev) => [newCase, ...prev]);
        setActiveCase(newCase);
        return newCase;
      }

      setIsLoading(true);
      try {
        const apiCase = await casesApi.createCase({
          content_type: data.contentType ?? "video",
          platform_found: data.platformFound ?? "other",
          is_intimate: data.isIntimate ?? false,
          content_url: data.contentUrl,
        });
        const mapped = mapApiCase(apiCase);
        setCases((prev) => [mapped, ...prev]);
        setActiveCase(mapped);
        return mapped;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // ── getCaseFromApi ────────────────────────────────────────────────
  const getCaseFromApi = useCallback(
    async (id: string): Promise<Case | null> => {
      if (USE_MOCK) return cases.find((c) => c.id === id) ?? null;
      try {
        const apiCase = await casesApi.getCase(id);
        const mapped = mapApiCase(apiCase);
        setCases((prev) =>
          prev.map((c) => (c.id === mapped.id ? mapped : c))
        );
        return mapped;
      } catch {
        return null;
      }
    },
    [cases]
  );

  // ── updateCase (local state only) ─────────────────────────────────
  const updateCase = useCallback((id: string, data: Partial<Case>) => {
    setCases((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...data } : c))
    );
    setActiveCase((prev) =>
      prev?.id === id ? { ...prev, ...data } : prev
    );
  }, []);

  return (
    <CaseContext.Provider
      value={{
        activeCase,
        cases,
        isLoading,
        triageAnswers,
        setTriageAnswers,
        createCase,
        getCaseFromApi,
        refreshCases,
        updateCase,
        setActiveCase,
      }}
    >
      {children}
    </CaseContext.Provider>
  );
}

export function useCase() {
  const ctx = useContext(CaseContext);
  if (!ctx) throw new Error("useCase must be used inside CaseProvider");
  return ctx;
}
