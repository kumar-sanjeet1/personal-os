import remarkGfm from "remark-gfm";
import { MarkdownTextPrimitive } from "@assistant-ui/react-markdown";

import { cn } from "@/lib/utils";

/**
 * Assistant message text rendered as GitHub-flavored markdown with smooth
 * streaming. Used as the `Text` part component in the assistant-ui Thread,
 * replacing the old hand-rolled bold+list parser.
 */
export function MarkdownText() {
  return (
    <MarkdownTextPrimitive
      smooth
      remarkPlugins={[remarkGfm]}
      className="space-y-2 break-words text-sm leading-relaxed"
      components={{
        p: ({ node: _n, className, ...props }) => (
          <p className={cn("whitespace-pre-wrap", className)} {...props} />
        ),
        strong: ({ node: _n, className, ...props }) => (
          <strong className={cn("font-semibold", className)} {...props} />
        ),
        ul: ({ node: _n, className, ...props }) => (
          <ul className={cn("ml-4 list-disc space-y-1", className)} {...props} />
        ),
        ol: ({ node: _n, className, ...props }) => (
          <ol className={cn("ml-4 list-decimal space-y-1", className)} {...props} />
        ),
        a: ({ node: _n, className, ...props }) => (
          <a
            className={cn("font-medium text-orbit-primary underline underline-offset-2", className)}
            target="_blank"
            rel="noreferrer"
            {...props}
          />
        ),
        code: ({ node: _n, className, ...props }) => (
          <code
            className={cn("rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]", className)}
            {...props}
          />
        ),
        pre: ({ node: _n, className, ...props }) => (
          <pre
            className={cn("overflow-x-auto rounded-lg bg-muted p-3 text-xs leading-relaxed", className)}
            {...props}
          />
        ),
        h1: ({ node: _n, className, ...props }) => (
          <h3 className={cn("text-sm font-semibold", className)} {...props} />
        ),
        h2: ({ node: _n, className, ...props }) => (
          <h3 className={cn("text-sm font-semibold", className)} {...props} />
        ),
        h3: ({ node: _n, className, ...props }) => (
          <h3 className={cn("text-sm font-semibold", className)} {...props} />
        ),
        table: ({ node: _n, className, ...props }) => (
          <div className="overflow-x-auto">
            <table className={cn("w-full border-collapse text-xs", className)} {...props} />
          </div>
        ),
        th: ({ node: _n, className, ...props }) => (
          <th className={cn("border px-2 py-1 text-left font-medium", className)} {...props} />
        ),
        td: ({ node: _n, className, ...props }) => (
          <td className={cn("border px-2 py-1", className)} {...props} />
        ),
      }}
    />
  );
}
