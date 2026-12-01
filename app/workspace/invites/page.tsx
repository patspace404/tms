"use client";

import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { InviteUserModal } from "@/components/workspace/InviteUserModal";
import { Send, Mail, Clock, History, RefreshCw, Ban } from "lucide-react";

type Invitation = {
  id: string;
  email: string;
  accessRoleName: string;
  createdAt: string;
  expiresAt: string;
};

export default function WorkspaceInvitesPage() {
  const [invites, setInvites] = useState<Invitation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fetchInvites = useCallback(async () => {
    try {
      const response = await fetch("/api/workspace/invites");
      if (!response.ok) {
        throw new Error(response.status === 403 ? "Your role cannot manage workspace invitations." : "Could not load workspace invitations.");
      }
      const data = await response.json();
      setInvites(data.invites);
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load workspace invitations.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void fetchInvites(); }, [fetchInvites]);

  const handleDelete = async (id: string) => {
    setConfirmDeleteId(null);
    try {
      const res = await fetch(`/api/workspace/invites/${id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Invitation revoked");
        fetchInvites();
      } else {
        toast.error("Failed to revoke invitation");
      }
    } catch {
      toast.error("Something went wrong");
    }
  };
  
  const handleResend = async (id: string) => {
    try {
      const res = await fetch(`/api/workspace/invites/${id}/resend`, { method: "POST" });
      if (res.ok) {
        toast.success("Invitation resent");
        fetchInvites();
      } else {
        toast.error("Failed to resend invitation");
      }
    } catch {
      toast.error("Something went wrong");
    }
  };

  const getStatusStyle = (expiresAt: string) => {
    const isExpired = new Date(expiresAt) < new Date();
    if (isExpired) return { status: 'Expired', bg: 'var(--surface-2)', color: 'var(--text-faint)', Icon: History };
    return { status: 'Pending', bg: 'var(--warn-soft)', color: 'var(--warn)', Icon: Clock };
  };

  const formatTimeAgo = (dateStr: string) => {
    const d = new Date(dateStr);
    const diff = Math.floor((new Date().getTime() - d.getTime()) / 86400000);
    if (diff === 0) return "Today";
    if (diff === 1) return "Yesterday";
    if (diff < 7) return `${diff} days ago`;
    return d.toLocaleDateString();
  };

  if (isLoading) {
    return (
      <div className="w-full max-w-[1060px] mx-auto p-[20px_22px] flex justify-center min-h-[400px] items-center">
        <div className="animate-spin w-8 h-8 rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    );
  }

  if (loadError) return <p role="alert" className="qm-empty m-5">{loadError}</p>;

  return (
    <div className="qm-content max-w-[1060px]">
      <div className="flex items-center gap-[12px] mb-[16px]">
        <div className="text-[16px] font-semibold text-text-main">
          Pending invites <span className="text-text-faint font-normal">· {invites.length}</span>
        </div>
        <div className="flex-1" />
        <Button size="sm" onClick={() => setIsModalOpen(true)}>
          <Send size={15} />
          Invite new member
        </Button>
      </div>

      <div className="qm-card qm-table-scroll" role="region" aria-label="Workspace invitations" tabIndex={0}>
        <div className="grid min-w-[610px] grid-cols-[2fr_1fr_120px_110px_80px] gap-[14px] p-[10px_18px] qm-table-heading border-b border-border bg-surface-hover/30">
          <div>Email</div>
          <div>Role</div>
          <div>Invited</div>
          <div>Status</div>
          <div></div>
        </div>
        
        {invites.map((inv) => {
          const st = getStatusStyle(inv.expiresAt);
          return (
            <div key={inv.id} className="grid min-w-[610px] grid-cols-[2fr_1fr_120px_110px_80px] gap-[14px] p-[13px_18px] items-center border-b border-border last:border-0 hover:bg-surface-hover transition-colors group">
              <div className="flex items-center gap-[10px] min-w-0">
                <div className="w-[28px] h-[28px] rounded-full bg-surface-2 flex items-center justify-center shrink-0">
                  <Mail size={15} className="text-text-faint" />
                </div>
                <span className="text-[13px] font-medium text-text-main truncate">{inv.email}</span>
              </div>
              <div>
                <span className="text-[11.5px] font-semibold p-[3px_9px] rounded-[7px] bg-surface-2 text-text-muted">
                  {inv.accessRoleName || "Member"}
                </span>
              </div>
              <div className="text-[12px] text-text-muted">{formatTimeAgo(inv.createdAt)}</div>
              <div>
                <span className="inline-flex items-center gap-[5px] text-[11px] font-bold p-[2px_9px] rounded-full" style={{ background: st.bg, color: st.color }}>
                  <st.Icon size={12} />
                  {st.status}
                </span>
              </div>
              <div className="flex gap-[10px] justify-end">
                <button onClick={() => handleResend(inv.id)} className="text-text-faint hover:text-text-main flex items-center" aria-label={`Resend invitation to ${inv.email}`}><RefreshCw size={16} /></button>
                <button onClick={() => setConfirmDeleteId(inv.id)} className="text-text-faint hover:text-danger flex items-center" aria-label={`Revoke invitation for ${inv.email}`}><Ban size={16} /></button>
              </div>
            </div>
          );
        })}

        {invites.length === 0 && (
          <div className="p-12 text-center flex flex-col items-center">
            <Mail size={30} className="text-text-muted mb-2" />
            <div className="text-[14px] font-semibold text-text-main">No pending invites</div>
          </div>
        )}
      </div>

      {isModalOpen && (
        <InviteUserModal onClose={() => setIsModalOpen(false)} onInvited={fetchInvites} />
      )}

      {confirmDeleteId && (
        <ConfirmDialog
          message="Revoke this invitation? The invite link will no longer work."
          onConfirm={() => handleDelete(confirmDeleteId)}
          onCancel={() => setConfirmDeleteId(null)}
        />
      )}
    </div>
  );
}
