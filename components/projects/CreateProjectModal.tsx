"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { X, HelpCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";

type AccessType = "private" | "public";
type MemberAccess = "all" | "group" | "none";
type WorkspaceGroup = {
  id: string;
  title: string;
  members: number;
};

export function CreateProjectModal() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [accessType, setAccessType] = useState<AccessType>("private");
  const [memberAccess, setMemberAccess] = useState<MemberAccess>("all");
  const [groups, setGroups] = useState<WorkspaceGroup[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  React.useEffect(() => {
    fetch("/api/workspace/groups")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setGroups(data);
      })
      .catch(() => setGroups([]));
  }, []);

  const handleClose = () => {
    router.push("/projects");
  };

  const toggleGroup = (groupId: string) => {
    setSelectedGroupIds((current) =>
      current.includes(groupId)
        ? current.filter((id) => id !== groupId)
        : [...current, groupId],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          code,
          description,
          accessType: accessType === "public" ? "PUBLIC" : "PRIVATE",
          memberAccess,
          groupIds: memberAccess === "group" ? selectedGroupIds : [],
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to create project");
      }

      // Reset form
      setName("");
      setCode("");
      setDescription("");

      handleClose();
      router.refresh(); // Refresh the list of projects
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setLoading(false);
    }
  };

  // Auto-generate code from name
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newName = e.target.value;
    setName(newName);

    // Only auto-generate if code is empty or matches previous auto-generation
    if (
      !code ||
      code ===
        name
          .substring(0, code.length)
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
    ) {
      const newCode = newName
        .substring(0, 3)
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");
      setCode(newCode);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[var(--bg-overlay)] p-3 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="create-project-title" className="qm-panel flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden bg-surface">
        {/* Header */}
        <header className="flex items-center justify-between px-6 py-4 shrink-0">
          <h2 id="create-project-title" className="text-[20px] font-semibold text-text-main">
            Create new project
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close create project"
            className="p-2 text-text-muted hover:bg-surface-hover hover:text-text-muted rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </header>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <form
            id="create-project-form"
            onSubmit={handleSubmit}
            className="space-y-6"
          >
            {error && (
              <div className="p-4 bg-danger-soft border border-danger/25 rounded-lg flex items-center text-danger-foreground text-sm">
                <AlertCircle size={16} className="mr-2 shrink-0" />
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-text-main mb-1">
                Project name <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={handleNameChange}
                placeholder="For example: Web Application"
                className="w-full px-3 py-2 border border-text-muted rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
              />
            </div>

            <div>
              <div className="flex items-center mb-1">
                <label className="block text-sm font-semibold text-text-main">
                  Project code <span className="text-danger">*</span>
                </label>
                <HelpCircle size={14} className="ml-1.5 text-text-muted" />
              </div>
              <input
                type="text"
                required
                value={code}
                onChange={(e) =>
                  setCode(
                    e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
                  )
                }
                placeholder="For example: WA"
                className="w-full px-3 py-2 border border-text-muted rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-text-main mb-1">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                placeholder="Write a few sentences about your project"
                className="w-full px-3 py-2 border border-text-muted rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-8">
              {/* Project access type */}
              <div>
                <label className="block text-sm font-semibold text-text-main mb-3">
                  Project access type
                </label>
                <div className="space-y-3">
                  <label className="flex items-center space-x-3 cursor-pointer group">
                    <div className="relative flex items-center justify-center w-5 h-5">
                      <input
                        type="radio"
                        name="accessType"
                        value="private"
                        checked={accessType === "private"}
                        onChange={(e) =>
                          setAccessType(e.target.value as AccessType)
                        }
                        className="peer sr-only"
                      />
                      <div className="w-4 h-4 border-2 border-text-muted rounded-full peer-checked:border-blue-600 group-hover:border-blue-400 transition-colors"></div>
                      <div className="absolute w-2 h-2 bg-primary rounded-full scale-0 peer-checked:scale-100 transition-transform"></div>
                    </div>
                    <span className="text-sm font-medium text-text-main">
                      Private
                    </span>
                  </label>

                  <label className="flex items-center space-x-3 cursor-pointer group">
                    <div className="relative flex items-center justify-center w-5 h-5">
                      <input
                        type="radio"
                        name="accessType"
                        value="public"
                        checked={accessType === "public"}
                        onChange={(e) =>
                          setAccessType(e.target.value as AccessType)
                        }
                        className="peer sr-only"
                      />
                      <div className="w-4 h-4 border-2 border-text-muted rounded-full peer-checked:border-blue-600 group-hover:border-blue-400 transition-colors"></div>
                      <div className="absolute w-2 h-2 bg-primary rounded-full scale-0 peer-checked:scale-100 transition-transform"></div>
                    </div>
                    <span className="text-sm font-medium text-text-main">
                      Public
                    </span>
                  </label>
                </div>
              </div>

              {/* Member access */}
              <div>
                <label className="block text-sm font-semibold text-text-main mb-3">
                  Member access
                </label>
                <div className="space-y-3">
                  <label className="flex items-center space-x-3 cursor-pointer group">
                    <div className="relative flex items-center justify-center w-5 h-5">
                      <input
                        type="radio"
                        name="memberAccess"
                        value="all"
                        checked={memberAccess === "all"}
                        onChange={(e) =>
                          setMemberAccess(e.target.value as MemberAccess)
                        }
                        className="peer sr-only"
                      />
                      <div className="w-4 h-4 border-2 border-text-muted rounded-full peer-checked:border-blue-600 group-hover:border-blue-400 transition-colors"></div>
                      <div className="absolute w-2 h-2 bg-primary rounded-full scale-0 peer-checked:scale-100 transition-transform"></div>
                    </div>
                    <span className="text-sm font-medium text-text-main">
                      Add all members to this project
                    </span>
                  </label>

                  <label className="flex items-center space-x-3 cursor-pointer group">
                    <div className="relative flex items-center justify-center w-5 h-5">
                      <input
                        type="radio"
                        name="memberAccess"
                        value="group"
                        checked={memberAccess === "group"}
                        onChange={(e) =>
                          setMemberAccess(e.target.value as MemberAccess)
                        }
                        className="peer sr-only"
                      />
                      <div className="w-4 h-4 border-2 border-text-muted rounded-full peer-checked:border-blue-600 group-hover:border-blue-400 transition-colors"></div>
                      <div className="absolute w-2 h-2 bg-primary rounded-full scale-0 peer-checked:scale-100 transition-transform"></div>
                    </div>
                    <span className="text-sm font-medium text-text-main">
                      Group access
                    </span>
                  </label>

                  <label className="flex items-center space-x-3 cursor-pointer group">
                    <div className="relative flex items-center justify-center w-5 h-5">
                      <input
                        type="radio"
                        name="memberAccess"
                        value="none"
                        checked={memberAccess === "none"}
                        onChange={(e) =>
                          setMemberAccess(e.target.value as MemberAccess)
                        }
                        className="peer sr-only"
                      />
                      <div className="w-4 h-4 border-2 border-text-muted rounded-full peer-checked:border-blue-600 group-hover:border-blue-400 transition-colors"></div>
                      <div className="absolute w-2 h-2 bg-primary rounded-full scale-0 peer-checked:scale-100 transition-transform"></div>
                    </div>
                    <span className="text-sm font-medium text-text-main">
                      Don&apos;t add members
                    </span>
                  </label>

                  {memberAccess === "group" && (
                    <div className="ml-8 space-y-2">
                      {groups.length > 0 ? (
                        groups.map((group) => (
                          <label
                            key={group.id}
                            className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm cursor-pointer hover:bg-surface-hover"
                          >
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={selectedGroupIds.includes(group.id)}
                                onChange={() => toggleGroup(group.id)}
                                className="h-4 w-4 rounded border-border text-primary-text focus:ring-primary"
                              />
                              <span className="font-medium text-text-main">
                                {group.title}
                              </span>
                            </span>
                            <span className="text-xs text-text-muted">
                              {group.members} members
                            </span>
                          </label>
                        ))
                      ) : (
                        <div className="rounded-md border border-border px-3 py-2 text-xs text-text-muted">
                          No groups available.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </form>
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-end px-6 py-4 bg-surface-hover border-t border-border shrink-0 space-x-3">
          <Button type="button" variant="secondary" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            form="create-project-form"
            type="submit"
            disabled={
              !name ||
              !code ||
              (memberAccess === "group" && selectedGroupIds.length === 0)
            }
            loading={loading}
          >
            {loading ? "Creating…" : "Create project"}
          </Button>
        </footer>
      </div>
    </div>
  );
}
