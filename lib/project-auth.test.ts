import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { getProjectRole, requireProjectRole } from "@/lib/project-auth";
import { prisma } from "@/lib/prisma";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
    },
    project: {
      findUnique: vi.fn(),
    },
  },
}));

const userFindUnique = prisma.user.findUnique as unknown as Mock;
const projectFindUnique = prisma.project.findUnique as unknown as Mock;

describe("project authorization helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns ADMIN for system admins on an existing project without membership", async () => {
    userFindUnique.mockResolvedValue({ isActive: true, role: "ADMIN" });
    projectFindUnique.mockResolvedValue({ accessType: "PRIVATE", members: [], groups: [] });

    await expect(getProjectRole("PRO", "user-1")).resolves.toBe("ADMIN");

  });

  it("returns null when the project code does not exist", async () => {
    userFindUnique.mockResolvedValue({ isActive: true, role: "USER" });
    projectFindUnique.mockResolvedValue(null);

    await expect(getProjectRole("MISSING", "user-1")).resolves.toBeNull();
  });

  it("returns the assigned project member role", async () => {
    userFindUnique.mockResolvedValue({ isActive: true, role: "USER" });
    projectFindUnique.mockResolvedValue({ accessType: "PUBLIC", members: [{ role: "EDITOR" }], groups: [] });

    await expect(getProjectRole("PRO", "user-1")).resolves.toBe("EDITOR");
  });

  it("falls back to VIEWER for non-members of an existing project", async () => {
    userFindUnique.mockResolvedValue({ isActive: true, role: "USER" });
    projectFindUnique.mockResolvedValue({ accessType: "PUBLIC", members: [], groups: [] });

    await expect(getProjectRole("PRO", "user-1")).resolves.toBe("VIEWER");
  });

  it("requires membership for private projects and honours a currently assigned group", async () => {
    userFindUnique.mockResolvedValue({ isActive: true, role: "USER" });
    projectFindUnique.mockResolvedValueOnce({ accessType: "PRIVATE", members: [], groups: [] });
    await expect(getProjectRole("PRO", "user-1")).resolves.toBeNull();
    projectFindUnique.mockResolvedValueOnce({ accessType: "PRIVATE", members: [], groups: [{ id: "group-1" }] });
    await expect(getProjectRole("PRO", "user-1")).resolves.toBe("VIEWER");
  });

  it("rejects a deactivated system administrator", async () => {
    userFindUnique.mockResolvedValue({ isActive: false, role: "ADMIN" });
    await expect(getProjectRole("PRO", "user-1")).resolves.toBeNull();
  });

  it("checks required roles against the resolved role", async () => {
    userFindUnique.mockResolvedValue({ isActive: true, role: "USER" });
    projectFindUnique.mockResolvedValue({ accessType: "PUBLIC", members: [{ role: "EDITOR" }], groups: [] });

    await expect(requireProjectRole("PRO", "user-1", ["ADMIN", "EDITOR"])).resolves.toBe(true);
    await expect(requireProjectRole("PRO", "user-1", ["ADMIN"])).resolves.toBe(false);
  });
});
