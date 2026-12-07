import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/cn";

export interface HeaderMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  checked?: boolean;
  groupLabel?: string;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

interface HeaderMoreMenuProps {
  items: HeaderMenuItem[];
  className?: string;
  label?: string;
  controls?: React.ReactNode;
}

export function HeaderMoreMenu({ items, className, label = "More actions", controls }: HeaderMoreMenuProps) {
  const [open, setOpen] = useState(false);
  const [menuCoords, setMenuCoords] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const hasControls = controls !== undefined;

  // Position the portaled menu directly under the trigger button
  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setMenuCoords({
      ...(window.innerHeight - rect.bottom < Math.min(280, rect.top)
        ? { bottom: window.innerHeight - rect.top + 6 }
        : { top: rect.bottom + 6 }),
      right: Math.min(Math.max(8, window.innerWidth - rect.right), Math.max(8, window.innerWidth - 216)),
    });
  };

  const handleToggle = () => {
    if (!open) {
      updatePosition();
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  // Keyboard navigation & outside click
  useEffect(() => {
    if (!open) return;

    // Focus first item upon opening
    const rafId = requestAnimationFrame(() => {
      const firstItem = menuRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])');
      firstItem?.focus();
    });

    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        !(hasControls && target instanceof Element && target.closest("[data-chat-header-popover]")) &&
        menuRef.current &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (hasControls && document.querySelector("[data-chat-header-popover]")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }

      if (!menuRef.current) return;
      if (hasControls && !menuRef.current.contains(document.activeElement)) return;
      const menuItems = Array.from(
        menuRef.current.querySelectorAll<HTMLButtonElement>("button:not([disabled])"),
      );
      if (menuItems.length === 0) return;

      const activeIdx = menuItems.indexOf(document.activeElement as HTMLButtonElement);

      if (e.key === "ArrowDown") {
        e.preventDefault();
        const nextIdx = (activeIdx + 1) % menuItems.length;
        menuItems[nextIdx]?.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prevIdx = (activeIdx - 1 + menuItems.length) % menuItems.length;
        menuItems[prevIdx]?.focus();
      } else if (e.key === "Tab") {
        e.preventDefault();
        if (e.shiftKey) {
          const prevIdx = (activeIdx - 1 + menuItems.length) % menuItems.length;
          menuItems[prevIdx]?.focus();
        } else {
          const nextIdx = (activeIdx + 1) % menuItems.length;
          menuItems[nextIdx]?.focus();
        }
      }
    };

    const onScrollOrResize = () => {
      updatePosition();
    };

    window.addEventListener("mousedown", onMouseDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("mousedown", onMouseDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, hasControls]);

  return (
    <div className={cn("relative inline-flex items-center", className)}>
      <button
        ref={triggerRef}
        type="button"
        data-invoker="more-actions"
        aria-label={label}
        aria-haspopup={hasControls ? "dialog" : "menu"}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={label}
        onClick={handleToggle}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
            if (!open) {
              e.preventDefault();
              updatePosition();
              setOpen(true);
            }
          }
        }}
        className={cn(
          "rounded-md p-1.5 text-ink-secondary hover:bg-raised hover:text-ink transition-colors focus-visible:ring-2 focus-visible:ring-accent",
          open && "bg-raised text-ink",
        )}
      >
        <MoreHorizontal size={16} />
      </button>

      {open &&
        menuCoords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role={hasControls ? "dialog" : "menu"}
            aria-label={label}
            style={{
              position: "fixed",
              top: menuCoords.top,
              bottom: menuCoords.bottom,
              right: menuCoords.right,
              zIndex: 50,
            }}
            className={cn(
              "w-52 max-w-[calc(100vw_-_16px)] max-h-[min(80vh,340px)] overflow-y-auto rounded-xl border bg-panel p-1.5 shadow-2xl animate-in fade-in zoom-in-95 duration-100",
              hasControls ? "chat-control-border" : "border-hairline/60",
            )}
          >
            {hasControls && <div className="flex flex-wrap items-center gap-1.5 p-1">{controls}</div>}
            {items.map((item) => (
              <div key={item.id} role="presentation">
              {item.groupLabel && <div role="presentation" className="mt-1 border-t border-hairline/50 px-2.5 pt-2 pb-1 text-[11px] text-ink-secondary">{item.groupLabel}</div>}
              <button
                type="button"
                role={hasControls ? undefined : item.checked === undefined ? "menuitem" : "menuitemradio"}
                aria-checked={hasControls ? undefined : item.checked}
                aria-pressed={hasControls ? item.checked : undefined}
                data-invoker={item.id}
                tabIndex={-1}
                onClick={(event) => {
                  setOpen(false);
                  item.onClick(event);
                  triggerRef.current?.focus();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-ink transition-colors hover:bg-raised-hover focus:bg-raised-hover focus:outline-none"
              >
                {item.icon && <span className="shrink-0 text-ink-secondary">{item.icon}</span>}
                <span className="truncate">{item.label}</span>
              </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
