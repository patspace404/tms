"use client";

import { useState } from "react";
import { AlertTriangle, Download, Play } from "lucide-react";

/**
 * The player behind a "watch the recording" link in a test report.
 *
 * Most screen recordings in the repository are `.mov` straight off a Mac:
 * H.264 inside a QuickTime container, which every browser decodes happily as
 * long as it is handed to a `<video>` rather than opened as a page. A few are
 * not — HEVC from a newer iPhone, or ProRes from a capture card — and those
 * fail silently with a black rectangle unless something says so. Hence the
 * error branch: the file is still there, and the download is still the right
 * answer, it just stops being the *first* answer.
 */
export function AttachmentPlayer({
  src,
  name,
}: {
  src: string;
  name: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="w-full">
      {failed ? (
        <div className="flex flex-col items-center gap-[14px] rounded-[14px] border border-border bg-surface px-[28px] py-[44px] text-center">
          <AlertTriangle size={30} className="text-warning" />
          <div>
            <p className="text-[15px] font-semibold text-text-main">
              This browser cannot play this recording
            </p>
            <p className="mt-[5px] max-w-[46ch] text-[13px] leading-[1.55] text-text-muted">
              The file is fine — its video is in a format the browser has no
              decoder for, which usually means HEVC or ProRes. Download it and
              open it in a media player.
            </p>
          </div>
          <a
            href={src}
            download={name}
            className="inline-flex h-[40px] items-center gap-[8px] rounded-[10px] bg-primary px-[18px] text-[13.5px] font-bold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Download size={17} />
            Download the recording
          </a>
        </div>
      ) : (
        <video
          src={src}
          controls
          playsInline
          preload="metadata"
          onError={() => setFailed(true)}
          className="w-full rounded-[14px] border border-border bg-black"
          style={{ maxHeight: "72vh" }}
        >
          {/* Reached only by a browser with no <video> at all. */}
          <a href={src}>Download {name}</a>
        </video>
      )}

      {!failed && (
        <div className="mt-[14px] flex flex-wrap items-center gap-x-[18px] gap-y-[8px]">
          <span className="inline-flex items-center gap-[7px] text-[12.5px] text-text-faint">
            <Play size={14} />
            Press play, or scrub to the moment you need
          </span>
          <a
            href={src}
            download={name}
            className="inline-flex items-center gap-[6px] text-[12.5px] font-semibold text-primary-text hover:underline"
          >
            <Download size={14} />
            Download instead
          </a>
        </div>
      )}
    </div>
  );
}
