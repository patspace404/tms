import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { AttachmentPlayer } from "@/components/attachments/AttachmentPlayer";
import { isVideoUrl } from "@/lib/attachment-kind";
import { BrandTile } from "@/components/ui/BrandMark";

/**
 * A page whose whole job is to play one attachment.
 *
 * It exists because an exported PDF is read outside the app, often by someone
 * who will never log in, and a link to a `.mov` downloads instead of playing.
 * See `watchUrlFor` in lib/attachment-kind.ts.
 *
 * It is deliberately public, exactly as public as the bytes it points at:
 * `/api/uploads/[...filename]` has no auth either, and the shared report that
 * carries these links does not require a session. Anyone who can guess the
 * UUID in the key could already fetch the file directly; this page adds a
 * player, not access.
 */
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
