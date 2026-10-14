import { Copy, Share2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

async function copyText(value: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const input = document.createElement("textarea");
  input.value = value;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.appendChild(input);
  input.select();
  const copied = document.execCommand("copy");
  input.remove();
  if (!copied) throw new Error("Clipboard is unavailable.");
}

export function EntityShareActions({ publicId, title, path }: { publicId: string; title: string; path: string }) {
  const url = `${window.location.origin}${path}`;

  async function handleCopyId() {
    try {
      await copyText(publicId);
      toast.success(`${publicId} copied.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't copy the ID.");
    }
  }

  async function handleShare() {
    try {
      if (navigator.share) {
        await navigator.share({ title: `${publicId} · ${title}`, text: `${publicId} · ${title}`, url });
        return;
      }
      await copyText(url);
      toast.success("Share link copied.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error(error instanceof Error ? error.message : "Couldn't share this link.");
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" className="min-h-11 gap-2" onClick={handleCopyId}>
        <Copy className="h-4 w-4" aria-hidden />
        Copy ID
      </Button>
      <Button type="button" variant="outline" size="sm" className="min-h-11 gap-2" onClick={handleShare}>
        <Share2 className="h-4 w-4" aria-hidden />
        Share link
      </Button>
    </div>
  );
}
