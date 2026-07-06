import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

/**
 * Standalone reusable markdown renderer with explicit Tailwind element styling.
 * Uses react-markdown + remark-gfm (GFM: tables, strikethrough, task lists).
 * No raw HTML — safe by default.
 */
export function Markdown({ content, className }: { content: string; className?: string }) {
  return (
    <div className={cn("max-w-none space-y-2 break-words text-sm leading-relaxed text-foreground", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ node: _n, className: cls, ...props }) => (
            <p className={cn("my-2 whitespace-pre-wrap", cls)} {...props} />
          ),
          h1: ({ node: _n, className: cls, ...props }) => (
            <h1 className={cn("mb-1 mt-3 text-base font-semibold", cls)} {...props} />
          ),
          h2: ({ node: _n, className: cls, ...props }) => (
            <h2 className={cn("mb-1 mt-3 text-sm font-semibold", cls)} {...props} />
          ),
          h3: ({ node: _n, className: cls, ...props }) => (
            <h3 className={cn("mb-1 mt-2 text-sm font-semibold", cls)} {...props} />
          ),
          ul: ({ node: _n, className: cls, ...props }) => (
            <ul className={cn("my-2 ml-4 list-disc space-y-1", cls)} {...props} />
          ),
          ol: ({ node: _n, className: cls, ...props }) => (
            <ol className={cn("my-2 ml-4 list-decimal space-y-1", cls)} {...props} />
          ),
          li: ({ node: _n, className: cls, ...props }) => (
            <li className={cn("my-0.5", cls)} {...props} />
          ),
          a: ({ node: _n, className: cls, ...props }) => (
            <a
              className={cn("font-medium text-orbit-primary underline underline-offset-2", cls)}
              target="_blank"
              rel="noreferrer"
              {...props}
            />
          ),
          code: ({ node: _n, className: cls, ...props }) => (
            <code
              className={cn("rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]", cls)}
              {...props}
            />
          ),
          pre: ({ node: _n, className: cls, ...props }) => (
            <pre
              className={cn("overflow-x-auto rounded-lg bg-muted p-3 text-xs leading-relaxed", cls)}
              {...props}
            />
          ),
          blockquote: ({ node: _n, className: cls, ...props }) => (
            <blockquote
              className={cn("my-2 border-l-2 border-muted-foreground/40 pl-3 text-muted-foreground", cls)}
              {...props}
            />
          ),
          hr: ({ node: _n, ...props }) => (
            <hr className="my-3 border-border" {...props} />
          ),
          strong: ({ node: _n, className: cls, ...props }) => (
            <strong className={cn("font-semibold", cls)} {...props} />
          ),
          em: ({ node: _n, className: cls, ...props }) => (
            <em className={cn("italic", cls)} {...props} />
          ),
          table: ({ node: _n, className: cls, ...props }) => (
            <div className="my-2 overflow-x-auto">
              <table className={cn("w-full border-collapse text-xs", cls)} {...props} />
            </div>
          ),
          thead: ({ node: _n, className: cls, ...props }) => (
            <thead className={cn("bg-muted/50", cls)} {...props} />
          ),
          th: ({ node: _n, className: cls, ...props }) => (
            <th className={cn("border border-border px-2 py-1 text-left font-medium", cls)} {...props} />
          ),
          td: ({ node: _n, className: cls, ...props }) => (
            <td className={cn("border border-border px-2 py-1", cls)} {...props} />
          ),
          tr: ({ node: _n, className: cls, ...props }) => (
            <tr className={cn("even:bg-muted/20", cls)} {...props} />
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
