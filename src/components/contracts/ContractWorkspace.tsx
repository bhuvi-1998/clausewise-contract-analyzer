import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  CircleAlert,
  Download,
  FileCheck2,
  FileText,
  FileUp,
  Info,
  LoaderCircle,
  MessageCircle,
  Minus,
  Plus,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  CLAUSE_CATEGORIES,
  type ContractAnalysis,
  type ContractComparison,
  type SourceEvidence,
  type VerifiedQuestionAnswer,
} from "@/lib/contract-analysis";
import {
  analyzeContract,
  askContractQuestion,
  compareContractVersions,
} from "@/lib/contract-analysis.functions";
import { extractContractText } from "@/lib/document-parser";

type WorkspaceView = "overview" | "clauses" | "risks" | "gaps" | "ask" | "compare" | "report";
type UploadTarget = "primary" | "comparison";

interface ContractDocument {
  name: string;
  size: number;
  text: string;
}

interface QuestionTurn extends VerifiedQuestionAnswer {
  question: string;
}

const NAV_ITEMS: Array<{ key: WorkspaceView; label: string; icon: typeof FileText }> = [
  { key: "overview", label: "Overview", icon: Activity },
  { key: "clauses", label: "Clauses", icon: BookOpen },
  { key: "risks", label: "Risk flags", icon: AlertTriangle },
  { key: "gaps", label: "Missing provisions", icon: Search },
  { key: "ask", label: "Ask contract", icon: MessageCircle },
  { key: "compare", label: "Compare versions", icon: ArrowLeftRight },
  { key: "report", label: "Report", icon: FileCheck2 },
];

const SAMPLE_AGREEMENT = `MASTER SERVICES AGREEMENT

This Master Services Agreement (the “Agreement”) is entered into by Northstar Labs LLC (“Provider”) and Lumen Works Inc. (“Client”). The Agreement begins on 1 October 2026.

1. Services. Provider will deliver product design and software implementation services described in statements of work signed by both parties. Client will provide timely access to its systems and a designated project contact.

2. Fees and payment. Client will pay each undisputed invoice within sixty (60) calendar days after receipt. Client may dispute an invoice in writing within ten (10) days and will pay all undisputed amounts on time.

3. Term and renewal. The initial term is one year. It renews automatically for successive one-year periods unless either party gives written notice of non-renewal at least ninety (90) days before the current term ends.

4. Termination. Either party may terminate this Agreement for convenience by giving thirty (30) days’ written notice. Either party may terminate for a material breach if the breach is not cured within fifteen (15) days after written notice.

5. Confidentiality. Each party will protect the other party’s confidential information using at least reasonable care, use it only to perform this Agreement, and return or destroy it upon written request.

6. Intellectual property. Upon full payment, Client owns final deliverables created specifically for Client. Provider retains ownership of its pre-existing tools, templates, and general know-how.

7. Indemnification. Client will defend and indemnify Provider against third-party claims arising from materials supplied by Client or Client’s unlawful use of the services.

8. Limitation of liability. Neither party is liable for indirect or consequential damages. Each party’s total liability will not exceed the fees paid or payable in the twelve (12) months before the event giving rise to the claim. This cap does not apply to a party’s confidentiality obligations or indemnification duties.

9. Governing law. The laws of the State of Delaware govern this Agreement, without regard to conflict-of-law rules.

10. Data handling. Each party will comply with laws applicable to its handling of personal information. The parties will agree on any additional data-processing terms in a separate signed document.`;

const SAMPLE_AMENDMENT = `AMENDMENT 1 TO MASTER SERVICES AGREEMENT

This Amendment 1 is between Northstar Labs LLC (“Provider”) and Lumen Works Inc. (“Client”) and applies to their Master Services Agreement beginning 1 October 2026.

2. Fees and payment. Client will pay each undisputed invoice within thirty (30) calendar days after receipt. Client may dispute an invoice in writing within ten (10) days and will pay all undisputed amounts on time.

3. Term and renewal. The initial term is one year. It renews automatically for successive one-year periods unless either party gives written notice of non-renewal at least sixty (60) days before the current term ends.

4. Termination. Either party may terminate this Agreement for convenience by giving fifteen (15) days’ written notice. Either party may terminate for a material breach if the breach is not cured within fifteen (15) days after written notice.

8. Limitation of liability. Neither party is liable for indirect or consequential damages. Each party’s total liability will not exceed $250,000. This cap does not apply to a party’s confidentiality obligations or indemnification duties.`;

const SUGGESTED_QUESTIONS = [
  "When are invoices due?",
  "How can either party terminate?",
  "What is the liability cap?",
  "Who owns the final deliverables?",
];

export function ContractWorkspace() {
  const [activeView, setActiveView] = useState<WorkspaceView>("overview");
  const [primaryDocument, setPrimaryDocument] = useState<ContractDocument | null>(null);
  const [comparisonDocument, setComparisonDocument] = useState<ContractDocument | null>(null);
  const [analysis, setAnalysis] = useState<ContractAnalysis | null>(null);
  const [comparison, setComparison] = useState<ContractComparison | null>(null);
  const [questionTurns, setQuestionTurns] = useState<QuestionTurn[]>([]);
  const [questionInput, setQuestionInput] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [actionError, setActionError] = useState("");
  const [loadingTarget, setLoadingTarget] = useState<UploadTarget | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const primaryInputRef = useRef<HTMLInputElement>(null);
  const comparisonInputRef = useRef<HTMLInputElement>(null);

  const analyzeFn = useServerFn(analyzeContract);
  const askFn = useServerFn(askContractQuestion);
  const compareFn = useServerFn(compareContractVersions);

  const visibleClauses = useMemo(() => {
    if (!analysis) return [];
    return categoryFilter === "All"
      ? analysis.clauses
      : analysis.clauses.filter((clause) => clause.category === categoryFilter);
  }, [analysis, categoryFilter]);

  const highRiskCount = analysis?.risks.filter((risk) => risk.severity === "high").length ?? 0;

  async function loadFile(file: File, target: UploadTarget) {
    setActionError("");
    setLoadingTarget(target);
    try {
      const text = await extractContractText(file);
      const nextDocument = { name: file.name, size: file.size, text };
      if (target === "primary") {
        setPrimaryDocument(nextDocument);
        setComparisonDocument(null);
        setAnalysis(null);
        setComparison(null);
        setQuestionTurns([]);
        setActiveView("overview");
      } else {
        setComparisonDocument(nextDocument);
        setComparison(null);
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The document could not be read.");
    } finally {
      setLoadingTarget(null);
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>, target: UploadTarget) {
    const file = event.currentTarget.files?.[0];
    if (file) void loadFile(file, target);
    event.currentTarget.value = "";
  }

  function onDrop(event: DragEvent<HTMLDivElement>, target: UploadTarget) {
    event.preventDefault();
    const file = event.dataTransfer.files.item(0);
    if (file) void loadFile(file, target);
  }

  function loadSampleAgreement() {
    setPrimaryDocument({
      name: "Northstar_Services_Agreement.txt",
      size: new TextEncoder().encode(SAMPLE_AGREEMENT).byteLength,
      text: SAMPLE_AGREEMENT,
    });
    setComparisonDocument(null);
    setAnalysis(null);
    setComparison(null);
    setQuestionTurns([]);
    setActionError("");
    setActiveView("overview");
  }

  function loadSampleAmendment() {
    if (!primaryDocument) loadSampleAgreement();
    setComparisonDocument({
      name: "Amendment_1.txt",
      size: new TextEncoder().encode(SAMPLE_AMENDMENT).byteLength,
      text: SAMPLE_AMENDMENT,
    });
    setComparison(null);
    setActionError("");
  }

  async function runAnalysis() {
    if (!primaryDocument) return;
    setIsAnalyzing(true);
    setActionError("");
    try {
      const result = await analyzeFn({
        data: { title: primaryDocument.name, text: primaryDocument.text },
      });
      setAnalysis(result);
      setActiveView("overview");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The review could not be completed.");
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function submitQuestion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = questionInput.trim();
    if (!primaryDocument || !question || isAsking) return;

    setIsAsking(true);
    setActionError("");
    try {
      const result = await askFn({
        data: { title: primaryDocument.name, text: primaryDocument.text, question },
      });
      setQuestionTurns((current) => [...current, { question, ...result }]);
      setQuestionInput("");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The answer could not be completed.");
    } finally {
      setIsAsking(false);
    }
  }

  async function runComparison() {
    if (!primaryDocument || !comparisonDocument || isComparing) return;
    setIsComparing(true);
    setActionError("");
    try {
      const result = await compareFn({
        data: {
          originalTitle: primaryDocument.name,
          originalText: primaryDocument.text,
          revisedTitle: comparisonDocument.name,
          revisedText: comparisonDocument.text,
        },
      });
      setComparison(result);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The versions could not be compared.");
    } finally {
      setIsComparing(false);
    }
  }

  function downloadReport() {
    if (!primaryDocument || !analysis) return;
    const markdown = createReport(primaryDocument, analysis, comparisonDocument, comparison);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = window.document.createElement("a");
    const safeName = primaryDocument.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-");
    anchor.href = objectUrl;
    anchor.download = `${safeName || "contract"}-review.md`;
    anchor.click();
    URL.revokeObjectURL(objectUrl);
  }

  function clearWorkspace() {
    setPrimaryDocument(null);
    setComparisonDocument(null);
    setAnalysis(null);
    setComparison(null);
    setQuestionTurns([]);
    setQuestionInput("");
    setActionError("");
    setActiveView("overview");
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1480px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Scale aria-hidden="true" className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Contract Analysis</p>
              <p className="text-xs text-muted-foreground">Review workspace</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 border-r border-border pr-3 text-xs text-muted-foreground sm:flex">
              <ShieldCheck aria-hidden="true" className="size-4 text-primary" />
              <span>Session-only review</span>
            </div>
            {primaryDocument ? (
              <Button
                aria-label="Clear this review"
                title="Clear this review"
                variant="ghost"
                size="icon"
                onClick={clearWorkspace}
              >
                <X aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1480px] grid-cols-1 lg:grid-cols-[238px_minmax(0,1fr)]">
        <aside className="border-b border-border bg-sidebar px-3 py-4 lg:min-h-[calc(100vh-4rem)] lg:border-b-0 lg:border-r lg:px-4 lg:py-7">
          <p className="mb-3 hidden px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground lg:block">
            Review tools
          </p>
          <nav aria-label="Contract review sections" className="flex gap-1 overflow-x-auto lg:flex-col">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const selected = activeView === item.key;
              return (
                <Button
                  key={item.key}
                  variant={selected ? "secondary" : "ghost"}
                  className={`shrink-0 justify-start gap-3 px-3 lg:w-full ${selected ? "text-primary" : "text-muted-foreground"}`}
                  aria-current={selected ? "page" : undefined}
                  onClick={() => setActiveView(item.key)}
                >
                  <Icon aria-hidden="true" className="size-4" />
                  <span>{item.label}</span>
                  {item.key === "risks" && highRiskCount > 0 ? (
                    <span className="ml-auto flex size-5 items-center justify-center rounded-full bg-risk-high/10 text-[10px] font-semibold text-risk-high">
                      {highRiskCount}
                    </span>
                  ) : null}
                </Button>
              );
            })}
          </nav>

          <div className="mt-8 hidden border-t border-sidebar-border pt-5 lg:block">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Current file
            </p>
            {primaryDocument ? (
              <div className="mt-3 flex items-start gap-3 px-3">
                <FileText aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="break-words text-xs font-medium leading-5">{primaryDocument.name}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{formatBytes(primaryDocument.size)}</p>
                </div>
              </div>
            ) : (
              <p className="mt-3 px-3 text-xs leading-5 text-muted-foreground">No document loaded</p>
            )}
          </div>

          <div className="mt-8 hidden border-t border-sidebar-border px-3 pt-5 text-xs leading-5 text-muted-foreground lg:block">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <Info aria-hidden="true" className="size-4 text-primary" />
              Private by default
            </div>
            <p className="mt-2">Files stay in this browser session and are not saved to the app.</p>
          </div>
        </aside>

        <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
          <div className="mx-auto max-w-5xl">
            <div className="mb-6 flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
              <div className="min-w-0">
                <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Workspace</span>
                  <ChevronRight aria-hidden="true" className="size-3" />
                  <span className="truncate">{primaryDocument?.name ?? "New review"}</span>
                </div>
                <h1 className="text-2xl font-semibold tracking-normal sm:text-3xl">Contract review</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                  Find key terms, assess potential issues, and verify every cited passage against the source.
                </p>
              </div>
              {primaryDocument ? (
                <Button onClick={() => void runAnalysis()} disabled={isAnalyzing || loadingTarget !== null}>
                  {isAnalyzing ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <Sparkles aria-hidden="true" className="size-4" />
                  )}
                  {analysis ? "Run review again" : "Analyze contract"}
                </Button>
              ) : null}
            </div>

            {actionError ? (
              <div role="alert" className="mb-5 flex items-start gap-3 border border-risk-high/30 bg-risk-high/5 px-4 py-3 text-sm text-risk-high">
                <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <p className="min-w-0 flex-1 leading-6">{actionError}</p>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Dismiss message"
                  title="Dismiss message"
                  className="-mr-2 -mt-2 shrink-0 text-risk-high"
                  onClick={() => setActionError("")}
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
            ) : null}

            {primaryDocument ? (
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-primary">
                    <FileText aria-hidden="true" className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium">{primaryDocument.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatBytes(primaryDocument.size)} · {primaryDocument.text.length.toLocaleString()} characters extracted
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={primaryInputRef}
                    className="sr-only"
                    type="file"
                    accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
                    aria-label="Choose a contract document"
                    onChange={(event) => onFileChange(event, "primary")}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={loadingTarget !== null}
                    onClick={() => primaryInputRef.current?.click()}
                  >
                    {loadingTarget === "primary" ? (
                      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                    ) : (
                      <Upload aria-hidden="true" className="size-4" />
                    )}
                    Replace
                  </Button>
                </div>
              </div>
            ) : null}

            {primaryDocument ? (
              <div role="tablist" aria-label="Review sections" className="mb-7 flex gap-1 overflow-x-auto border-b border-border pb-2">
                {NAV_ITEMS.map((item) => (
                  <Button
                    key={item.key}
                    role="tab"
                    aria-selected={activeView === item.key}
                    variant={activeView === item.key ? "secondary" : "ghost"}
                    size="sm"
                    className={`shrink-0 ${activeView === item.key ? "text-primary" : "text-muted-foreground"}`}
                    onClick={() => setActiveView(item.key)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            ) : null}

            {isAnalyzing ? (
              <div role="status" className="mb-5 flex items-center gap-3 border border-primary/20 bg-accent/60 px-4 py-3 text-sm text-primary">
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                <span>Reviewing the document and checking each source quotation…</span>
              </div>
            ) : null}

            {primaryDocument ? (
              <WorkspaceContent
                activeView={activeView}
                primaryDocument={primaryDocument}
                comparisonDocument={comparisonDocument}
                analysis={analysis}
                comparison={comparison}
                visibleClauses={visibleClauses}
                categoryFilter={categoryFilter}
                questionTurns={questionTurns}
                questionInput={questionInput}
                isAsking={isAsking}
                isComparing={isComparing}
                loadingTarget={loadingTarget}
                comparisonInputRef={comparisonInputRef}
                onCategoryFilter={setCategoryFilter}
                onQuestionInput={setQuestionInput}
                onQuestionSubmit={(event) => void submitQuestion(event)}
                onSuggestedQuestion={setQuestionInput}
                onComparisonFileChange={(event) => onFileChange(event, "comparison")}
                onComparisonDrop={(event) => onDrop(event, "comparison")}
                onChooseComparison={() => comparisonInputRef.current?.click()}
                onLoadSampleAgreement={loadSampleAgreement}
                onLoadSampleAmendment={loadSampleAmendment}
                onRunComparison={() => void runComparison()}
                onDownloadReport={downloadReport}
              />
            ) : (
              <UploadStart
                inputRef={primaryInputRef}
                loading={loadingTarget === "primary"}
                onFileChange={(event) => onFileChange(event, "primary")}
                onDrop={(event) => onDrop(event, "primary")}
                onLoadSample={loadSampleAgreement}
              />
            )}

            <footer className="mt-10 flex flex-col gap-2 border-t border-border pt-5 text-xs leading-5 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <p>AI results are informational, may be incomplete, and are not legal advice.</p>
              <p className="flex items-center gap-1.5">
                <ShieldCheck aria-hidden="true" className="size-3.5 text-primary" />
                Documents are not retained by this demo
              </p>
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}

interface UploadStartProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  loading: boolean;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  onLoadSample: () => void;
}

function UploadStart({ inputRef, loading, onFileChange, onDrop, onLoadSample }: UploadStartProps) {
  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1.35fr)_minmax(250px,0.65fr)]">
      <section aria-labelledby="upload-title">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-md bg-accent text-primary">
            <FileUp aria-hidden="true" className="size-5" />
          </div>
          <div>
            <h2 id="upload-title" className="text-lg font-semibold">Start with a contract</h2>
            <p className="text-sm text-muted-foreground">Choose a document to extract and review.</p>
          </div>
        </div>
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={onDrop}
          className="flex min-h-[285px] flex-col items-center justify-center border border-dashed border-primary/35 bg-card px-6 py-10 text-center transition-colors hover:border-primary/60 hover:bg-accent/30"
        >
          <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-accent text-primary">
            {loading ? (
              <LoaderCircle aria-hidden="true" className="size-6 animate-spin" />
            ) : (
              <Upload aria-hidden="true" className="size-6" />
            )}
          </div>
          <p className="text-base font-medium">{loading ? "Extracting document text…" : "Drop your contract here"}</p>
          <p className="mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
            PDF with selectable text, Word document, plain text, or Markdown.
          </p>
          <input
            ref={inputRef}
            className="sr-only"
            type="file"
            accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
            aria-label="Choose a contract document"
            onChange={onFileChange}
          />
          <Button className="mt-5" disabled={loading} onClick={() => inputRef.current?.click()}>
            <FileUp aria-hidden="true" className="size-4" />
            Browse files
          </Button>
          <p className="mt-4 text-xs text-muted-foreground">Maximum file size: 20 MB</p>
        </div>
      </section>

      <section className="border-t border-border pt-6 xl:border-l xl:border-t-0 xl:pl-8 xl:pt-0" aria-labelledby="sample-title">
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">Need a quick walkthrough?</p>
        <h2 id="sample-title" className="mt-2 text-lg font-semibold">Try a fictional agreement</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Load a sample services agreement to explore clause extraction, risk review, questions, comparison, and reporting.
        </p>
        <Button variant="outline" className="mt-5" onClick={onLoadSample}>
          <FileText aria-hidden="true" className="size-4" />
          Load sample agreement
        </Button>
        <div className="mt-8 space-y-4 border-t border-border pt-5 text-sm">
          <div className="flex items-start gap-3">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
            <p className="leading-6 text-muted-foreground">Documents stay in this browser session and are not saved to the app.</p>
          </div>
          <div className="flex items-start gap-3">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-risk-medium" />
            <p className="leading-6 text-muted-foreground">Scanned PDFs without selectable text need OCR, which is not included in this demo.</p>
          </div>
        </div>
      </section>
    </div>
  );
}

interface WorkspaceContentProps {
  activeView: WorkspaceView;
  primaryDocument: ContractDocument;
  comparisonDocument: ContractDocument | null;
  analysis: ContractAnalysis | null;
  comparison: ContractComparison | null;
  visibleClauses: ContractAnalysis["clauses"];
  categoryFilter: string;
  questionTurns: QuestionTurn[];
  questionInput: string;
  isAsking: boolean;
  isComparing: boolean;
  loadingTarget: UploadTarget | null;
  comparisonInputRef: React.RefObject<HTMLInputElement | null>;
  onCategoryFilter: (category: string) => void;
  onQuestionInput: (question: string) => void;
  onQuestionSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onSuggestedQuestion: (question: string) => void;
  onComparisonFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onComparisonDrop: (event: DragEvent<HTMLDivElement>) => void;
  onChooseComparison: () => void;
  onLoadSampleAgreement: () => void;
  onLoadSampleAmendment: () => void;
  onRunComparison: () => void;
  onDownloadReport: () => void;
}

function WorkspaceContent(props: WorkspaceContentProps) {
  const {
    activeView,
    primaryDocument,
    comparisonDocument,
    analysis,
    comparison,
    visibleClauses,
    categoryFilter,
    questionTurns,
    questionInput,
    isAsking,
    isComparing,
    loadingTarget,
    comparisonInputRef,
    onCategoryFilter,
    onQuestionInput,
    onQuestionSubmit,
    onSuggestedQuestion,
    onComparisonFileChange,
    onComparisonDrop,
    onChooseComparison,
    onLoadSampleAgreement,
    onLoadSampleAmendment,
    onRunComparison,
    onDownloadReport,
  } = props;

  switch (activeView) {
    case "overview":
      return <OverviewView document={primaryDocument} analysis={analysis} />;
    case "clauses":
      return (
        <ClausesView
          clauses={visibleClauses}
          analysis={analysis}
          categoryFilter={categoryFilter}
          onCategoryFilter={onCategoryFilter}
        />
      );
    case "risks":
      return <RisksView analysis={analysis} />;
    case "gaps":
      return <MissingProvisionsView analysis={analysis} />;
    case "ask":
      return (
        <QuestionView
          document={primaryDocument}
          turns={questionTurns}
          question={questionInput}
          busy={isAsking}
          onQuestionChange={onQuestionInput}
          onSubmit={onQuestionSubmit}
          onSuggestedQuestion={onSuggestedQuestion}
        />
      );
    case "compare":
      return (
        <CompareView
          primaryDocument={primaryDocument}
          comparisonDocument={comparisonDocument}
          comparison={comparison}
          busy={isComparing}
          loading={loadingTarget === "comparison"}
          inputRef={comparisonInputRef}
          onFileChange={onComparisonFileChange}
          onDrop={onComparisonDrop}
          onChooseFile={onChooseComparison}
          onLoadSampleAgreement={onLoadSampleAgreement}
          onLoadSampleAmendment={onLoadSampleAmendment}
          onCompare={onRunComparison}
        />
      );
    case "report":
      return (
        <ReportView
          document={primaryDocument}
          analysis={analysis}
          comparisonDocument={comparisonDocument}
          comparison={comparison}
          onDownload={onDownloadReport}
        />
      );
  }
}

function OverviewView({ document, analysis }: { document: ContractDocument; analysis: ContractAnalysis | null }) {
  if (!analysis) {
    return (
      <section className="border-y border-border py-8">
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-primary">Document ready</p>
        <h2 className="mt-2 text-xl font-semibold">Run a source-grounded review</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          The document text has been extracted. The review will identify clauses and potential concerns, then check every quotation against this file.
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <CapabilityNote icon={BookOpen} title="Clause extraction" detail="Payment, termination, liability, and more" />
          <CapabilityNote icon={AlertTriangle} title="Risk review" detail="Potential issues with source text" />
          <CapabilityNote icon={MessageCircle} title="Ask questions" detail="Answers with verified quotations" />
        </div>
        <p className="mt-6 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
          <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          Analysis is assistive, can be incomplete, and does not replace a qualified legal review.
        </p>
      </section>
    );
  }

  const count = analysis.risks.length;
  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric label="Clauses extracted" value={analysis.clauses.length} icon={BookOpen} tone="primary" />
        <Metric label="Potential risks" value={count} icon={AlertTriangle} tone={count > 0 ? "medium" : "low"} />
        <Metric label="Review questions" value={analysis.missingProvisions.length} icon={CircleAlert} tone="medium" />
      </div>

      <section className="border-b border-border pb-7">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles aria-hidden="true" className="size-4 text-primary" />
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-primary">Executive summary</p>
        </div>
        <h2 className="text-lg font-semibold">{document.name}</h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground">{analysis.summary.overview || "No summary was returned."}</p>
        <div className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <SummaryFact label="Parties" value={analysis.summary.parties.join(" · ")} />
          <SummaryFact label="Purpose" value={analysis.summary.purpose} />
          <SummaryFact label="Effective date" value={analysis.summary.effectiveDate} />
          <SummaryFact label="Term" value={analysis.summary.term} />
          <SummaryFact label="Payment" value={analysis.summary.paymentTerms} />
          <SummaryFact label="Termination" value={analysis.summary.terminationTerms} />
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">First findings</p>
            <h2 className="mt-1 text-lg font-semibold">Extracted clauses</h2>
          </div>
          <p className="text-xs text-muted-foreground">{analysis.clauses.length} source-checked</p>
        </div>
        {analysis.clauses.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {analysis.clauses.slice(0, 4).map((clause) => (
              <ClauseCard key={`${clause.category}-${clause.evidence.start}`} clause={clause} />
            ))}
          </div>
        ) : (
          <p className="border-y border-border py-5 text-sm text-muted-foreground">No source-backed clauses were returned for this document.</p>
        )}
      </section>

      <section className="border-t border-border pt-6">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck aria-hidden="true" className="size-4 text-primary" />
          <h2 className="text-base font-semibold">Source verification</h2>
        </div>
        <p className="text-sm leading-6 text-muted-foreground">
          Quotations shown in clauses and risk flags were matched against the extracted text. Unsupported quotations are withheld; missing-provision checks remain questions for human review.
        </p>
      </section>
    </div>
  );
}

function CapabilityNote({ icon: Icon, title, detail }: { icon: typeof BookOpen; title: string; detail: string }) {
  return (
    <div className="flex items-start gap-3 border-t border-border pt-4">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: typeof BookOpen;
  tone: "primary" | "high" | "medium" | "low";
}) {
  const toneClass =
    tone === "high"
      ? "text-risk-high bg-risk-high/10"
      : tone === "medium"
        ? "text-risk-medium bg-risk-medium/10"
        : tone === "low"
          ? "text-risk-low bg-risk-low/10"
          : "text-primary bg-accent";
  return (
    <div className="flex items-center gap-3 border border-border bg-card px-4 py-4">
      <div className={`flex size-9 shrink-0 items-center justify-center rounded-md ${toneClass}`}>
        <Icon aria-hidden="true" className="size-4" />
      </div>
      <div>
        <p className="text-xl font-semibold leading-none">{value}</p>
        <p className="mt-1.5 text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

function SummaryFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 border-l-2 border-border pl-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm leading-5">{value || "Not located in the document"}</p>
    </div>
  );
}

function ClausesView({
  clauses,
  analysis,
  categoryFilter,
  onCategoryFilter,
}: {
  clauses: ContractAnalysis["clauses"];
  analysis: ContractAnalysis | null;
  categoryFilter: string;
  onCategoryFilter: (category: string) => void;
}) {
  if (!analysis) return <AnalysisPending />;
  const filters = ["All", ...CLAUSE_CATEGORIES];
  return (
    <section>
      <SectionHeading eyebrow="Extracted terms" title="Clauses" detail={`${analysis.clauses.length} passages verified against the source text`} />
      <div className="mb-5 flex gap-2 overflow-x-auto pb-2">
        {filters.map((filter) => (
          <Button
            key={filter}
            size="sm"
            variant={categoryFilter === filter ? "secondary" : "outline"}
            className="shrink-0"
            aria-pressed={categoryFilter === filter}
            onClick={() => onCategoryFilter(filter)}
          >
            {filter}
          </Button>
        ))}
      </div>
      {clauses.length > 0 ? (
        <div className="space-y-3">
          {clauses.map((clause) => (
            <ClauseCard key={`${clause.category}-${clause.evidence.start}`} clause={clause} />
          ))}
        </div>
      ) : (
        <p className="border-y border-border py-6 text-sm text-muted-foreground">No verified clauses match this view.</p>
      )}
    </section>
  );
}

function ClauseCard({ clause }: { clause: ContractAnalysis["clauses"][number] }) {
  return (
    <article className="border border-border bg-card px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-primary">{clause.category}</p>
          <h3 className="mt-1 text-base font-semibold">{clause.title}</h3>
        </div>
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-risk-low">
          <Check aria-hidden="true" className="size-3.5" /> Source verified
        </span>
      </div>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{clause.detail}</p>
      <EvidenceBlock evidence={clause.evidence} />
    </article>
  );
}

function RisksView({ analysis }: { analysis: ContractAnalysis | null }) {
  if (!analysis) return <AnalysisPending />;
  const risks = [...analysis.risks].sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
  return (
    <section>
      <SectionHeading eyebrow="Human review recommended" title="Potential risk flags" detail="Every flag below includes a quotation checked against the uploaded text." />
      {risks.length > 0 ? (
        <div className="space-y-3">
          {risks.map((risk) => (
            <article key={`${risk.title}-${risk.evidence.start}`} className="border border-border bg-card px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{risk.category}</p>
                  <h3 className="mt-1 text-base font-semibold">{risk.title}</h3>
                </div>
                <SeverityLabel severity={risk.severity} />
              </div>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{risk.explanation}</p>
              <div className="mt-4 flex items-start gap-2 border-t border-border pt-3 text-sm leading-6">
                <ArrowUpRight aria-hidden="true" className="mt-1 size-4 shrink-0 text-primary" />
                <p><span className="font-medium">Review action: </span>{risk.reviewAction}</p>
              </div>
              <EvidenceBlock evidence={risk.evidence} />
            </article>
          ))}
        </div>
      ) : (
        <div className="flex items-start gap-3 border-y border-border py-6">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 text-risk-low" />
          <div>
            <p className="text-sm font-medium">No source-backed risk flags returned</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">This is not proof that the agreement has no risk. A qualified reviewer should still assess the full contract.</p>
          </div>
        </div>
      )}
    </section>
  );
}

function MissingProvisionsView({ analysis }: { analysis: ContractAnalysis | null }) {
  if (!analysis) return <AnalysisPending />;
  return (
    <section>
      <SectionHeading eyebrow="Confirm before relying on this" title="Potentially missing provisions" detail="These are review questions, not definitive findings that a clause is absent." />
      {analysis.missingProvisions.length > 0 ? (
        <div className="divide-y divide-border border-y border-border">
          {analysis.missingProvisions.map((item, index) => (
            <article key={`${item.title}-${index}`} className="grid gap-3 py-5 sm:grid-cols-[minmax(0,0.35fr)_minmax(0,0.65fr)]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{item.category}</p>
                <h3 className="mt-1 text-base font-semibold">{item.title}</h3>
              </div>
              <div>
                <p className="text-sm leading-6 text-muted-foreground">{item.reason}</p>
                <p className="mt-3 flex items-start gap-2 text-sm leading-6">
                  <MessageCircle aria-hidden="true" className="mt-1 size-4 shrink-0 text-primary" />
                  <span><span className="font-medium">Ask: </span>{item.reviewQuestion}</span>
                </p>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="border-y border-border py-6 text-sm text-muted-foreground">No potential gaps were returned. This does not confirm that all important provisions are present.</p>
      )}
    </section>
  );
}

function QuestionView({
  document,
  turns,
  question,
  busy,
  onQuestionChange,
  onSubmit,
  onSuggestedQuestion,
}: {
  document: ContractDocument;
  turns: QuestionTurn[];
  question: string;
  busy: boolean;
  onQuestionChange: (question: string) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onSuggestedQuestion: (question: string) => void;
}) {
  return (
    <section>
      <SectionHeading eyebrow="Document-scoped answers" title="Ask this contract" detail={`Answers are limited to ${document.name} and shown with verified source text.`} />
      <div className="mb-6 flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((suggestion) => (
          <Button key={suggestion} size="sm" variant="outline" onClick={() => onSuggestedQuestion(suggestion)}>
            {suggestion}
          </Button>
        ))}
      </div>
      <form onSubmit={onSubmit} className="border border-border bg-card p-3">
        <label className="sr-only" htmlFor="contract-question">Ask a question about this contract</label>
        <textarea
          id="contract-question"
          value={question}
          maxLength={1500}
          onChange={(event) => onQuestionChange(event.currentTarget.value)}
          placeholder="Ask about a payment deadline, obligation, or clause…"
          rows={3}
          className="w-full resize-y border-0 bg-transparent px-2 py-2 text-sm leading-6 outline-none placeholder:text-muted-foreground focus-visible:ring-0"
        />
        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
          <p className="text-xs text-muted-foreground">Only this document is used for the answer.</p>
          <Button type="submit" size="sm" disabled={busy || question.trim().length === 0}>
            {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <MessageCircle aria-hidden="true" className="size-4" />}
            Ask
          </Button>
        </div>
      </form>
      {turns.length > 0 ? (
        <div className="mt-7 space-y-6">
          {turns.map((turn, index) => (
            <article key={`${turn.question}-${index}`} className="border-b border-border pb-6">
              <p className="flex items-start gap-2 text-sm font-medium">
                <MessageCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                {turn.question}
              </p>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{turn.answer}</p>
              {turn.evidence.map((evidence) => (
                <EvidenceBlock key={`${evidence.start}-${evidence.end}`} evidence={evidence} />
              ))}
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function CompareView({
  primaryDocument,
  comparisonDocument,
  comparison,
  busy,
  loading,
  inputRef,
  onFileChange,
  onDrop,
  onChooseFile,
  onLoadSampleAgreement,
  onLoadSampleAmendment,
  onCompare,
}: {
  primaryDocument: ContractDocument;
  comparisonDocument: ContractDocument | null;
  comparison: ContractComparison | null;
  busy: boolean;
  loading: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  onChooseFile: () => void;
  onLoadSampleAgreement: () => void;
  onLoadSampleAmendment: () => void;
  onCompare: () => void;
}) {
  return (
    <section>
      <SectionHeading eyebrow="Version review" title="Compare contracts" detail="Added, removed, and modified passages are matched to the version they came from." />
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <DocumentColumn label="Original" document={primaryDocument} />
        <div className="border border-border bg-card px-4 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Revised version</p>
          {comparisonDocument ? (
            <div className="mt-3 flex items-start gap-3">
              <FileText aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="break-words text-sm font-medium">{comparisonDocument.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">{formatBytes(comparisonDocument.size)}</p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Add a second version to begin.</p>
          )}
        </div>
      </div>
      <div className="mb-7 flex flex-wrap gap-2">
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
          aria-label="Choose a revised contract version"
          onChange={onFileChange}
        />
        <Button variant="outline" onClick={onChooseFile} disabled={loading}>
          {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Plus aria-hidden="true" className="size-4" />}
          Add revised version
        </Button>
        <Button variant="ghost" onClick={onLoadSampleAmendment}>
          <FileText aria-hidden="true" className="size-4" />
          Use sample amendment
        </Button>
      </div>
      {comparisonDocument ? (
        <Button onClick={onCompare} disabled={busy}>
          {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <ArrowLeftRight aria-hidden="true" className="size-4" />}
          Compare versions
        </Button>
      ) : null}
      <div onDragOver={(event) => event.preventDefault()} onDrop={onDrop} className="mt-6 border-t border-border pt-6">
        {comparison ? (
          <div>
            <p className="text-sm leading-6 text-muted-foreground">{comparison.summary}</p>
            {comparison.changes.length > 0 ? (
              <div className="mt-5 space-y-3">
                {comparison.changes.map((change, index) => (
                  <ChangeCard key={`${change.title}-${index}`} change={change} />
                ))}
              </div>
            ) : (
              <p className="mt-5 border-y border-border py-5 text-sm text-muted-foreground">No source-backed changes could be verified.</p>
            )}
          </div>
        ) : (
          <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
            <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            Comparisons are informational. Verify important changes in both original documents before acting.
          </p>
        )}
      </div>
      {!comparisonDocument ? (
        <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          <ArrowDown aria-hidden="true" className="size-3.5" />
          You can also drop the revised file anywhere in this section.
        </p>
      ) : null}
      <span className="sr-only">Original file: {primaryDocument.name}</span>
    </section>
  );
}

function DocumentColumn({ label, document }: { label: string; document: ContractDocument }) {
  return (
    <div className="border border-border bg-card px-4 py-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
      <div className="mt-3 flex items-start gap-3">
        <FileText aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="break-words text-sm font-medium">{document.name}</p>
          <p className="mt-1 text-xs text-muted-foreground">{formatBytes(document.size)}</p>
        </div>
      </div>
    </div>
  );
}

function ChangeCard({ change }: { change: ContractComparison["changes"][number] }) {
  const icon = change.type === "added" ? Plus : change.type === "removed" ? Minus : ArrowLeftRight;
  const Icon = icon;
  const changeLabel = change.type === "added" ? "Added" : change.type === "removed" ? "Removed" : "Modified";
  return (
    <article className="border border-border bg-card px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-accent text-primary">
            <Icon aria-hidden="true" className="size-4" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{changeLabel} · {change.category}</p>
            <h3 className="mt-1 text-base font-semibold">{change.title}</h3>
          </div>
        </div>
        {change.severity !== "none" ? <SeverityLabel severity={change.severity} /> : null}
      </div>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{change.explanation}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <ComparisonEvidence label="Original wording" evidence={change.oldEvidence} empty="No quoted wording removed" />
        <ComparisonEvidence label="Revised wording" evidence={change.newEvidence} empty="No quoted wording added" />
      </div>
      <p className="mt-3 flex items-start gap-2 border-t border-border pt-3 text-sm leading-6">
        <ArrowUpRight aria-hidden="true" className="mt-1 size-4 shrink-0 text-primary" />
        <span><span className="font-medium">Review: </span>{change.reviewAction}</span>
      </p>
    </article>
  );
}

function ComparisonEvidence({ label, evidence, empty }: { label: string; evidence: SourceEvidence | null; empty: string }) {
  return (
    <div className="min-w-0 border-l-2 border-border pl-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
      {evidence ? (
        <>
          <p className="mt-2 break-words font-serif text-sm leading-6">“{evidence.quote}”</p>
          <p className="mt-2 text-[10px] text-muted-foreground">Source characters {evidence.start + 1}–{evidence.end}</p>
        </>
      ) : (
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{empty}</p>
      )}
    </div>
  );
}

function ReportView({
  document,
  analysis,
  comparisonDocument,
  comparison,
  onDownload,
}: {
  document: ContractDocument;
  analysis: ContractAnalysis | null;
  comparisonDocument: ContractDocument | null;
  comparison: ContractComparison | null;
  onDownload: () => void;
}) {
  if (!analysis) return <AnalysisPending />;
  return (
    <section>
      <SectionHeading eyebrow="Exportable review" title="Analysis report" detail="A portable Markdown report with summaries, findings, and source quotations." />
      <div className="my-6 flex flex-wrap items-center justify-between gap-4 border-y border-border py-5">
        <div className="flex min-w-0 items-start gap-3">
          <FileCheck2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="break-words text-sm font-medium">{document.name}</p>
            <p className="mt-1 text-xs text-muted-foreground">{analysis.clauses.length} clauses · {analysis.risks.length} risk flags · {analysis.missingProvisions.length} review questions</p>
          </div>
        </div>
        <Button onClick={onDownload}>
          <Download aria-hidden="true" className="size-4" />
          Download report
        </Button>
      </div>
      <div className="space-y-5">
        <SummaryFact label="Executive summary" value={analysis.summary.overview} />
        <SummaryFact label="Parties" value={analysis.summary.parties.join(" · ")} />
        {comparison && comparisonDocument ? (
          <SummaryFact label="Compared version" value={`${comparisonDocument.name} · ${comparison.changes.length} verified changes`} />
        ) : null}
        <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
          <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          The report is informational assistance and should be reviewed by a qualified professional.
        </p>
      </div>
    </section>
  );
}

function AnalysisPending() {
  return (
    <div className="border-y border-border py-8">
      <div className="flex items-start gap-3">
        <Sparkles aria-hidden="true" className="mt-0.5 size-5 text-primary" />
        <div>
          <h2 className="text-base font-semibold">Run the contract review first</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">Clause findings and risks will appear here after the document is analyzed.</p>
        </div>
      </div>
    </div>
  );
}

function SectionHeading({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) {
  return (
    <div className="mb-6">
      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-primary">{eyebrow}</p>
      <h2 className="mt-1 text-xl font-semibold">{title}</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{detail}</p>
    </div>
  );
}

function EvidenceBlock({ evidence }: { evidence: SourceEvidence }) {
  return (
    <blockquote className="mt-4 border-l-2 border-primary/45 pl-3">
      <p className="break-words font-serif text-sm leading-6">“{evidence.quote}”</p>
      <footer className="mt-2 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.05em] text-muted-foreground">
        <Check aria-hidden="true" className="size-3 text-risk-low" />
        Source characters {evidence.start + 1}–{evidence.end}
      </footer>
    </blockquote>
  );
}

function SeverityLabel({ severity }: { severity: "high" | "medium" | "low" | "none" }) {
  if (severity === "none") return null;
  const classes =
    severity === "high"
      ? "bg-risk-high/10 text-risk-high"
      : severity === "medium"
        ? "bg-risk-medium/10 text-risk-medium"
        : "bg-risk-low/10 text-risk-low";
  return (
    <span className={`shrink-0 rounded-sm px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] ${classes}`}>
      {severity} attention
    </span>
  );
}

function createReport(
  document: ContractDocument,
  analysis: ContractAnalysis,
  comparisonDocument: ContractDocument | null,
  comparison: ContractComparison | null,
): string {
  const clauses = analysis.clauses
    .map((clause) => `### ${clause.title} — ${clause.category}\n\n${clause.detail}\n\n> ${clause.evidence.quote}\n\nSource characters ${clause.evidence.start + 1}–${clause.evidence.end}`)
    .join("\n\n");
  const risks = analysis.risks
    .map((risk) => `### ${risk.title} — ${risk.severity.toUpperCase()}\n\n${risk.explanation}\n\nReview: ${risk.reviewAction}\n\n> ${risk.evidence.quote}\n\nSource characters ${risk.evidence.start + 1}–${risk.evidence.end}`)
    .join("\n\n");
  const gaps = analysis.missingProvisions
    .map((item) => `- **${item.title} (${item.category}):** ${item.reason} Review question: ${item.reviewQuestion}`)
    .join("\n");
  const changes = comparison?.changes
    .map((change) => `### ${change.type.toUpperCase()}: ${change.title}\n\n${change.explanation}\n\nOriginal evidence: ${change.oldEvidence?.quote ?? "None"}\n\nRevised evidence: ${change.newEvidence?.quote ?? "None"}\n\nReview: ${change.reviewAction}`)
    .join("\n\n");

  return [
    `# Contract review: ${document.name}`,
    `\nGenerated in this browser session. AI results are informational and not legal advice.\n`,
    `## Executive summary\n\n${analysis.summary.overview}`,
    `\n## Parties\n\n${analysis.summary.parties.join("; ") || "Not located"}`,
    `\n## Key dates and terms\n\n- Purpose: ${analysis.summary.purpose || "Not located"}\n- Effective date: ${analysis.summary.effectiveDate || "Not located"}\n- Term: ${analysis.summary.term || "Not located"}\n- Payment: ${analysis.summary.paymentTerms || "Not located"}\n- Termination: ${analysis.summary.terminationTerms || "Not located"}`,
    `\n## Extracted clauses\n\n${clauses || "No source-verified clauses were returned."}`,
    `\n## Potential risk flags\n\n${risks || "No source-verified risk flags were returned."}`,
    `\n## Potentially missing provisions\n\n${gaps || "No review questions were returned."}`,
    comparison && comparisonDocument
      ? `\n## Version comparison: ${comparisonDocument.name}\n\n${comparison.summary}\n\n${changes || "No source-verified changes were returned."}`
      : "",
    "\n---\nThis report is assistive analysis, not legal advice. Have a qualified professional review the original document.",
  ].join("\n");
}

function severityRank(severity: "high" | "medium" | "low"): number {
  if (severity === "high") return 0;
  if (severity === "medium") return 1;
  return 2;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}