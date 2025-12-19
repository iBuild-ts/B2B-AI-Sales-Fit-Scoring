"use client";

import * as React from "react";
import Image from "next/image";

const cn = (...parts: Array<string | false | null | undefined>) =>
  parts.filter(Boolean).join(" ");

const Card = React.forwardRef<HTMLElement, {
  className?: string;
  children: React.ReactNode;
  variant?: "default" | "muted";
}>(function Card(props, ref) {
  const { className, children, variant = "default" } = props;
  return (
    <section
      ref={ref}
      className={cn(
        "rounded-2xl border border-zinc-200/80 bg-white/80 p-6 shadow-sm backdrop-blur dark:border-white/10 dark:bg-zinc-950/60",
        variant === "muted" &&
          "bg-zinc-50/80 dark:bg-black/30 dark:border-white/10",
        className,
      )}
    >
      {children}
    </section>
  );
});

function Pill(props: {
  children: React.ReactNode;
  tone?: "neutral" | "success" | "warn";
}) {
  const { children, tone = "neutral" } = props;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium",
        tone === "neutral" &&
          "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-200",
        tone === "success" &&
          "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200",
        tone === "warn" &&
          "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-100",
      )}
    >
      {children}
    </span>
  );
}

function Button(props: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
  intent?: "primary" | "secondary";
  className?: string;
}) {
  const {
    children,
    onClick,
    disabled,
    type = "button",
    intent = "primary",
    className,
  } = props;
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex h-11 items-center justify-center rounded-full px-5 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:focus:ring-white/10",
        intent === "primary" &&
          "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200",
        intent === "secondary" &&
          "border border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-white/10 dark:bg-black dark:text-white dark:hover:bg-white/5",
        className,
      )}
    >
      {children}
    </button>
  );
}

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "mt-1 w-full rounded-xl border border-zinc-200/80 bg-white px-3 py-2.5 text-sm outline-none transition focus:ring-2 focus:ring-zinc-900/10 dark:border-white/10 dark:bg-black",
        props.className,
      )}
    />
  );
}

function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "mt-1 min-h-24 w-full resize-y rounded-xl border border-zinc-200/80 bg-white px-3 py-2.5 text-sm outline-none transition focus:ring-2 focus:ring-zinc-900/10 dark:border-white/10 dark:bg-black",
        props.className,
      )}
    />
  );
}

type ScoreFactor = {
  name: string;
  weight: number;
  value: number;
  explanation: string;
};

type ScoreResponse = {
  score: number;
  explanation: {
    summary: string;
    factors: ScoreFactor[];
  };
};

type ScoreInput = {
  myCompany: {
    name: string;
    notes?: string;
  };
  targetCompany: {
    name: string;
    notes?: string;
  };
  refinementNotes?: string;
  documentIds?: string[];
};

type ScoreHistoryItem = {
  id: string;
  createdAt: string;
  input: ScoreInput;
  output: ScoreResponse;
};

type DocumentItem = {
  id: string;
  createdAt: string;
  filename: string;
  mimeType: string;
  byteSize: number;
};

type BillingStatus = {
  stripeStatus: string | null;
  isPremium: boolean;
  limits: {
    maxScoreRunsPerDay: number;
    maxDocuments: number;
    maxUploadBytes: number;
  };
  config?: {
    stripe?: { secretKey?: boolean; priceId?: boolean; webhookSecret?: boolean };
    openai?: { apiKey?: boolean };
  };
};

const HISTORY_STORAGE_KEY = "b2b-score-mvp.history.v1";

export default function Home() {
  const [myCompanyName, setMyCompanyName] = React.useState("");
  const [myCompanyNotes, setMyCompanyNotes] = React.useState("");
  const [targetCompanyName, setTargetCompanyName] = React.useState("");
  const [targetCompanyNotes, setTargetCompanyNotes] = React.useState("");
  const [refinementNotes, setRefinementNotes] = React.useState("");

  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<ScoreResponse | null>(null);
  const [history, setHistory] = React.useState<ScoreHistoryItem[]>([]);
  const [serverHistory, setServerHistory] = React.useState<ScoreHistoryItem[]>([]);
  const [historyMode, setHistoryMode] = React.useState<"local" | "server">(
    "local",
  );

  const [documents, setDocuments] = React.useState<DocumentItem[]>([]);
  const [selectedDocumentIds, setSelectedDocumentIds] = React.useState<
    Record<string, boolean>
  >({});
  const [docsLoading, setDocsLoading] = React.useState(false);
  const [docsError, setDocsError] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const [billingLoading, setBillingLoading] = React.useState(false);
  const [billingError, setBillingError] = React.useState<string | null>(null);
  const [paywallMessage, setPaywallMessage] = React.useState<string | null>(null);
  const [billingStatus, setBillingStatus] = React.useState<BillingStatus | null>(
    null,
  );

  const billingRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as ScoreHistoryItem[];
      if (Array.isArray(parsed)) setHistory(parsed);
    } catch {
      // ignore
    }
  }, []);

  const loadBilling = React.useCallback(async () => {
    const res = await fetch("/api/me", { cache: "no-store" });
    if (!res.ok) return;
    const payload = (await res.json()) as unknown;
    if (!payload || typeof payload !== "object") return;

    setBillingStatus({
      stripeStatus:
        "stripeStatus" in payload
          ? (payload as { stripeStatus: unknown }).stripeStatus
            ? String((payload as { stripeStatus: unknown }).stripeStatus)
            : null
          : null,
      isPremium:
        "isPremium" in payload
          ? Boolean((payload as { isPremium: unknown }).isPremium)
          : false,
      limits:
        "limits" in payload &&
        (payload as { limits: unknown }).limits &&
        typeof (payload as { limits: unknown }).limits === "object"
          ? {
              maxScoreRunsPerDay: Number(
                (
                  (payload as { limits: { maxScoreRunsPerDay?: unknown } }).limits
                    .maxScoreRunsPerDay ?? 0
                ),
              ),
              maxDocuments: Number(
                (
                  (payload as { limits: { maxDocuments?: unknown } }).limits
                    .maxDocuments ?? 0
                ),
              ),
              maxUploadBytes: Number(
                (
                  (payload as { limits: { maxUploadBytes?: unknown } }).limits
                    .maxUploadBytes ?? 0
                ),
              ),
            }
          : { maxScoreRunsPerDay: 0, maxDocuments: 0, maxUploadBytes: 0 },
      config:
        "config" in payload && (payload as { config: unknown }).config
          ? ((payload as { config: BillingStatus["config"] }).config ?? undefined)
          : undefined,
    });
  }, []);

  React.useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        if (!isMounted) return;
        await loadBilling();
      } catch {
        // ignore
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  async function startCheckout() {
    setPaywallMessage(null);
    setBillingError(null);
    setBillingLoading(true);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ returnPath: "/" }),
      });
      const payload = (await res.json().catch(() => null)) as unknown;
      if (!res.ok) {
        setBillingError(
          typeof payload === "object" && payload && "error" in payload
            ? String((payload as { error: unknown }).error)
            : `Checkout failed (${res.status})`,
        );
        return;
      }
      const url =
        payload && typeof payload === "object" && "url" in payload
          ? String((payload as { url: unknown }).url)
          : null;
      if (url) window.location.href = url;
    } catch (e) {
      setBillingError(e instanceof Error ? e.message : "Checkout failed");
    } finally {
      setBillingLoading(false);
    }
  }

  async function openBillingPortal() {
    setPaywallMessage(null);
    setBillingError(null);
    setBillingLoading(true);
    try {
      const res = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ returnPath: "/" }),
      });
      const payload = (await res.json().catch(() => null)) as unknown;
      if (!res.ok) {
        setBillingError(
          typeof payload === "object" && payload && "error" in payload
            ? String((payload as { error: unknown }).error)
            : `Portal failed (${res.status})`,
        );
        return;
      }
      const url =
        payload && typeof payload === "object" && "url" in payload
          ? String((payload as { url: unknown }).url)
          : null;
      if (url) window.location.href = url;
    } catch (e) {
      setBillingError(e instanceof Error ? e.message : "Portal failed");
    } finally {
      setBillingLoading(false);
    }
  }

  React.useEffect(() => {
    let isMounted = true;
    (async () => {
      setDocsLoading(true);
      setDocsError(null);
      try {
        const res = await fetch("/api/documents", { cache: "no-store" });
        if (!res.ok) {
          setDocsError(`Failed to load documents (${res.status})`);
          return;
        }
        const payload = (await res.json()) as unknown;
        if (!payload || typeof payload !== "object" || !("documents" in payload)) return;
        const docs = (payload as { documents: DocumentItem[] }).documents;
        if (!isMounted) return;
        setDocuments(Array.isArray(docs) ? docs : []);
      } catch (e) {
        if (!isMounted) return;
        setDocsError(e instanceof Error ? e.message : "Failed to load documents");
      } finally {
        if (isMounted) setDocsLoading(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  async function uploadDocument(file: File) {
    setPaywallMessage(null);
    setDocsError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);

      const res = await fetch("/api/documents", {
        method: "POST",
        body: form,
      });

      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as unknown;
        const msg =
          typeof payload === "object" && payload && "error" in payload
            ? String((payload as { error: unknown }).error)
            : `Upload failed (${res.status})`;
        if (res.status === 402) {
          setPaywallMessage(msg);
          billingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          setDocsError(msg);
        }
        return;
      }

      const refreshed = await fetch("/api/documents", { cache: "no-store" });
      const payload = (await refreshed.json().catch(() => null)) as unknown;
      if (payload && typeof payload === "object" && "documents" in payload) {
        const docs = (payload as { documents: DocumentItem[] }).documents;
        setDocuments(Array.isArray(docs) ? docs : []);
      }
    } catch (e) {
      setDocsError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function deleteDocument(id: string) {
    setDocsError(null);
    try {
      await fetch(`/api/documents/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      setSelectedDocumentIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch (e) {
      setDocsError(e instanceof Error ? e.message : "Delete failed");
    }
  }

  const selectedDocIds = React.useMemo(
    () => Object.entries(selectedDocumentIds).filter(([, v]) => v).map(([k]) => k),
    [selectedDocumentIds],
  );

  React.useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const res = await fetch("/api/runs", { cache: "no-store" });
        if (!res.ok) return;
        const payload = (await res.json()) as unknown;
        if (!payload || typeof payload !== "object" || !("runs" in payload)) return;

        const runs = (payload as { runs: Array<Record<string, unknown>> }).runs;
        const mapped: ScoreHistoryItem[] = runs
          .map((r) => {
            const explanation = r.explanationJson as unknown;
            const explanationObj =
              explanation && typeof explanation === "object" ? explanation : null;

            const output: ScoreResponse = {
              score: Number(r.score ?? 0),
              explanation: {
                summary:
                  explanationObj && "summary" in explanationObj
                    ? String((explanationObj as { summary: unknown }).summary)
                    : "",
                factors:
                  explanationObj && "factors" in explanationObj
                    ? ((explanationObj as { factors: unknown }).factors as ScoreFactor[])
                    : [],
              },
            };

            return {
              id: String(r.id ?? crypto.randomUUID()),
              createdAt: String(r.createdAt ?? new Date().toISOString()),
              input: {
                myCompany: { name: String(r.myCompanyName ?? "") },
                targetCompany: { name: String(r.targetCompanyName ?? "") },
                refinementNotes:
                  r.refinementNotes != null ? String(r.refinementNotes) : undefined,
              },
              output,
            };
          })
          .filter(
            (item) => item.input.myCompany.name && item.input.targetCompany.name,
          );

        if (!isMounted) return;
        setServerHistory(mapped);
        if (mapped.length) setHistoryMode("server");
      } catch {
        // ignore
      }
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  function persistHistory(nextHistory: ScoreHistoryItem[]) {
    setHistory(nextHistory);
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(nextHistory));
  }

  function loadHistoryItem(item: ScoreHistoryItem) {
    setMyCompanyName(item.input.myCompany.name);
    setMyCompanyNotes(item.input.myCompany.notes ?? "");
    setTargetCompanyName(item.input.targetCompany.name);
    setTargetCompanyNotes(item.input.targetCompany.notes ?? "");
    setRefinementNotes(item.input.refinementNotes ?? "");
    setResult(item.output);
    setError(null);
  }

  function clearHistory() {
    persistHistory([]);
  }

  async function runScore() {
    setPaywallMessage(null);
    setError(null);
    setIsLoading(true);
    try {
      const input: ScoreInput = {
        myCompany: {
          name: myCompanyName,
          notes: myCompanyNotes || undefined,
        },
        targetCompany: {
          name: targetCompanyName,
          notes: targetCompanyNotes || undefined,
        },
        refinementNotes: refinementNotes || undefined,
        documentIds: selectedDocIds.length ? selectedDocIds : undefined,
      };

      const res = await fetch("/api/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });

      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as unknown;
        const msg =
          typeof payload === "object" && payload && "error" in payload
            ? String((payload as { error: unknown }).error)
            : `Request failed (${res.status})`;
        if (res.status === 402) {
          setPaywallMessage(msg);
          billingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          setError(msg);
        }
        return;
      }

      const data = (await res.json()) as ScoreResponse;
      setResult(data);

      const newItem: ScoreHistoryItem = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        input,
        output: data,
      };
      persistHistory([newItem, ...history].slice(0, 25));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unexpected error");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 font-sans text-zinc-900 dark:bg-black dark:text-zinc-50">
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute inset-0 bg-gradient-to-b from-white via-zinc-50 to-zinc-100 dark:from-black dark:via-black dark:to-zinc-950" />
        <div className="absolute -top-24 left-1/2 h-72 w-[42rem] -translate-x-1/2 rounded-full bg-zinc-200/40 blur-3xl dark:bg-white/5" />
      </div>
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-10">
        <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-white/10 dark:bg-zinc-950">
              <Image
                className="dark:invert"
                src="/next.svg"
                alt="Logo"
                width={24}
                height={24}
                priority
              />
            </div>
            <div>
              <div className="text-base font-semibold tracking-tight">
                B2B Sales Fit Scoring
              </div>
              <div className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-300">
                Explainable scores. Iterative refinement.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Pill tone="neutral">MVP</Pill>
            <Pill tone={billingStatus?.isPremium ? "success" : "warn"}>
              {billingStatus
                ? billingStatus.isPremium
                  ? "Premium"
                  : "Free"
                : "Billing: loading"}
            </Pill>
          </div>
        </header>

        <section className="grid gap-6 md:grid-cols-2">
          <Card>
            <h2 className="text-lg font-semibold tracking-tight">Your company</h2>
            <div className="mt-4 flex flex-col gap-3">
              <label className="text-sm font-medium">
                Name
                <TextInput
                  value={myCompanyName}
                  onChange={(e) => setMyCompanyName(e.target.value)}
                  placeholder="e.g., Acme CRM"
                />
              </label>
              <label className="text-sm font-medium">
                Notes (optional)
                <TextArea
                  value={myCompanyNotes}
                  onChange={(e) => setMyCompanyNotes(e.target.value)}
                  placeholder="What do you sell, who do you sell to, pricing, positioning..."
                />
              </label>
            </div>
          </Card>

          <Card>
            <h2 className="text-lg font-semibold tracking-tight">Target company</h2>
            <div className="mt-4 flex flex-col gap-3">
              <label className="text-sm font-medium">
                Name
                <TextInput
                  value={targetCompanyName}
                  onChange={(e) => setTargetCompanyName(e.target.value)}
                  placeholder="e.g., Contoso"
                />
              </label>
              <label className="text-sm font-medium">
                Notes (optional)
                <TextArea
                  value={targetCompanyNotes}
                  onChange={(e) => setTargetCompanyNotes(e.target.value)}
                  placeholder="Industry, size, region, tech stack, initiatives..."
                />
              </label>
            </div>
          </Card>
        </section>

        <Card>
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Documents</h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                Upload PDFs/DOCX for private context. (Next: use selected docs in scoring.)
              </p>
            </div>
            <label className={cn(
              "inline-flex h-11 cursor-pointer items-center justify-center rounded-full px-5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60",
              "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200",
            )}>
              <input
                className="hidden"
                type="file"
                accept="application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.docx"
                disabled={uploading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void uploadDocument(f);
                }}
              />
              {uploading ? "Uploading…" : "Upload"}
            </label>
          </div>

          {docsError ? (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
              {docsError}
            </div>
          ) : null}

          {billingStatus?.config ? (
            <div className="mt-4 rounded-xl border border-zinc-200/80 bg-white px-4 py-3 text-sm shadow-sm dark:border-white/10 dark:bg-black/30">
              <div className="font-medium">Setup checklist</div>
              <div className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
                <div>
                  Stripe secret key: {billingStatus.config.stripe?.secretKey ? "OK" : "Missing"}
                </div>
                <div>
                  Stripe price id: {billingStatus.config.stripe?.priceId ? "OK" : "Missing"}
                </div>
                <div>
                  Stripe webhook secret: {billingStatus.config.stripe?.webhookSecret ? "OK" : "Missing"}
                </div>
                <div>
                  OpenAI key: {billingStatus.config.openai?.apiKey ? "OK" : "Missing"}
                </div>
              </div>
              <div className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                For local webhooks: run `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
              </div>
            </div>
          ) : null}

          <div className="mt-4">
            {docsLoading ? (
              <div className="text-sm text-zinc-500 dark:text-zinc-400">
                Loading documents…
              </div>
            ) : documents.length ? (
              <div className="grid gap-2 md:grid-cols-2">
                {documents.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200/80 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-black/30"
                  >
                    <div className="min-w-0">
                      <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedDocumentIds[d.id])}
                          onChange={(e) =>
                            setSelectedDocumentIds((prev) => ({
                              ...prev,
                              [d.id]: e.target.checked,
                            }))
                          }
                        />
                        Use in scoring
                      </label>
                      <div className="truncate text-sm font-medium">{d.filename}</div>
                      <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {Math.round(d.byteSize / 1024)} KB
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <a
                        className="rounded-full border border-zinc-200/80 bg-white px-3 py-1 text-xs font-medium hover:bg-zinc-50 dark:border-white/10 dark:bg-black/40 dark:hover:bg-white/5"
                        href={`/api/documents/${encodeURIComponent(d.id)}`}
                      >
                        Download
                      </a>
                      <button
                        className="rounded-full border border-zinc-200/80 bg-white px-3 py-1 text-xs font-medium hover:bg-zinc-50 dark:border-white/10 dark:bg-black/40 dark:hover:bg-white/5"
                        type="button"
                        onClick={() => void deleteDocument(d.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-200 bg-white/60 px-4 py-6 text-sm text-zinc-600 dark:border-white/10 dark:bg-black/20 dark:text-zinc-300">
                <div className="font-medium">No documents yet</div>
                <div className="mt-1 text-sm">
                  Upload PDFs/DOCX to add private context. Then select “Use in scoring”.
                </div>
              </div>
            )}
          </div>
          {documents.length ? (
            <div className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
              Selected for scoring: {selectedDocIds.length}
            </div>
          ) : null}
        </Card>

        <Card
          ref={(el: HTMLElement | null) => {
            billingRef.current = el;
          }}
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Billing</h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                {billingStatus
                  ? billingStatus.isPremium
                    ? `Premium (${billingStatus.stripeStatus ?? "active"})`
                    : `Free (${billingStatus.stripeStatus ?? "no subscription"})`
                  : "Loading billing status…"}
              </p>
              {billingStatus?.limits.maxScoreRunsPerDay ? (
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Limits: {billingStatus.limits.maxScoreRunsPerDay} scores/day, {billingStatus.limits.maxDocuments} docs, {Math.round(billingStatus.limits.maxUploadBytes / 1024 / 1024)}MB/doc
                </div>
              ) : null}
            </div>
            <div className="flex flex-col gap-2 md:flex-row">
              <Button
                intent="secondary"
                onClick={() => void loadBilling()}
                disabled={billingLoading}
              >
                Refresh status
              </Button>
              <Button onClick={() => void startCheckout()} disabled={billingLoading}>
                {billingLoading ? "Working…" : "Upgrade"}
              </Button>
              <Button
                intent="secondary"
                onClick={() => void openBillingPortal()}
                disabled={billingLoading}
              >
                Manage billing
              </Button>
            </div>
          </div>

          {paywallMessage ? (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
              <div className="font-medium">Upgrade required</div>
              <div className="mt-1">{paywallMessage}</div>
              <div className="mt-3">
                <Button onClick={() => void startCheckout()} disabled={billingLoading}>
                  Upgrade now
                </Button>
              </div>
            </div>
          ) : null}

          {billingError ? (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
              {billingError}
            </div>
          ) : null}
        </Card>

        <Card>
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="flex-1">
              <h2 className="text-lg font-semibold tracking-tight">Refine scoring</h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                Add constraints or emphasize what matters. Then re-run.
              </p>
              <TextArea
                className="mt-3"
                value={refinementNotes}
                onChange={(e) => setRefinementNotes(e.target.value)}
                placeholder="e.g., Prefer companies hiring SDRs; ignore companies without SOC2; weigh PLG motion higher"
              />
            </div>
            <div className="flex flex-col gap-3 md:w-56">
              <Button
                onClick={runScore}
                disabled={
                  isLoading || !myCompanyName.trim() || !targetCompanyName.trim()
                }
              >
                {isLoading ? "Scoring…" : result ? "Re-run score" : "Generate score"}
              </Button>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                This is currently using mocked scoring logic.
              </div>
            </div>
          </div>

          {history.length || serverHistory.length ? (
            <div className="mt-6 rounded-2xl border border-zinc-200/80 bg-white/70 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-black/20">
              <div className="flex items-center justify-between gap-4">
                <div className="text-sm font-semibold">Recent runs</div>
                <div className="flex items-center gap-3">
                  <button
                    className={`text-xs font-medium ${
                      historyMode === "server"
                        ? "text-zinc-900 dark:text-white"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                    type="button"
                    onClick={() => setHistoryMode("server")}
                    disabled={!serverHistory.length}
                  >
                    Server
                  </button>
                  <button
                    className={`text-xs font-medium ${
                      historyMode === "local"
                        ? "text-zinc-900 dark:text-white"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                    type="button"
                    onClick={() => setHistoryMode("local")}
                  >
                    Local
                  </button>
                  <button
                    className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white"
                    type="button"
                    onClick={clearHistory}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {(historyMode === "server" ? serverHistory : history)
                  .slice(0, 6)
                  .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => loadHistoryItem(item)}
                    className="rounded-xl border border-zinc-200/80 bg-white/60 p-3 text-left transition hover:bg-zinc-50 dark:border-white/10 dark:bg-black/20 dark:hover:bg-white/5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm font-medium">
                        {item.input.targetCompany.name}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {item.output.score}/100
                      </div>
                    </div>
                    <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      vs {item.input.myCompany.name}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {error ? (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
              {error}
            </div>
          ) : null}

          {result ? (
            <div className="mt-6 grid gap-6 md:grid-cols-3">
              <Card variant="muted" className="p-5">
                <div className="text-sm text-zinc-600 dark:text-zinc-300">
                  Score
                </div>
                <div className="mt-2 text-4xl font-semibold tracking-tight">
                  {result.score}
                  <span className="text-base font-medium text-zinc-500 dark:text-zinc-400">
                    /100
                  </span>
                </div>
                <div className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">
                  {result.explanation.summary}
                </div>
              </Card>

              <Card className="md:col-span-2 p-5">
                <div className="text-sm font-semibold">Explainable breakdown</div>
                <div className="mt-4 flex flex-col gap-3">
                  {result.explanation.factors.map((f) => (
                    <div
                      key={f.name}
                      className="rounded-xl border border-zinc-200/80 bg-white/70 p-4 shadow-sm dark:border-white/10 dark:bg-black/20"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div className="text-sm font-medium">{f.name}</div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">
                          weight {Math.round(f.weight * 100)}%
                        </div>
                      </div>
                      <div className="mt-2">
                        <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-white/10">
                          <div
                            className="h-2 rounded-full bg-zinc-900 dark:bg-white"
                            style={{
                              width: `${Math.round(
                                Math.max(0, Math.min(1, f.value)) * 100,
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
                        {f.explanation}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          ) : (
            <div className="mt-6 rounded-2xl border border-dashed border-zinc-200 bg-white/60 px-5 py-6 text-sm text-zinc-600 shadow-sm dark:border-white/10 dark:bg-black/20 dark:text-zinc-300">
              <div className="font-medium">Ready when you are</div>
              <div className="mt-1">
                Enter company details, optionally select documents, then click “Generate score”.
              </div>
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}
