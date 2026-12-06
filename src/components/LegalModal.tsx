import { useEffect, useRef } from "react";
import type { LegalKind } from "./FormModal";

interface LegalModalProps {
  kind: LegalKind;
  onClose: () => void;
}

export function LegalModal({ kind, onClose }: LegalModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            "a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])",
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="modal-sheet modal-sheet--narrow"
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-modal-title"
      >
        <div className="modal-header">
          <h2 id="legal-modal-title" ref={headingRef} tabIndex={-1} className="modal-title">
            {kind === "privacy" ? "Privacy" : "Terms"}
          </h2>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div className="modal-body legal-subview">
          {kind === "privacy" ? (
            <>
              <p>
                Gérer Build Studio collects only the details you submit in the Book a demo or Join the
                waitlist forms to coordinate walkthroughs and share beta invites.
              </p>
              <p>
                We never sell your contact details. To update or delete your request, email{" "}
                <a href="mailto:thegerer.company@gmail.com">thegerer.company@gmail.com</a>.
              </p>
            </>
          ) : (
            <>
              <p>
                Gérer Build Studio is in active beta. Requesting a demo or joining the waitlist does
                not create a paid obligation or guarantee immediate access.
              </p>
              <p>
                Live desktop app integrations (Brilliant, Affinity) are available on macOS. For
                questions, contact{" "}
                <a href="mailto:thegerer.company@gmail.com">thegerer.company@gmail.com</a>.
              </p>
            </>
          )}
          <div className="legal-subview__actions">
            <button type="button" className="btn btn--primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
