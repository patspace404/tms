import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { AttachmentPlayer } from "@/components/attachments/AttachmentPlayer";
import { isVideoUrl } from "@/lib/attachment-kind";
import { BrandTile } from "@/components/ui/BrandMark";

import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { canReadEvidence } from "@/lib/project-evidence";

export default async function AttachmentPage(
  props: PageProps<"/attachments/[...key]">,
) {
  const { key } = await props.params;
  const path = key.join("/");

  // Same guard as the route that serves the bytes — a key is a stored object
  // path, never a way to walk the filesystem.
  if (!path || path.includes("..")) notFound();

  const src = `/api/uploads/${path}`;
  if (!isVideoUrl(src)) notFound();
  const session = await getServerSession(authOptions);
  if (!await canReadEvidence(src, (session?.user as { id?: string } | undefined)?.id)) notFound();

  const name =
    decodeURIComponent(path.split("/").pop() || "") || "Recording";

  return (
    <main className="min-h-dvh bg-[image:var(--accent-canvas)] text-text-main">
      <header className="flex items-center gap-[11px] border-b border-border bg-surface px-[20px] py-[12px]">
        <BrandTile size={26} />
        <div className="min-w-0">
          <h1 className="truncate text-[16px] font-semibold">{name}</h1>
          <p className="text-[11.5px] text-text-faint">
            Test evidence · QMaster
          </p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1000px] px-[16px] py-[28px]">
        <AttachmentPlayer src={src} name={name} />

        <Link
          href="/"
          className="mt-[26px] inline-flex items-center gap-[7px] text-[13px] text-text-muted transition-colors hover:text-text-main"
        >
          <ArrowLeft size={15} />
          Go to QMaster
        </Link>
      </div>
    </main>
  );
}
