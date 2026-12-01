"use client";

import React, { useState, useEffect } from "react";
import { toast } from "sonner";
import DeploymentLogsModal from "./DeploymentLogsModal";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { formatThaiTime } from "@/lib/utils";

type Deployment = {
  id: string;
  trigger: string;
  status: string;
  commitMessage: string | null;
  commitHash: string | null;
  createdAt: Date | string;
};
import {
  Plus,
  Check,
  RefreshCw,
  Rocket,
  Terminal,
  CheckCircle2,
  XCircle,
  RefreshCcw,
  HelpCircle,
  LucideIcon,
} from "lucide-react";

export default function DeploymentList({ initialDeployments }: { initialDeployments: Deployment[] }) {
  const [deployments, setDeployments] = useState(initialDeployments);
  const [isTriggering, setIsTriggering] = useState(false);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const router = useRouter();
  
  const [note, setNote] = useState("");

  const fetchDeployments = async () => {
    try {
      const res = await fetch("/api/deployments");
      if (res.ok) {
        const data = await res.json();
        setDeployments(data.deployments);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    const active = deployments.some((d) => d.status === "PENDING" || d.status === "BUILDING");
    if (active) {
      const interval = setInterval(fetchDeployments, 3000);
      return () => clearInterval(interval);
    }
  }, [deployments]);

  const triggerDeployment = async () => {
    if (isTriggering) return;

    setIsTriggering(true);
    try {
      const res = await fetch("/api/deployments/trigger", { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note })
      });
      if (res.ok) {
        setIsModalOpen(false);
        await fetchDeployments();
        router.refresh();
        setNote("");
        toast.success("Deployment queued");
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to trigger deployment");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to trigger deployment");
    } finally {
      setIsTriggering(false);
    }
  };

  const getStatusStyle = (status: string): { status: string; bg: string; color: string; icon: LucideIcon } => {
    switch (status) {
      case "SUCCESS": return { status: 'Success', bg: 'var(--pass-soft)', color: 'var(--pass)', icon: CheckCircle2 };
      case "FAILED": return { status: 'Failed', bg: 'var(--fail-soft)', color: 'var(--fail)', icon: XCircle };
      case "PENDING": return { status: "Queued", bg: "var(--skip-soft)", color: "var(--skip-foreground)", icon: RefreshCcw };
      case "BUILDING":
        return { status: 'In progress', bg: 'var(--primary-soft)', color: 'var(--primary-text)', icon: RefreshCcw };
      default:
        return { status: status || 'Unknown', bg: 'var(--surface-2)', color: 'var(--text-muted)', icon: HelpCircle };
    }
  };

  return (
    <div className="w-full max-w-[980px] mx-auto">
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setIsModalOpen(true)} size="sm">
          <Plus size={16} />
          Queue deployment
        </Button>
      </div>

      <div className="qm-card qm-table-scroll" role="region" aria-label="Deployments" tabIndex={0}>
        <div className="grid min-w-[485px] grid-cols-[minmax(130px,1fr)_155px_100px_40px] gap-[12px] p-[10px_18px] qm-table-heading border-b border-border bg-surface-hover/30">
          <div>Trigger / commit</div>
          <div>Queued at (ICT)</div>
          <div>Status</div>
          <div></div>
        </div>
        
        {deployments.map((d) => {
          const st = getStatusStyle(d.status);
          const StatusIcon = st.icon;
          return (
            <div key={d.id} className="grid min-w-[485px] grid-cols-[minmax(130px,1fr)_155px_100px_40px] gap-[12px] p-[12px_18px] items-center border-b border-border last:border-0 hover:bg-surface-hover transition-colors">
              <div className="flex items-center gap-[11px] min-w-0">
                <div className="w-[30px] h-[30px] rounded-[8px] bg-surface-2 flex items-center justify-center shrink-0">
                  <Rocket size={16} className="text-text-muted" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold font-mono text-text-main truncate">{d.trigger}</div>
                  <div className="text-[11px] text-text-faint truncate">{d.commitMessage || d.commitHash || "-"}</div>
                </div>
              </div>
              <div className="text-[12px] text-text-muted">{formatThaiTime(d.createdAt)}</div>
              <div>
                <span className="inline-flex items-center gap-[5px] text-[10.5px] font-bold p-[2px_9px] rounded-full" style={{ background: st.bg, color: st.color }}>
                  <StatusIcon size={12} className={d.status === "BUILDING" || d.status === "PENDING" ? "animate-spin" : ""} />
                  {st.status}
                </span>
              </div>
              <div className="flex justify-center text-text-faint">
                <button
                  onClick={() => setSelectedLogId(d.id)}
                  className="hover:text-text-main p-1 flex items-center"
                  title="View Logs"
                >
                  <Terminal size={18} />
                </button>
              </div>
            </div>
          );
        })}
        
        {deployments.length === 0 && (
          <div className="p-8 text-center text-text-muted text-[13px]">No deployments found.</div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-[var(--bg-overlay)] p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="deployment-form-title"
            className="qm-panel w-full max-w-[410px] p-5"
            onSubmit={(event) => { event.preventDefault(); void triggerDeployment(); }}
          >
            <h2 id="deployment-form-title" className="text-[17px] font-semibold">Queue deployment</h2>
            <p className="my-3 text-[13px] text-text-muted">
              The deployment worker will pick up this request and record its progress in the log.
            </p>
            <label htmlFor="deployment-note" className="mb-1 block text-[13px]">Log note (optional)</label>
            <input id="deployment-note" className="qm-input h-10 w-full px-3" value={note} maxLength={200}
              onChange={(event) => setNote(event.target.value)} />
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" disabled={isTriggering} onClick={() => setIsModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" loading={isTriggering}><Check size={15} /> Queue</Button>
            </div>
          </form>
        </div>
      )}

      {selectedLogId && (
        <DeploymentLogsModal
          deploymentId={selectedLogId}
          onClose={() => setSelectedLogId(null)}
        />
      )}
    </div>
  );
}
