/**
 * What kind of thing an attachment is, judged from its URL.
 *
 * This lived as three copies of the same regex in the run screen — thumbnail,
 * evidence strip and lightbox — and none of them listed `.mov`. Every screen
 * recording made on a Mac is a `.mov`, so each one uploaded fine and then
 * rendered as a broken image in all three places.
 */

const VIDEO = /\.(mp4|webm|ogg|ogv|mov|m4v|avi|mkv)$/i;
const DOCUMENT = /\.(zip|pdf|csv|txt|log|json|har|doc|docx|xls|xlsx)$/i;

export function isVideoUrl(url?: string): boolean {
  return Boolean(url && VIDEO.test(url));
}

export function isDocumentUrl(url?: string): boolean {
  return Boolean(url && DOCUMENT.test(url));
}

/**
 * Where to send someone who wants to *watch* a video attachment.
 *
 * Linking straight at the file works for an image, which the browser renders,
 * and for a PDF, which it opens in its own viewer. A screen recording is
 * neither: every Mac capture is `video/quicktime`, and navigating the top of
 * the window to one makes Chrome download it rather than play it. That is the
 * wrong end of the trip when the link is printed in a test report a customer
 * is reading — they wanted to see the evidence, not collect a file.
 *
 * Inside a `<video>` element the same bytes are a media load rather than a
 * navigation, and the browser decodes them. So the link points at a page that
 * holds the player, and the player points at the file.
 *
 * Returns null when there is no viewer for that URL — a file uploaded before
 * attachments were proxied through this app, say — and the caller should link
 * at the file itself.
 */
export function watchUrlFor(url?: string): string | null {
  if (!url || !isVideoUrl(url)) return null;
  const prefix = "/api/uploads/";
  return url.startsWith(prefix)
    ? `/attachments/${url.slice(prefix.length)}`
    : null;
}
