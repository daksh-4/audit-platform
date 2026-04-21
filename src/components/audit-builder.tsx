"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Trash2, ShieldAlert, Calendar, FileText, CheckSquare, ListChecks, Hash, MapPin, Sparkles, ToggleLeft, Edit3, Type, X, Download, Upload, Save, FolderOpen, CheckCircle2, Link2, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

// --- TYPES ---
type BlockType = "SHORT_TEXT" | "LONG_TEXT" | "NUMBER" | "DATE" | "YES_NO" | "OPTIONS_SINGLE" | "OPTIONS_MULTIPLE" | "ADDRESS";

interface ResponseBlock {
  id: string;
  type: BlockType;
  label: string;
  options?: string[];
  required: boolean;
}

interface Question {
  id: string;
  type?: "QUESTION" | "PAGE_BREAK";
  title: string;
  blocks: ResponseBlock[];
  isDesigning: boolean;
  required?: boolean;
  justification?: string;
}

// --- STANDARD BANK ---
const SPECIALTY_BANKS: Record<string, { id: string, keywords: string[], title: string, blocks: Omit<ResponseBlock, "id">[] }[]> = {
  rheumatology: [
    {
      id: "mskhq",
      keywords: ["msk", "mskhq", "musculoskeletal", "health", "rheumatology", "stiffness"],
      title: "MSK-HQ (Musculoskeletal Health Questionnaire)",
      blocks: [
        { type: "OPTIONS_SINGLE", label: "Severity of pain/stiffness in the day", required: true, options: ["Not at all", "Slightly", "Moderately", "Very", "Extremely"] },
        { type: "OPTIONS_SINGLE", label: "Interference with sleep", required: true, options: ["Not at all", "Slightly", "Moderately", "Very", "Extremely"] },
      ]
    }
  ],
  surgery: [
    {
      id: "asa",
      keywords: ["asa", "grade", "classification", "physical", "status", "fitness"],
      title: "ASA Physical Status Classification",
      blocks: [
        { type: "OPTIONS_SINGLE", label: "ASA Grade", required: true, options: ["I - Normal healthy patient", "II - Mild systemic disease", "III - Severe systemic disease", "IV - Severe systemic life threat", "V - Moribund patient", "VI - Declared brain-dead"] }
      ]
    }
  ],
  general: [
    {
      id: "pain_vas",
      keywords: ["pain", "vas", "analog", "score", "ache"],
      title: "Visual Analog Scale for Pain (0-10)",
      blocks: [
        { type: "NUMBER", label: "Pain Score (0 = No Pain, 10 = Worst Pain)", required: true }
      ]
    }
  ]
};

const BLOCK_ICONS: Record<BlockType, React.ComponentType<{ className?: string }>> = {
  SHORT_TEXT: Type,
  LONG_TEXT: FileText,
  NUMBER: Hash,
  DATE: Calendar,
  YES_NO: ToggleLeft,
  ADDRESS: MapPin,
  OPTIONS_SINGLE: CheckSquare,
  OPTIONS_MULTIPLE: ListChecks,
};

const BLOCK_LABELS: Record<BlockType, string> = {
  SHORT_TEXT: "Short Text",
  LONG_TEXT: "Paragraph",
  NUMBER: "Number Input",
  DATE: "Date Selector",
  YES_NO: "Yes / No Toggle",
  ADDRESS: "Full Address Block",
  OPTIONS_SINGLE: "Single Choice",
  OPTIONS_MULTIPLE: "Multiple Choice",
};

const GLOBAL_DRAFT_KEY = "audit-builder-draft";

function storageKey(auditId: string | null): string {
  return auditId ? `audit-draft-${auditId}` : GLOBAL_DRAFT_KEY;
}

function loadDraft(auditId: string | null): { auditTitle: string; specialty: string; questions: Question[] } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(storageKey(auditId));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function formatSavedAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return date.toLocaleDateString();
}

type ServerAuditRow = {
  id: string;
  title: string;
  clinicalDomain: string;
  status: "DRAFT" | "PUBLISHED";
  updatedAt: string;
};

type AuditStatus = "DRAFT" | "PUBLISHED";

export function AuditBuilder() {
  const [draft] = useState(() => loadDraft(null));
  const [activeTab, setActiveTab] = useState("metadata");
  const [auditTitle, setAuditTitle] = useState(draft?.auditTitle ?? "");
  const [specialty, setSpecialty] = useState(draft?.specialty ?? "general");
  const [questions, setQuestions] = useState<Question[]>(draft?.questions ?? []);
  const [auditId, setAuditId] = useState<string | null>(null);
  const [status, setStatus] = useState<AuditStatus>("DRAFT");
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [loadDialogOpen, setLoadDialogOpen] = useState(false);
  const [serverAudits, setServerAudits] = useState<ServerAuditRow[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [initialLoading, setInitialLoading] = useState(false);
  const isFirstRender = useRef(true);
  const didBoot = useRef(false);
  const dirtyRef = useRef(false);

  // Load audit from URL param on first mount
  useEffect(() => {
    if (didBoot.current) return;
    didBoot.current = true;
    const params = new URLSearchParams(window.location.search);
    const urlId = params.get("id");
    if (!urlId) return;
    setInitialLoading(true);
    (async () => {
      try {
        const res = await fetch(`/api/audits/${urlId}`);
        if (!res.ok) {
          toast.error("Couldn't load that audit.");
          return;
        }
        const data = await res.json();
        setAuditTitle(data.title ?? "");
        setSpecialty(data.clinicalDomain ?? "general");
        setQuestions((data.questions ?? []).map((q: Question) => ({ ...q, isDesigning: false })));
        setAuditId(data.id);
        setStatus(data.status);
        localStorage.removeItem(GLOBAL_DRAFT_KEY);
      } catch {
        toast.error("Couldn't load that audit. Check your connection.");
      } finally {
        setInitialLoading(false);
      }
    })();
  }, []);

  // Autosave to localStorage on every change (skip the initial render)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    dirtyRef.current = true;
    localStorage.setItem(storageKey(auditId), JSON.stringify({ auditTitle, specialty, questions }));
  }, [auditTitle, specialty, questions, auditId]);

  const isPublished = status === "PUBLISHED";

  const totalBlocks = questions.reduce((sum, q) => sum + q.blocks.length, 0);
  const structuredBlocks = questions.reduce((sum, q) => sum + q.blocks.filter((b) => b.type !== "SHORT_TEXT" && b.type !== "LONG_TEXT").length, 0);
  const structuredPercentage = totalBlocks === 0 ? 0 : Math.round((structuredBlocks / totalBlocks) * 100);

  const addQuestion = () => {
    setQuestions([...questions, { id: crypto.randomUUID(), type: "QUESTION", title: "", blocks: [], isDesigning: false, required: true }]);
  };

  const addPageBreak = () => {
    setQuestions([...questions, { id: crypto.randomUUID(), type: "PAGE_BREAK", title: "New Page Break", blocks: [], isDesigning: false }]);
  };

  const updateQuestion = (id: string, updates: Partial<Question>) => {
    setQuestions(questions.map((q) => (q.id === id ? { ...q, ...updates } : q)));
  };

  const deleteQuestion = (id: string) => {
    setQuestions(questions.filter((q) => q.id !== id));
  };

  const handleSaveData = () => {
    const data = {
      title: auditTitle,
      specialty: specialty,
      questions: questions,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${auditTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'audit_template'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        if (data.title !== undefined) setAuditTitle(data.title);
        if (data.specialty) setSpecialty(data.specialty);
        if (data.questions) setQuestions(data.questions);
      } catch (err) {
        console.error("Failed to parse JSON file", err);
        toast.error("Failed to load template data.");
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // reset so the same file can be selected again
  };

  const serverPayload = useCallback(() => ({
    title: auditTitle.trim(),
    clinicalDomain: specialty,
    questions: questions.map((q) => ({
      id: q.id,
      type: q.type ?? "QUESTION",
      title: q.title,
      required: q.required,
      justification: q.justification,
      blocks: q.blocks.map((b) => ({
        id: b.id,
        type: b.type,
        label: b.label,
        required: b.required,
        options: b.options,
      })),
    })),
  }), [auditTitle, specialty, questions]);

  const handleSaveToServer = useCallback(async () => {
    if (isSaving) return;
    if (isPublished) {
      toast.error("Unpublish before editing this audit.");
      return;
    }
    if (!auditTitle.trim()) {
      toast.error("Add a title before saving.");
      return;
    }
    setIsSaving(true);
    try {
      const payload = serverPayload();
      if (auditId) {
        const res = await fetch(`/api/audits/${auditId}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: "Save failed" }));
          toast.error(err.error ?? "Couldn't save. Your draft is kept on this device.");
          return;
        }
        dirtyRef.current = false;
        setLastSavedAt(new Date());
        toast.success("Saved");
      } else {
        const res = await fetch(`/api/audits`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: "Save failed" }));
          toast.error(err.error ?? "Couldn't save. Your draft is kept on this device.");
          return;
        }
        const { id } = await res.json();
        setAuditId(id);
        dirtyRef.current = false;
        setLastSavedAt(new Date());
        // Move the URL to reflect the new id so a refresh lands on the same audit
        const url = new URL(window.location.href);
        url.searchParams.set("id", id);
        window.history.replaceState(null, "", url.toString());
        // Clear the unscoped draft; future writes land in the scoped key
        localStorage.removeItem(GLOBAL_DRAFT_KEY);
        toast.success("Saved");
      }
    } catch {
      toast.error("Couldn't save. Your draft is kept on this device.");
    } finally {
      setIsSaving(false);
    }
  }, [auditId, auditTitle, isPublished, isSaving, serverPayload]);

  // Periodic autosave every 10s when linked and dirty
  useEffect(() => {
    if (!auditId || isPublished) return;
    const id = window.setInterval(() => {
      if (dirtyRef.current && !isSaving) {
        handleSaveToServer();
      }
    }, 10_000);
    return () => window.clearInterval(id);
  }, [auditId, isPublished, isSaving, handleSaveToServer]);

  const openLoadDialog = useCallback(async () => {
    setLoadDialogOpen(true);
    setLoadingList(true);
    try {
      const res = await fetch(`/api/audits`);
      if (!res.ok) {
        toast.error("Couldn't load your audits.");
        setServerAudits([]);
        return;
      }
      const data = await res.json();
      setServerAudits(data.audits ?? []);
    } catch {
      toast.error("Couldn't reach the server.");
    } finally {
      setLoadingList(false);
    }
  }, []);

  const handleLoadAudit = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/audits/${id}`);
      if (!res.ok) {
        toast.error("Couldn't load that audit.");
        return;
      }
      const data = await res.json();
      setAuditTitle(data.title ?? "");
      setSpecialty(data.clinicalDomain ?? "general");
      setQuestions((data.questions ?? []).map((q: Question) => ({ ...q, isDesigning: false })));
      setAuditId(data.id);
      setStatus(data.status);
      setLastSavedAt(new Date(data.updatedAt));
      localStorage.removeItem(GLOBAL_DRAFT_KEY);
      const url = new URL(window.location.href);
      url.searchParams.set("id", id);
      window.history.replaceState(null, "", url.toString());
      setLoadDialogOpen(false);
      toast.success("Loaded");
    } catch {
      toast.error("Couldn't load that audit.");
    }
  }, []);

  const handleNewAudit = useCallback(() => {
    setAuditId(null);
    setStatus("DRAFT");
    setAuditTitle("");
    setSpecialty("general");
    setQuestions([]);
    setLastSavedAt(null);
    dirtyRef.current = false;
    localStorage.removeItem(GLOBAL_DRAFT_KEY);
    const url = new URL(window.location.href);
    url.searchParams.delete("id");
    window.history.replaceState(null, "", url.toString());
    setActiveTab("metadata");
  }, []);

  const handlePublish = useCallback(async () => {
    if (!auditId) {
      toast.error("Save your audit before publishing.");
      return;
    }
    setIsPublishing(true);
    try {
      const res = await fetch(`/api/audits/${auditId}/publish`, { method: "POST" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Publish failed" }));
        type Issue = { field?: string; message: string };
        const issues = err.issues as Issue[] | undefined;
        if (issues && issues.length > 0) {
          toast.error(issues[0].message);
        } else {
          toast.error(err.error ?? "Publish failed");
        }
        return;
      }
      setStatus("PUBLISHED");
      toast.success("Published");
    } catch {
      toast.error("Couldn't publish. Try again.");
    } finally {
      setIsPublishing(false);
    }
  }, [auditId]);

  const handleUnpublish = useCallback(async () => {
    if (!auditId) return;
    setIsPublishing(true);
    try {
      const res = await fetch(`/api/audits/${auditId}/publish`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Unpublish failed" }));
        toast.error(err.error ?? "Unpublish failed");
        return;
      }
      setStatus("DRAFT");
      toast.success("Unpublished");
    } catch {
      toast.error("Couldn't unpublish. Try again.");
    } finally {
      setIsPublishing(false);
    }
  }, [auditId]);

  const handleCopyLink = useCallback(() => {
    if (!auditId) return;
    const link = `${window.location.origin}/audit/${auditId}/respond`;
    navigator.clipboard.writeText(link).then(
      () => toast.success("Link copied"),
      () => toast.error("Couldn't copy link")
    );
  }, [auditId]);

  return (
    <div className="space-y-6 relative">
      <div className="rounded-lg border border-border bg-card p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm font-semibold text-slate-900 truncate max-w-[28rem]">
              {auditTitle.trim() || "Untitled audit"}
            </span>
            <Badge
              variant={isPublished ? "default" : "secondary"}
              className={isPublished ? "bg-primary text-primary-foreground" : "bg-slate-100 text-slate-700"}
            >
              {status}
            </Badge>
            {initialLoading && (
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" /> Loading…
              </span>
            )}
            {isPublished && (
              <span className="text-xs text-amber-700 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" /> Editing locked while published
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            {lastSavedAt && <span>Saved {formatSavedAgo(lastSavedAt)}</span>}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={handleSaveToServer}
              disabled={isSaving || isPublished}
              className="bg-slate-900 text-white hover:bg-slate-800"
            >
              {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              {auditId ? "Save" : "Save to Server"}
            </Button>
            <Button variant="outline" onClick={openLoadDialog}>
              <FolderOpen className="w-4 h-4 mr-2" /> Load from Server
            </Button>
            {auditId && (
              <Button variant="ghost" size="sm" onClick={handleNewAudit} className="text-slate-500">
                <Plus className="w-3.5 h-3.5 mr-1.5" /> New
              </Button>
            )}
            <div className="h-6 w-px bg-border mx-1" aria-hidden />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => document.getElementById("template-upload")?.click()}
              className="text-slate-600"
            >
              <Upload className="w-3.5 h-3.5 mr-1.5" /> Import JSON
            </Button>
            <input type="file" id="template-upload" className="hidden" accept=".json" onChange={handleLoadData} />
            <Button variant="ghost" size="sm" onClick={handleSaveData} className="text-slate-600">
              <Download className="w-3.5 h-3.5 mr-1.5" /> Export JSON
            </Button>
          </div>
          <div className="flex items-center gap-2">
            {isPublished ? (
              <>
                <Button onClick={handleCopyLink} className="bg-primary text-primary-foreground hover:bg-primary/90">
                  <Link2 className="w-4 h-4 mr-2" /> Copy link
                </Button>
                <Button variant="outline" onClick={handleUnpublish} disabled={isPublishing}>
                  {isPublishing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Unpublish
                </Button>
              </>
            ) : (
              <Button
                onClick={handlePublish}
                disabled={isPublishing || !auditId}
                className="bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {isPublishing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                Publish
              </Button>
            )}
          </div>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3 lg:w-[600px]">
          <TabsTrigger value="metadata">1. System Priming</TabsTrigger>
          <TabsTrigger value="questions">2. Questionnaire Design</TabsTrigger>
          <TabsTrigger value="preview">3. Preview End-User Form</TabsTrigger>
        </TabsList>
      </Tabs>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsContent value="metadata">
          <Card>
          <CardHeader>
            <CardTitle>Audit Framework Setup</CardTitle>
            <CardDescription>Selecting a specialty loads clinical validation metrics into the autocomplete bank.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-2">
              <Label htmlFor="title">Audit Title</Label>
              <Input id="title" value={auditTitle} onChange={(e) => setAuditTitle(e.target.value)} placeholder="e.g. National Appendicectomy Outcomes Audit" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="domain">Clinical Domain / Specialty (Primes the System)</Label>
              <Select value={specialty} onValueChange={(v) => { if (v) setSpecialty(v); }}>
                <SelectTrigger><SelectValue placeholder="Select specialty..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="general">General Medicine</SelectItem>
                  <SelectItem value="surgery">General Surgery</SelectItem>
                  <SelectItem value="rheumatology">Rheumatology</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={() => setActiveTab("questions")} className="w-full sm:w-auto">Start Question Design</Button>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="questions" className="space-y-6">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-white p-4 rounded-xl border shadow-sm gap-4">
            <div>
              <h3 className="text-lg font-medium">Draft Questionnaire</h3>
              <p className="text-sm text-slate-500">Type your question. The system will autocomplete standardized scoring metrics.</p>
            </div>
            
            {/* Structured Data Metric */}
            <div className="w-full sm:w-64 space-y-2">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-500">Structured Data Score</span>
                <span className={structuredPercentage >= 80 ? "text-emerald-600" : structuredPercentage >= 50 ? "text-amber-500" : "text-rose-500"}>
                  {structuredPercentage}%
                </span>
              </div>
              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <div 
                  className={`h-full transition-all duration-500 ${structuredPercentage >= 80 ? "bg-emerald-500" : structuredPercentage >= 50 ? "bg-amber-400" : "bg-rose-500"}`} 
                  style={{ width: `${structuredPercentage}%` }}
                />
              </div>
            </div>
          </div>

          <div className="space-y-8 mt-4">
            {questions.map((q, index) => {
              if (q.type === "PAGE_BREAK") {
                return (
                  <div key={q.id} className="relative flex items-center py-4 opacity-50 hover:opacity-100 transition-opacity group">
                    <div className="flex-grow border-t-2 border-dashed border-slate-300"></div>
                    <span className="flex-shrink-0 mx-4 text-slate-500 bg-slate-50 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border border-slate-200 shadow-sm flex items-center">
                      <FileText className="w-3.5 h-3.5 mr-2" /> Page Break
                    </span>
                    <div className="flex-grow border-t-2 border-dashed border-slate-300"></div>
                    <Button variant="ghost" size="icon" onClick={() => deleteQuestion(q.id)} className="absolute right-0 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-red-500 hover:bg-red-50 h-8 w-8 transition-all"><Trash2 className="w-4 h-4" /></Button>
                  </div>
                );
              }
              const questionIndex = questions.filter((_q, i) => i <= index && _q.type !== 'PAGE_BREAK').length - 1;
              return (
                <QuestionBuilderNode key={q.id} question={q} index={questionIndex} specialty={specialty} updateQuestion={updateQuestion} deleteQuestion={deleteQuestion} />
              )
            })}

            <div className="flex flex-col sm:flex-row gap-4 pt-2">
              <Button variant="outline" className="flex-1 py-8 border-dashed border-2 bg-transparent hover:bg-slate-50 border-blue-200 text-blue-700 hover:border-blue-300" onClick={addQuestion}>
                <Plus className="w-5 h-5 mr-2" /> Start a New Question
              </Button>
              <Button variant="outline" className="sm:w-64 py-8 border-dashed border-2 bg-transparent hover:bg-slate-50" onClick={addPageBreak}>
                <FileText className="w-5 h-5 mr-2" /> Add Page Break
              </Button>
            </div>
          </div>
        </div>
      </TabsContent>

      <TabsContent value="preview" className="space-y-6">
        <Card className="max-w-3xl mx-auto shadow-md">
          <CardHeader className="bg-slate-50 border-b p-8 text-center rounded-t-xl space-y-3">
            <Badge variant="outline" className="mx-auto w-fit bg-white text-blue-600 border-blue-200">
              <Sparkles className="w-3 h-3 mr-1" /> Live Preview Mode
            </Badge>
            <CardTitle className="text-3xl font-bold text-slate-900">{auditTitle || "Untitled Clinical Audit"}</CardTitle>
            <CardDescription className="text-base text-slate-500">
              This is how your peers will see and interact with this form.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-8">
            {questions.length === 0 ? (
              <div className="text-center text-slate-400 py-16 flex flex-col items-center">
                <FileText className="w-12 h-12 mb-4 opacity-20" />
                No questions have been added to this audit yet.
              </div>
            ) : (
              <div className="space-y-12">
                {questions.map((q, index) => {
                  if (q.type === "PAGE_BREAK") {
                    return (
                      <div key={q.id} className="relative flex items-center py-6 opacity-30 mt-16 mb-8">
                        <div className="flex-grow border-t-2 border-dashed border-slate-300"></div>
                        <span className="flex-shrink-0 mx-4 bg-slate-100 text-slate-500 px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                          Next Page
                        </span>
                        <div className="flex-grow border-t-2 border-dashed border-slate-300"></div>
                      </div>
                    );
                  }

                  const actualQIndex = questions.filter((_q, i) => i <= index && _q.type !== 'PAGE_BREAK').length;
                  
                  return (
                    <div key={q.id} className="space-y-5">
                      <div className="flex items-start gap-3">
                        <span className="flex-shrink-0 w-7 h-7 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center font-semibold text-sm border border-blue-100 mt-0.5">
                          {actualQIndex}
                        </span>
                        <div className="pt-1 w-full">
                          <Label className="text-lg font-medium text-slate-900 flex items-center">
                            {q.title} 
                            {q.required !== false && <span className="text-red-500 ml-1 mt-1">*</span>}
                          </Label>
                          
                          <div className="mt-5 space-y-6">
                            {q.blocks.map(block => (
                               <div key={block.id} className="space-y-2">
                                 {block.label && <Label className="text-sm font-medium text-slate-600">{block.label} {block.required && <span className="text-red-400">*</span>}</Label>}
                                 
                                 {/* Block Renders */}
                                 {block.type === "SHORT_TEXT" && <Input placeholder="Type answer here..." disabled className="bg-slate-50/50" />}
                                 {block.type === "LONG_TEXT" && <Textarea placeholder="Type detailed answer here..." disabled className="bg-slate-50/50 min-h-[100px]" />}
                                 {block.type === "NUMBER" && <Input type="number" placeholder="Enter a number..." disabled className="bg-slate-50/50 max-w-[200px]" />}
                                 {block.type === "DATE" && <Input type="date" disabled className="bg-slate-50/50 max-w-[200px] text-slate-500" />}
                                 {block.type === "ADDRESS" && <Textarea placeholder="123 Example St&#10;City, Country&#10;Postal Code" disabled className="bg-slate-50/50 min-h-[100px]" />}
                                 
                                 {block.type === "YES_NO" && (
                                   <div className="flex gap-6 mt-2">
                                     <label className="flex items-center gap-2 cursor-not-allowed opacity-70"><input type="radio" disabled className="w-4 h-4" /> <span className="text-sm font-medium">Yes</span></label>
                                     <label className="flex items-center gap-2 cursor-not-allowed opacity-70"><input type="radio" disabled className="w-4 h-4" /> <span className="text-sm font-medium">No</span></label>
                                   </div>
                                 )}
                                 
                                 {block.type === "OPTIONS_SINGLE" && (
                                   <div className="space-y-3 mt-2">
                                     {block.options?.map(opt => (
                                       <label key={opt} className="flex items-start gap-3 cursor-not-allowed opacity-70">
                                         <input type="radio" disabled className="w-4 h-4 mt-0.5 text-blue-600" />
                                         <span className="text-sm">{opt}</span>
                                       </label>
                                     ))}
                                   </div>
                                 )}

                                 {block.type === "OPTIONS_MULTIPLE" && (
                                   <div className="space-y-3 mt-2">
                                     {block.options?.map(opt => (
                                       <label key={opt} className="flex items-start gap-3 cursor-not-allowed opacity-70">
                                         <input type="checkbox" disabled className="w-4 h-4 mt-0.5 rounded text-blue-600 border-slate-300" />
                                         <span className="text-sm">{opt}</span>
                                       </label>
                                     ))}
                                   </div>
                                 )}

                               </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
          <div className="bg-slate-50 border-t p-6 rounded-b-xl flex justify-between items-center">
            <span className="text-xs text-slate-400">Powered by Open Clinical Audit</span>
            <Button disabled className="bg-blue-600 text-white font-semibold px-8 cursor-not-allowed opacity-50">
              Submit Audit Data
            </Button>
          </div>
        </Card>
      </TabsContent>
      </Tabs>

      <Dialog open={loadDialogOpen} onOpenChange={setLoadDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Your saved audits</DialogTitle>
            <DialogDescription>
              Pick one to load into the editor. Unsaved changes on this device will be discarded.
            </DialogDescription>
          </DialogHeader>
          <div className="-mx-4 px-4 max-h-[60vh] overflow-y-auto">
            {loadingList ? (
              <div className="py-8 text-center text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin inline mr-2" /> Loading…
              </div>
            ) : serverAudits.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">No saved audits yet.</div>
            ) : (
              <ul className="divide-y">
                {serverAudits.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => handleLoadAudit(a.id)}
                      className="w-full text-left py-3 px-1 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-medium text-sm truncate">{a.title || "Untitled audit"}</span>
                        <Badge
                          variant="secondary"
                          className={a.status === "PUBLISHED" ? "bg-primary/10 text-primary" : "bg-slate-100 text-slate-700"}
                        >
                          {a.status}
                        </Badge>
                      </div>
                      <div className="text-xs text-slate-500 mt-1 flex gap-3">
                        <span className="capitalize">{a.clinicalDomain}</span>
                        <span>Updated {new Date(a.updatedAt).toLocaleDateString()}</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <DialogFooter showCloseButton />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function QuestionBuilderNode({ question, index, specialty, updateQuestion, deleteQuestion }: { question: Question; index: number; specialty: string; updateQuestion: (id: string, updates: Partial<Question>) => void; deleteQuestion: (id: string) => void; }) {
  
  const suggestions = useMemo(() => {
    if (!question.title || question.isDesigning) return [];
    
    const allRelevantTemplates = [...(SPECIALTY_BANKS[specialty] || []), ...SPECIALTY_BANKS["general"]];
    const searchTerms = question.title.toLowerCase().split(" ").filter(w => w.length > 2);
    if (searchTerms.length === 0) return [];

    return allRelevantTemplates.filter(template => {
      return searchTerms.some(term => template.keywords.some(kw => kw.includes(term) || term.includes(kw)));
    });
  }, [question.title, question.isDesigning, specialty]);

  const applyTemplate = (template: (typeof SPECIALTY_BANKS)[string][number]) => {
    const newBlocks = template.blocks.map((b) => ({ ...b, id: crypto.randomUUID() }));
    updateQuestion(question.id, { blocks: newBlocks, isDesigning: true });
  };

  const addBlock = (type: BlockType) => {
    updateQuestion(question.id, {
      blocks: [...question.blocks, { id: crypto.randomUUID(), type, label: "", required: false, options: (type === "OPTIONS_SINGLE" || type === "OPTIONS_MULTIPLE") ? ["Option 1"] : undefined }],
      isDesigning: true
    });
  };

  const updateBlock = (blockId: string, updates: Partial<ResponseBlock>) => {
    updateQuestion(question.id, { blocks: question.blocks.map((b) => (b.id === blockId ? { ...b, ...updates } : b)) });
  };

  const deleteBlock = (blockId: string) => {
    updateQuestion(question.id, { blocks: question.blocks.filter((b) => b.id !== blockId) });
  };

  const isPiiRisk = question.title.toLowerCase().includes("name") || question.title.toLowerCase().includes("identify");

  return (
    <Card className={`relative overflow-visible transition-all border shadow-sm ${question.isDesigning ? 'border-slate-300' : 'border-blue-100 hover:border-blue-300'}`}>
      <CardHeader className="bg-white pb-3 rounded-t-xl group">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 space-y-1">
            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Design Question {index + 1}</Label>
            <Input
              value={question.title}
              onChange={(e) => updateQuestion(question.id, { title: e.target.value })}
              placeholder="What are you asking? (e.g., What is the patient ASA classification?)"
              className="text-xl font-medium border-0 border-b border-transparent hover:border-slate-200 focus-visible:border-blue-500 focus-visible:ring-0 rounded-none px-0 py-2 h-auto shadow-none placeholder:text-slate-300"
              autoFocus={!question.isDesigning && question.title === ""}
            />
          </div>
          <div className="flex items-center gap-2 shrink-0 pt-1">
             <Button
               variant="ghost"
               size="sm"
               onClick={() => updateQuestion(question.id, { required: !question.required })}
               className={`h-8 px-3 rounded-full text-xs font-medium transition-colors ${question.required !== false ? 'bg-blue-50 text-blue-700 hover:bg-blue-100' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
             >
               <span className={`w-2 h-2 rounded-full mr-2 ${question.required !== false ? 'bg-blue-600' : 'bg-slate-400'}`}></span>
               {question.required !== false ? "Mandatory" : "Optional"}
             </Button>
             <Button variant="ghost" size="icon" onClick={() => deleteQuestion(question.id)} className="text-slate-400 hover:text-red-500 hover:bg-red-50 shrink-0 h-8 w-8 transition-colors"><Trash2 className="w-4 h-4" /></Button>
          </div>
        </div>
      </CardHeader>
      
      {!question.isDesigning && suggestions.length > 0 && (
        <div className="mx-4 mb-4 p-4 border border-blue-200 bg-blue-50/50 rounded-lg space-y-3">
          <div className="flex items-center text-sm font-medium text-blue-900"><Sparkles className="w-4 h-4 mr-2 text-blue-600" />Clinical Template Triggered</div>
          <div className="grid gap-2">
            {suggestions.map(s => (
              <div key={s.id} className="flex items-center justify-between bg-white p-3 rounded border border-blue-100 shadow-sm hover:border-blue-300 transition-colors cursor-pointer" onClick={() => applyTemplate(s)}>
                <div>
                  <div className="font-medium text-sm text-slate-900">{s.title}</div>
                  <div className="text-xs text-slate-500 mt-1 flex gap-2">
                    {s.blocks.map((b, i) => (
                      <span key={i} className="bg-slate-100 px-1.5 py-0.5 rounded flex items-center"><Hash className="w-3 h-3 mr-1 inline" />{b.label}</span>
                    ))}
                  </div>
                </div>
                <Button size="sm" className="bg-blue-600 hover:bg-blue-700 font-semibold">Auto-Complete Standard</Button>
              </div>
            ))}
          </div>
          <div className="flex items-center pt-2">
            <div className="flex-1 h-px bg-blue-100"></div><span className="px-3 text-xs text-blue-400 font-medium tracking-wider uppercase">OR</span><div className="flex-1 h-px bg-blue-100"></div>
          </div>
          <Button variant="outline" className="w-full bg-white text-slate-600 border-slate-200" onClick={() => updateQuestion(question.id, { isDesigning: true })}>
            <Edit3 className="w-4 h-4 mr-2" /> Reject Suggestions & Open Modular Builder
          </Button>
        </div>
      )}

      {!question.isDesigning && suggestions.length === 0 && question.title.length > 0 && (
        <div className="mx-4 mb-4">
           <Button variant="secondary" className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700" onClick={() => updateQuestion(question.id, { isDesigning: true })}>
             <Edit3 className="w-4 h-4 mr-2 flex-shrink-0" /> Proceed to the Modular Response Builder
           </Button>
        </div>
      )}

      {question.isDesigning && (
        <CardContent className="p-0 border-t bg-slate-50 rounded-b-xl">
          {isPiiRisk && (
            <div className="p-4 bg-red-50 border-b border-red-100">
               <div className="flex items-start"><ShieldAlert className="w-5 h-5 mr-2 text-red-600 shrink-0 mt-0.5" /><div><h4 className="text-sm font-semibold text-red-900">Governance Warning</h4><p className="text-xs text-red-700 mt-1">Collecting direct identifiers breaks IG principles. Use pseudonymised reference IDs if possible.</p></div></div>
            </div>
          )}
          
          <div className="flex flex-col p-4 space-y-4">
            {question.blocks.length === 0 && (
               <div className="text-center py-6">
                 <p className="text-sm text-slate-500 font-medium">How should the user answer this question?</p>
                 <p className="text-xs text-slate-400 mt-1 mb-4">Mix and match formats below to capture the perfect dataset.</p>
               </div>
            )}
            
            {question.blocks.map((block) => {
              const Icon = BLOCK_ICONS[block.type];
              return (
                <div key={block.id} className="relative group bg-white rounded-lg border shadow-sm text-sm">
                  <div className="flex items-center justify-between bg-slate-50 border-b px-3 py-1.5 rounded-t-lg">
                    <Badge variant="secondary" className="bg-white font-medium text-[10px] uppercase tracking-wider text-slate-600 border-slate-200"><Icon className="w-3 h-3 mr-1.5" />{BLOCK_LABELS[block.type]}</Badge>
                    <Button variant="ghost" size="icon" onClick={() => deleteBlock(block.id)} className="h-6 w-6 text-slate-400 hover:text-red-500 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /></Button>
                  </div>
                  
                  <div className="p-4 space-y-3">
                    <div className="grid gap-1.5">
                      <Label className="text-xs text-slate-500 font-semibold">Data Variable Label</Label>
                      <Input value={block.label} onChange={(e) => updateBlock(block.id, { label: e.target.value })} placeholder="e.g., Surgery Date..." className="bg-slate-50 h-9 font-medium" />
                    </div>
                    
                    {(block.type === "OPTIONS_SINGLE" || block.type === "OPTIONS_MULTIPLE") && (
                      <div className="pt-2 space-y-2">
                        <Label className="text-xs text-slate-500 font-semibold">Available Choices</Label>
                        {block.options?.map((opt, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <div className={`w-4 h-4 border-2 border-slate-300 shrink-0 ${block.type === "OPTIONS_SINGLE" ? "rounded-full" : "rounded"}`} />
                            <Input value={opt} onChange={(e) => { const newOpts = [...(block.options || [])]; newOpts[i] = e.target.value; updateBlock(block.id, { options: newOpts }); }} className="h-8 text-sm" />
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 shrink-0 hover:bg-red-50 hover:text-red-500" onClick={() => updateBlock(block.id, { options: block.options?.filter((_, optIdx) => optIdx !== i) })}><X className="w-3.5 h-3.5" /></Button>
                          </div>
                        ))}
                        <Button variant="ghost" size="sm" className="h-7 text-xs text-blue-600 hover:text-blue-700 bg-blue-50 mt-1 font-medium" onClick={() => updateBlock(block.id, { options: [...(block.options || []), `Option ${(block.options?.length || 0) + 1}`] })}>
                          <Plus className="w-3 h-3 mr-1" /> Add Choice Button
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            <div className="bg-white border shadow-sm rounded-lg p-3 pt-2 mt-4">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 ml-1">Add Modality Block:</div>
              <div className="flex flex-wrap gap-2 items-center">
                <Button variant="outline" size="sm" onClick={() => addBlock("LONG_TEXT")} className="h-8 text-xs font-medium">
                  <FileText className="w-3.5 h-3.5 mr-1.5 text-slate-600" /> Free Text
                </Button>
                <Button variant="outline" size="sm" onClick={() => addBlock("OPTIONS_SINGLE")} className="h-8 text-xs font-medium">
                  <CheckSquare className="w-3.5 h-3.5 mr-1.5 text-blue-600" /> Choice
                </Button>
                <Button variant="outline" size="sm" onClick={() => addBlock("NUMBER")} className="h-8 text-xs font-medium">
                  <Hash className="w-3.5 h-3.5 mr-1.5 text-purple-600" /> Number
                </Button>
                <Button variant="outline" size="sm" onClick={() => addBlock("DATE")} className="h-8 text-xs font-medium">
                  <Calendar className="w-3.5 h-3.5 mr-1.5 text-emerald-600" /> Date
                </Button>
                <Button variant="outline" size="sm" onClick={() => addBlock("ADDRESS")} className="h-8 text-xs font-medium">
                  <MapPin className="w-3.5 h-3.5 mr-1.5 text-rose-500" /> Address
                </Button>
                <Button variant="outline" size="sm" onClick={() => addBlock("YES_NO")} className="h-8 text-xs font-medium">
                  <ToggleLeft className="w-3.5 h-3.5 mr-1.5 text-orange-500" /> Yes/No
                </Button>
              </div>
            </div>

          </div>
        </CardContent>
      )}
    </Card>
  );
}
