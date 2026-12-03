import { beforeEach, describe, expect, it, vi } from "vitest";

const attachmentMock = vi.hoisted(() => ({ findFirst: vi.fn() }));
const projectMock = vi.hoisted(() => ({ findUnique: vi.fn() }));
const settingMock = vi.hoisted(() => ({ findUnique: vi.fn() }));
const getProjectRoleMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({
  prisma: {
    attachment: attachmentMock,
    project: projectMock,
    workspaceSetting: settingMock,
  },
}));

vi.mock("@/lib/project-auth", () => ({ getProjectRole: getProjectRoleMock }));

import { canReadEvidence } from "@/lib/project-evidence";

const STEP_EVIDENCE =
  "/api/uploads/projects/c83325d7-4b64-4d4a-aa58-81c0981b10b6/attachments/47e342a8-4d6f-4b43-a231-56b8f30cb5e1.png";

describe("canReadEvidence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    attachmentMock.findFirst.mockResolvedValue(null);
    projectMock.findUnique.mockResolvedValue(null);
    settingMock.findUnique.mockResolvedValue(null);
    getProjectRoleMock.mockResolvedValue(null);
  });

  // Step screenshots live inline on TestRunResult.stepResults and have no
  // Attachment row. Resolving only through the attachment table 404s them.
  describe("evidence with no attachment row", () => {
    it("serves a step screenshot in a public project to a signed-out viewer", async () => {
      projectMock.findUnique.mockResolvedValue({ code: "STSD", accessType: "PUBLIC" });

      expect(await canReadEvidence(STEP_EVIDENCE, null)).toBe(true);
      expect(projectMock.findUnique).toHaveBeenCalledWith({
        where: { id: "c83325d7-4b64-4d4a-aa58-81c0981b10b6" },
        select: { code: true, accessType: true },
      });
    });

    it("serves a step screenshot in a private project to a member", async () => {
      projectMock.findUnique.mockResolvedValue({ code: "FLR", accessType: "PRIVATE" });
      getProjectRoleMock.mockResolvedValue("VIEWER");

      expect(await canReadEvidence(STEP_EVIDENCE, "user-1")).toBe(true);
    });

    it("withholds a step screenshot in a private project from a non-member", async () => {
      projectMock.findUnique.mockResolvedValue({ code: "FLR", accessType: "PRIVATE" });
      getProjectRoleMock.mockResolvedValue(null);

      expect(await canReadEvidence(STEP_EVIDENCE, "outsider")).toBe(false);
    });

    it("withholds evidence whose project no longer exists", async () => {
      expect(await canReadEvidence(STEP_EVIDENCE, "user-1")).toBe(false);
    });
  });

  describe("evidence with an attachment row", () => {
    it("serves a public project's attachment to a signed-out viewer", async () => {
      attachmentMock.findFirst.mockResolvedValue({
        project: { code: "STSD", accessType: "PUBLIC" },
      });

      expect(await canReadEvidence("/api/uploads/legacy.png", null)).toBe(true);
      expect(projectMock.findUnique).not.toHaveBeenCalled();
    });

    it("withholds a private project's attachment from a non-member", async () => {
      attachmentMock.findFirst.mockResolvedValue({
        project: { code: "FLR", accessType: "PRIVATE" },
      });

      expect(await canReadEvidence("/api/uploads/legacy.png", "outsider")).toBe(false);
    });
  });

  it("serves the workspace logo, which belongs to no project", async () => {
    settingMock.findUnique.mockResolvedValue({ value: "/api/uploads/logo.png" });

    expect(await canReadEvidence("/api/uploads/logo.png", null)).toBe(true);
  });

  it("withholds an unknown key", async () => {
    expect(await canReadEvidence("/api/uploads/guessed.png", "user-1")).toBe(false);
  });
});
