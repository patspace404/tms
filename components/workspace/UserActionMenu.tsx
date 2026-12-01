"use client";

import { useState, useRef, useEffect } from "react";
import {
  MoreHorizontal,
  UserX,
  UserCheck,
  Key,
  Shield,
  ChevronDown,
  AlertTriangle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { toast } from "sonner";

function ConfirmDialog({
  message,
  onConfirm,
  onCancel,
}: {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="fixed inset-0 bg-black/40 z-[200] flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="bg-surface rounded-xl shadow-xl w-full max-w-sm p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 mb-5">
          <div className="w-9 h-9 rounded-full bg-warning-soft flex items-center justify-center shrink-0">
            <AlertTriangle size={18} className="text-warning" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-text-main mb-1">
              Confirm action
            </h3>
            <p className="text-sm text-text-muted">{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onConfirm}>Confirm</Button>
        </div>
      </div>
    </div>
  );
}

interface WorkspaceRole {
  id: string;
  title: string;
}

interface UserActionMenuProps {
  userId: string;
  isActive: boolean;
  currentRoleId: string | null;
  roles: WorkspaceRole[];
}

export default function UserActionMenu({
  userId,
  isActive,
  currentRoleId,
  roles,
}: UserActionMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState(currentRoleId || "");
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{
    message: string;
    action: string;
  } | null>(null);
  const [menuPosition, setMenuPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();

  const updateMenuPosition = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;

    const menuWidth = 192;
    const gutter = 8;
    setMenuPosition({
      top: rect.bottom + 4,
      left: Math.min(
        window.innerWidth - menuWidth - gutter,
        Math.max(gutter, rect.right - menuWidth),
      ),
    });
  };

  const toggleMenu = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }

    updateMenuPosition();
    setIsOpen(true);
  };

  const handleSendResetLink = async () => {
    setIsOpen(false);
    setIsLoading(true);
    try {
      const res = await fetch(`/api/workspace/users/${userId}/reset-password`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        if (data.emailed) {
          toast.success("Password reset link sent to the user's email.", {
            duration: 5000,
          });
        } else {
          // Email not configured — surface the link so the admin can share it manually
          setResetLink(data.resetLink);
        }
      } else {
        toast.error(data.error || "Failed to generate reset link");
      }
    } catch (error: unknown) {
      toast.error(
        `Failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        setConfirm(null);
        setResetLink(null);
        setShowRoleModal(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [isOpen]);

  const handleActionRequest = (action: string) => {
    setIsOpen(false);
    if (action === "reset_password") {
      setConfirm({
        message: "Generate a password reset link for this user?",
        action,
      });
    } else if (action === "deactivate") {
      setConfirm({
        message:
          "Deactivate this user? They will lose access to the workspace.",
        action,
      });
    } else if (action === "activate") {
      setConfirm({ message: "Activate this user?", action });
    } else {
      handleAction(action);
    }
  };

  const handleAction = async (action: string) => {
    setConfirm(null);
    setIsLoading(true);
    setIsOpen(false);
    try {
      const response = await fetch(`/api/workspace/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      if (response.ok) {
        if (action === "reset_password") {
          const data = await response.json();
          if (data.resetLink) setResetLink(data.resetLink);
          else toast.success("Password reset link generated", { duration: 5000 });
        }
        router.refresh();
      } else {
        const data = await response.json();
        toast.error(`Action failed: ${data.error || "Unknown error"}`);
      }
    } catch (error: unknown) {
      toast.error(
        `Action failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleRoleSave = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/workspace/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "change_role", roleId: selectedRoleId }),
      });

      if (response.ok) {
        toast.success("User role updated successfully");
        setShowRoleModal(false);
        router.refresh();
      } else {
        const data = await response.json();
        toast.error(`Role update failed: ${data.error || "Unknown error"}`);
      }
    } catch (error: unknown) {
      toast.error(
        `Role update failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <div className="relative" ref={menuRef}>
        <button
          ref={buttonRef}
          type="button"
          onClick={toggleMenu}
          disabled={isLoading}
          aria-label="Open member actions"
          aria-haspopup="menu"
          aria-expanded={isOpen}
          className={`p-1.5 rounded-md transition-colors ${
            isOpen
              ? "bg-skip-soft text-text-main"
              : "text-text-muted hover:text-text-muted hover:bg-surface-hover"
          }`}
        >
          <MoreHorizontal size={18} />
        </button>

        {isOpen && (
          <div
            className="fixed w-48 bg-surface rounded-md shadow-lg border border-border py-1"
            role="menu"
            style={{
              top: menuPosition?.top ?? 0,
              left: menuPosition?.left ?? 0,
              zIndex: "var(--z-dropdown)",
            }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsOpen(false);
                setShowRoleModal(true);
              }}
              className="w-full text-left px-4 py-2 text-sm text-text-main hover:bg-surface-hover flex items-center space-x-2"
            >
              <Shield size={16} className="text-primary-text" />
              <span>Edit Role</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={handleSendResetLink}
              className="w-full text-left px-4 py-2 text-sm text-text-main hover:bg-surface-hover flex items-center space-x-2"
            >
              <Key size={16} className="text-warning" />
              <span>Send password reset</span>
            </button>

            <div className="h-px bg-skip-soft my-1 mx-2" />

            {isActive ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleActionRequest("deactivate")}
                className="w-full text-left px-4 py-2 text-sm text-danger hover:bg-danger-soft flex items-center space-x-2 font-medium"
              >
                <UserX size={16} className="text-danger" />
                <span>Deactivate User</span>
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleActionRequest("activate")}
                className="w-full text-left px-4 py-2 text-sm text-success hover:bg-success-soft flex items-center space-x-2 font-medium"
              >
                <UserCheck size={16} className="text-success" />
                <span>Activate User</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Custom confirm dialog */}
      {confirm && (
        <ConfirmDialog
          message={confirm.message}
          onConfirm={() => handleAction(confirm.action)}
          onCancel={() => setConfirm(null)}
        />
      )}

      {/* Reset link modal (email not configured — share manually) */}
      {resetLink && (
        <div
          className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4"
          onClick={() => setResetLink(null)}
        >
          <div
            className="bg-surface rounded-xl shadow-xl w-full max-w-md p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-text-main mb-2 flex items-center gap-2">
              <Key size={18} className="text-warning" /> Password reset link
            </h3>
            <p className="text-sm text-text-muted mb-4">
              Email isn&apos;t configured, so share this link with the user
              directly. It expires in 24 hours.
            </p>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={resetLink}
                className="flex-1 px-3 py-2 text-xs bg-surface-hover border border-border rounded-lg text-text-muted truncate"
              />
              <Button
                onClick={() => {
                  navigator.clipboard?.writeText(resetLink);
                  toast.success("Link copied");
                }}
                className="shrink-0"
              >
                Copy
              </Button>
            </div>
            <div className="flex justify-end mt-5">
              <Button variant="secondary" onClick={() => setResetLink(null)}>
                Done
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Role Edit Modal */}
      {showRoleModal && (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center">
          <div className="bg-surface rounded-xl shadow-xl w-full max-w-md p-6">
            <h3 className="text-lg font-semibold text-text-main mb-4">
              Edit User Role
            </h3>

            <div className="mb-6 relative">
              <label className="block text-sm font-medium text-text-main mb-2">
                Role
              </label>
              <div className="relative">
                <select
                  value={selectedRoleId}
                  onChange={(e) => setSelectedRoleId(e.target.value)}
                  className="w-full appearance-none bg-surface border border-text-muted text-text-main py-2.5 px-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm"
                >
                  <option value="" disabled>
                    Select a role...
                  </option>
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.title}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={16}
                  className="absolute right-3 top-3 text-text-muted pointer-events-none"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-3">
              <Button variant="secondary" onClick={() => setShowRoleModal(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleRoleSave}
                loading={isLoading}
                disabled={!selectedRoleId || selectedRoleId === currentRoleId}
                className="min-w-[120px]"
              >
                {isLoading ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
