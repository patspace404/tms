"use client";

import React, { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import { X, AlertCircle, Sparkles, Loader2 } from "lucide-react";
import { TestCaseSelectionModal } from "@/components/runs/TestCaseSelectionModal";
import { Button } from "@/components/ui/Button";

export default function CreatePlanPage() {
  const router = useRouter();
  const params = useParams();
  const code = params.code as string;

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [cases, setCases] = useState<any[]>([]);
  const [suites, setSuites] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState("");
  const [isAiLoading, setIsAiLoading] = useState(false);

  useEffect(() => {
    const fetchCases = async () => {
      try {
        const [casesRes, suitesRes] = await Promise.all([
          fetch(`/api/projects/${code}/cases`),
          fetch(`/api/projects/${code}/suites`),
        ]);

        if (casesRes.ok && suitesRes.ok) {
          const casesData = await casesRes.json();
          const suitesData = await suitesRes.json();

          // Build tree from flat array
          const buildTree = (flatList: any[]) => {
            const map = new Map();
            const roots: any[] = [];
            flatList.forEach((item) => {
              map.set(item.id, { ...item, children: [] });
            });
            flatList.forEach((item) => {
              const node = map.get(item.id);
              if (item.parentId) {
                if (map.has(item.parentId)) {
                  map.get(item.parentId).children.push(node);
                } else {
                  roots.push(node);
                }
              } else {
                roots.push(node);
              }
            });
            return roots;
          };

          setCases(casesData);
          setSuites(buildTree(suitesData));
          setSelectedIds(new Set(casesData.map((c: any) => c.id)));
        } else {
          throw new Error("Failed to load test cases");
        }
      } catch (err) {
        console.error(err);
        setError("Failed to load repository data.");
      }
    };
    fetchCases();
  }, [code]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.size === 0) {
      setError("Please select at least one test case.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await fetch(`/api/projects/${code}/plans`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          caseIds: Array.from(selectedIds),
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to create plan");
      }

      router.push(`/projects/${code}/plans`);
      router.refresh();
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  const handleModalSave = (newSelectedIds: Set<string>) => {
    setSelectedIds(newSelectedIds);
    setIsModalOpen(false);
  };

  const handleAISmartSelect = async () => {
    if (!releaseNotes.trim()) return;
    setIsAiLoading(true);
    setError("");

    try {
      const res = await fetch(`/api/projects/${code}/ai/smart-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ releaseNotes }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate AI plan");

      if (data.selectedIds && Array.isArray(data.selectedIds)) {
        setSelectedIds(new Set(data.selectedIds));
        setIsAiModalOpen(false);
        setReleaseNotes("");
      }
    } catch (err: any) {
      setError("AI Generation Error: " + err.message);
    } finally {
      setIsAiLoading(false);
    }
  };

  return (
    <div className="flex min-h-full bg-background items-start justify-center p-3 sm:items-center sm:p-8">
      <div className="bg-surface rounded-[13px] shadow-[var(--shadow-float)] border border-border/80 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden transition-colors">
        <header className="flex items-center justify-between px-6 py-4 border-b border-border/80 shrink-0 bg-surface">
          <h1 className="qm-page-title">
            Create test plan
          </h1>
          <button
            type="button"
            onClick={() => router.back()}
            className="p-2 text-text-muted hover:text-text-main hover:bg-surface-hover rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </header>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 overflow-hidden"
        >
          <div className="space-y-5 overflow-y-auto p-4 sm:p-7">
            {error && (
              <div className="p-4 bg-danger-soft text-danger-foreground flex items-center rounded-xl border border-danger/15">
                <AlertCircle size={18} className="mr-2 shrink-0" />
                <p className="text-sm font-medium">{error}</p>
              </div>
            )}

            <div>
              <label className="block text-[13px] font-bold text-text-main mb-2 uppercase tracking-wider">
                Plan Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Release 1.2 Regression"
                className="w-full px-4 py-3 bg-surface border border-border/80 text-text-main rounded-xl focus:ring-4 focus:ring-primary/20 outline-none transition-all shadow-inner placeholder:text-text-muted/50"
              />
            </div>

            <div>
              <label className="block text-[13px] font-bold text-text-main mb-2 uppercase tracking-wider">
                Description (Optional)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is the goal of this test plan?"
                className="w-full px-4 py-3 bg-surface border border-border/80 text-text-main rounded-xl focus:ring-4 focus:ring-primary/20 outline-none transition-all resize-none shadow-inner placeholder:text-text-muted/50"
              />
            </div>

            {/* Modal Trigger */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-[13px] font-bold text-text-main uppercase tracking-wider">
                  Test Cases
                </label>
                <button
                  type="button"
                  onClick={() => setIsAiModalOpen(true)}
                  className="text-warning hover:text-warning font-medium text-xs flex items-center bg-warning-soft px-2 py-1 rounded transition-colors"
                >
                  <Sparkles size={12} className="mr-1" /> Smart Select with AI
                </button>
              </div>
              <button
                type="button"
                className="flex items-center justify-between w-full px-5 py-4 bg-surface border border-border/80 rounded-xl hover:border-primary/50 hover:ring-4 hover:ring-primary/20 transition-all text-left group shadow-inner"
                onClick={() => setIsModalOpen(true)}
              >
                <div>
                  <div className="text-sm font-medium text-text-main group-hover:text-primary-text transition-colors">
                    Select test cases
                  </div>
                  <div className="text-xs text-text-muted mt-1">
                    {selectedIds.size === cases.length && cases.length > 0
                      ? "All test cases selected"
                      : `${selectedIds.size} of ${cases.length} cases selected`}
                  </div>
                </div>
                <div className="px-3 py-1.5 bg-background border border-border text-text-main rounded-md text-sm font-medium group-hover:bg-primary/10 group-hover:text-primary-text group-hover:border-primary/20 transition-colors">
                  Edit selection
                </div>
              </button>
            </div>
          </div>

          <div className="flex justify-end p-6 border-t border-border/50 shrink-0 bg-surface">
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
            >
              Cancel
            </Button>
            <Button type="submit" loading={loading}>
              {loading ? "Creating..." : "Create Plan"}
            </Button>
          </div>
        </form>
      </div>

      <TestCaseSelectionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleModalSave}
        suites={suites}
        cases={cases}
        initialSelectedIds={selectedIds}
      />

      {/* AI Smart Select Modal */}
      {isAiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-surface w-full max-w-[600px] rounded-[13px] shadow-[var(--shadow-float)] overflow-hidden border border-border/80 animate-in zoom-in-95 duration-200 transition-colors">
            <div className="px-6 py-4 border-b border-border/80 flex justify-between items-center bg-background">
              <h3 className="text-lg font-bold text-text-main flex items-center">
                <Sparkles size={20} className="mr-2 text-warning" /> AI Smart
                Selection
              </h3>
              <button
                onClick={() => setIsAiModalOpen(false)}
                className="text-text-muted hover:text-text-main"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6">
              <p className="text-sm text-text-muted mb-4">
                Paste your Release Notes, Changelog, or Jira Ticket descriptions
                here. The AI will analyze the changes and automatically select
                the most relevant test cases to execute.
              </p>
              <textarea
                rows={6}
                value={releaseNotes}
                onChange={(e) => setReleaseNotes(e.target.value)}
                placeholder="e.g., Added new Stripe payment gateway, updated user profile layout, fixed bug in email notification..."
                className="w-full px-4 py-3 bg-surface border border-border/80 text-text-main rounded-xl focus:ring-4 focus:ring-primary/20 outline-none transition-all resize-none shadow-inner placeholder:text-text-muted/50"
              />
            </div>
            <div className="px-6 py-4 bg-background border-t border-border/50 flex justify-end space-x-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsAiModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                className="bg-warning-action hover:bg-warning-action text-white focus-visible:ring-warning/30"
                onClick={handleAISmartSelect}
                loading={isAiLoading}
                disabled={isAiLoading || !releaseNotes.trim()}
              >
                {!isAiLoading && <Sparkles size={16} />}
                {isAiLoading ? "Analyzing..." : "Auto-Select Cases"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
