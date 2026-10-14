import * as React from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

const Sheet = SheetPrimitive.Root;
const SheetTrigger = SheetPrimitive.Trigger;
const SheetClose = SheetPrimitive.Close;
const SheetPortal = SheetPrimitive.Portal;

const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Overlay
    className={cn(
      "fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className,
    )}
    {...props}
    ref={ref}
  />
));
SheetOverlay.displayName = SheetPrimitive.Overlay.displayName;

const sheetVariants = cva(
  "fixed z-50 flex flex-col bg-card shadow-sheet transition ease-in-out data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:duration-300 data-[state=open]:duration-300",
  {
    variants: {
      side: {
        top: "inset-x-0 top-0 border-b data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top",
        bottom:
          "inset-x-0 bottom-0 rounded-t-3xl border-t data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
        left: "inset-y-0 left-0 h-full w-3/4 border-r data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left sm:max-w-sm",
        right:
          "inset-y-0 right-0 h-full w-full border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-md",
      },
    },
    defaultVariants: { side: "right" },
  },
);

interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content>,
    VariantProps<typeof sheetVariants> {
  accessibleTitle: string;
  accessibleDescription: string;
  hideClose?: boolean;
  swipeToClose?: boolean;
  onSwipeClose?: () => void;
}

const SheetContent = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Content>,
  SheetContentProps
>(({ side = "right", className, children, accessibleTitle, accessibleDescription, hideClose = false, swipeToClose = false, onSwipeClose, ...props }, ref) => {
  const start = React.useRef<{ x: number; y: number } | null>(null);
  const latest = React.useRef<{ x: number; y: number } | null>(null);
  const swipeClosed = React.useRef(false);
  const swipeScroll = React.useRef<HTMLElement | null>(null);

  function startSwipe(x: number, y: number) {
    start.current = { x, y };
    latest.current = start.current;
    swipeClosed.current = false;
  }

  function moveSwipe(x: number, y: number) {
    if (!start.current) return;
    latest.current = { x, y };
    maybeCloseFromSwipe();
  }

  function endSwipe() {
    maybeCloseFromSwipe();
    start.current = null;
    latest.current = null;
    swipeScroll.current = null;
  }

  function resetSwipe() {
    start.current = null;
    latest.current = null;
    swipeScroll.current = null;
  }

  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    startSwipe(event.clientX, event.clientY);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    moveSwipe(event.clientX, event.clientY);
  }

  function maybeCloseFromSwipe() {
    if (!start.current || !latest.current) return;
    if (swipeScroll.current && swipeScroll.current.scrollTop > 4) {
      resetSwipe();
      return;
    }
    const dx = latest.current.x - start.current.x;
    const dy = latest.current.y - start.current.y;
    if (!swipeClosed.current && dy > 70 && Math.abs(dx) < dy * 1.25) {
      swipeClosed.current = true;
      start.current = null;
      latest.current = null;
      onSwipeClose?.();
    }
  }

  function handlePointerUp() {
    endSwipe();
  }

  function findSwipeScroll(target: EventTarget | null): HTMLElement | null {
    return target instanceof Element ? target.closest<HTMLElement>("[data-swipe-scroll='true']") : null;
  }

  function isInteractive(target: EventTarget | null): boolean {
    return target instanceof Element
      ? Boolean(target.closest("button, input, textarea, select, a, [role='button'], [data-no-swipe-close='true']"))
      : false;
  }

  function handleSurfacePointerDown(event: React.PointerEvent<HTMLElement>) {
    if (!swipeToClose || side !== "bottom" || isInteractive(event.target)) return;
    const scroll = findSwipeScroll(event.target);
    if (scroll && scroll.scrollTop > 4) return;
    swipeScroll.current = scroll;
    startSwipe(event.clientX, event.clientY);
  }

  function handleSurfacePointerMove(event: React.PointerEvent<HTMLElement>) {
    if (!swipeToClose || side !== "bottom") return;
    moveSwipe(event.clientX, event.clientY);
  }

  function handleSurfacePointerUp() {
    if (!swipeToClose || side !== "bottom") return;
    endSwipe();
  }

  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        ref={ref}
        className={cn(sheetVariants({ side }), className)}
        {...props}
        onPointerDown={(event) => {
          props.onPointerDown?.(event);
          handleSurfacePointerDown(event);
        }}
        onPointerMove={(event) => {
          props.onPointerMove?.(event);
          handleSurfacePointerMove(event);
        }}
        onPointerUp={(event) => {
          props.onPointerUp?.(event);
          handleSurfacePointerUp();
        }}
        onPointerCancel={(event) => {
          props.onPointerCancel?.(event);
          resetSwipe();
        }}
      >
        <SheetPrimitive.Title className="sr-only">{accessibleTitle}</SheetPrimitive.Title>
        <SheetPrimitive.Description className="sr-only">{accessibleDescription}</SheetPrimitive.Description>
        {swipeToClose && (
          <button
            type="button"
            aria-label="Swipe down to close"
            className="absolute left-1/2 top-1 z-30 flex h-9 w-28 -translate-x-1/2 touch-none cursor-grab items-start justify-center rounded-full pt-2 active:cursor-grabbing sm:hidden"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={resetSwipe}
            onMouseDown={(event) => startSwipe(event.clientX, event.clientY)}
            onMouseMove={(event) => moveSwipe(event.clientX, event.clientY)}
            onMouseUp={endSwipe}
            onMouseLeave={endSwipe}
            onTouchStart={(event) => {
              const touch = event.touches[0];
              if (touch) startSwipe(touch.clientX, touch.clientY);
            }}
            onTouchMove={(event) => {
              event.preventDefault();
              const touch = event.touches[0];
              if (touch) moveSwipe(touch.clientX, touch.clientY);
            }}
            onTouchEnd={endSwipe}
            onTouchCancel={resetSwipe}
          >
            <span className="h-1.5 w-11 rounded-full bg-muted-foreground/30" aria-hidden />
          </button>
        )}
        {children}
        {!hideClose && (
          <SheetPrimitive.Close className="absolute right-4 top-4 rounded-full p-1 opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none">
            <X className="h-5 w-5" />
            <span className="sr-only">Close</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  );
});
SheetContent.displayName = SheetPrimitive.Content.displayName;

function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "sticky top-0 z-10 flex flex-col gap-1 border-b bg-card/95 px-5 py-4 backdrop-blur",
        className,
      )}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-10 flex flex-col gap-2 border-t bg-card/95 px-5 py-4 backdrop-blur pb-[calc(1rem+env(safe-area-inset-bottom))]",
        className,
      )}
      {...props}
    />
  );
}

const SheetTitle = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Title>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Title
    ref={ref}
    className={cn("text-base font-semibold text-foreground", className)}
    {...props}
  />
));
SheetTitle.displayName = SheetPrimitive.Title.displayName;

const SheetDescription = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Description>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
));
SheetDescription.displayName = SheetPrimitive.Description.displayName;

export {
  Sheet,
  SheetPortal,
  SheetOverlay,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
};
