import { beforeEach, describe, expect, it, vi } from "vitest";

const userMock = vi.hoisted(() => ({ findUnique: vi.fn() }));
const projectMock = vi.hoisted(() => ({ findUnique: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { user: userMock, project: projectMock },
}));

import { getProjectRole, requireProjectRole } from "@/lib/project-auth";

describe("getProjectRole", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    projectMock.findUnique.mockResolvedValue({ accessType: "PUBLIC", members: [], groups: [] });
  });

  it("returns ADMIN when user is system ADMIN regardless of membership", async () => {
    userMock.findUnique.mockResolvedValue({ isActive: true, role: "ADMIN" });

    const role = await getProjectRole("FIN", "user-001");

    expect(role).toBe("ADMIN");
  });

  it("returns null when project does not exist", async () => {
    userMock.findUnique.mockResolvedValue({ isActive: true, role: "USER" });
    projectMock.findUnique.mockResolvedValue(null);

    const role = await getProjectRole("NOTEXIST", "user-001");

    expect(role).toBeNull();
  });

  it("returns member role when user is an explicit project member", async () => {
    userMock.findUnique.mockResolvedValue({ isActive: true, role: "USER" });
    projectMock.findUnique.mockResolvedValue({ accessType: "PUBLIC", members: [{ role: "VIEWER" }], groups: [] });

    const role = await getProjectRole("FIN", "user-001");

    expect(role).toBe("VIEWER");
  });

  it("defaults to VIEWER when user is not an explicit project member", async () => {
    userMock.findUnique.mockResolvedValue({ isActive: true, role: "USER" });
    projectMock.findUnique.mockResolvedValue({ accessType: "PUBLIC", members: [], groups: [] });

    const role = await getProjectRole("FIN", "user-001");

    expect(role).toBe("VIEWER");
  });

  // The workspace "Administrator" and "Owner" roles carry permissions: ["all"].
  // Before this, that badge granted nothing inside a project: the holder
  // resolved to VIEWER and lost every create button with no explanation.
  it('returns ADMIN for a workspace role carrying "all", without membership', async () => {
    userMock.findUnique.mockResolvedValue({ isActive: true, role: "USER",
      workspaceRole: { permissions: ["all"] },
    });

    const role = await getProjectRole("FIN", "user-001");

    expect(role).toBe("ADMIN");
  });

  it('returns ADMIN for a workspace role granted "prj-owner" explicitly', async () => {
    userMock.findUnique.mockResolvedValue({ isActive: true, role: "USER",
      workspaceRole: { permissions: ["tc-repository", "prj-owner"] },
    });

    expect(await getProjectRole("FIN", "user-001")).toBe("ADMIN");
  });

  it("leaves a limited workspace role to its project membership", async () => {
    // "Member" holds tc-repository + tc-create — real permissions, but not
    // project ownership, so it must not be promoted.
    userMock.findUnique.mockResolvedValue({ isActive: true, role: "USER",
      workspaceRole: { permissions: ["tc-repository", "tc-create"] },
    });
    projectMock.findUnique.mockResolvedValue({ accessType: "PUBLIC", members: [{ role: "EDITOR" }], groups: [] });

    expect(await getProjectRole("FIN", "user-001")).toBe("EDITOR");
  });

  it("leaves a read-only workspace role as VIEWER", async () => {
    userMock.findUnique.mockResolvedValue({ isActive: true, role: "USER",
      workspaceRole: { permissions: ["tc-repository", "tr-view", "ws-users-view"] },
    });
    projectMock.findUnique.mockResolvedValue({ accessType: "PUBLIC", members: [], groups: [] });

    expect(await getProjectRole("FIN", "user-001")).toBe("VIEWER");
  });
});

describe("requireProjectRole", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    projectMock.findUnique.mockResolvedValue({ accessType: "PUBLIC", members: [], groups: [] });
  });

  it("returns true when user role is in allowed list", async () => {
    userMock.findUnique.mockResolvedValue({ isActive: true, role: "USER" });
    projectMock.findUnique.mockResolvedValue({ accessType: "PUBLIC", members: [{ role: "EDITOR" }], groups: [] });

    const result = await requireProjectRole("FIN", "user-001", ["EDITOR", "ADMIN"]);

    expect(result).toBe(true);
  });

  it("returns false when user role is not in allowed list", async () => {
    userMock.findUnique.mockResolvedValue({ isActive: true, role: "USER" });
    projectMock.findUnique.mockResolvedValue({ accessType: "PUBLIC", members: [{ role: "VIEWER" }], groups: [] });

    const result = await requireProjectRole("FIN", "user-001", ["EDITOR", "ADMIN"]);

    expect(result).toBe(false);
  });

  it("returns false when project does not exist", async () => {
    userMock.findUnique.mockResolvedValue({ isActive: true, role: "USER" });
    projectMock.findUnique.mockResolvedValue(null);

    const result = await requireProjectRole("NOTEXIST", "user-001", ["EDITOR"]);

    expect(result).toBe(false);
  });
});
