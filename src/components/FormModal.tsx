import { useEffect, useRef, useState, type FormEvent } from "react";
import { BuddyAvatar, MAUS_COLORS, type BuddyMood } from "./BuddyAvatar";
import { submitDemoRequest, submitWaitlistSignup } from "../lib/supabase";

export type ModalKind = "demo" | "waitlist";
export type LegalKind = "privacy" | "terms";

export interface SharedFormValues {
  name: string;
  email: string;
  phone: string;
  location: string;
  fieldOfWork: string;
  demoPurpose: string;
  waitlistPurpose: string;
  fieldOfInterest: string[];
  demoNotes: string;
  waitlistNotes: string;
}

const FIELD_OF_WORK_OPTIONS = [
  "Web design & development",
  "Software engineering",
  "Product & UX design",
  "Creative & media",
  "Marketing & content",
  "Research & analysis",
  "Founder / Operations",
  "Student / Educator",
  "Other",
];

const DEMO_PURPOSE_OPTIONS = [
  "Client or agency web projects",
  "Personal or startup product",
  "Team workflow & multi-agent setup",
  "Evaluating for my company",
  "Just exploring",
];

const WAITLIST_PURPOSE_OPTIONS = [
  "Solo projects",
  "Team or studio workflow",
  "Client & agency work",
  "Research or learning",
  "Just exploring",
];

const INTEREST_OPTIONS = [
  "Web design & coding",
  "UI/UX & Brilliant",
  "Graphics & Affinity",
  "3D & Godot / Blender",
  "Video & audio",
  "Research & writing",
  "Custom AI Buddy teams",
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FormModalProps {
  kind: ModalKind;
  values: SharedFormValues;
  onChangeValues: (updater: (prev: SharedFormValues) => SharedFormValues) => void;
  onResetValues: () => void;
  onSwitchKind: (next: ModalKind) => void;
  onClose: () => void;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
  ].join(",");
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => !el.hasAttribute("disabled") && el.offsetParent !== null,
  );
}

export function FormModal({
  kind,
  values,
  onChangeValues,
  onResetValues,
  onSwitchKind,
  onClose,
}: FormModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const purposeRef = useRef<HTMLSelectElement>(null);
  const doneBtnRef = useRef<HTMLButtonElement>(null);

  const [errors, setErrors] = useState<{ name?: string; email?: string; purpose?: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusKind, setStatusKind] = useState<"idle" | "success" | "error">("idle");
  const [submittedInfo, setSubmittedInfo] = useState<{ name: string; email: string } | null>(null);
  const [legalSubView, setLegalSubView] = useState<LegalKind | null>(null);

  // Reset validation/status when switching between Demo and Waitlist, preserving shared values
  useEffect(() => {
    setErrors({});
    setStatusKind("idle");
    setSubmittedInfo(null);
    setLegalSubView(null);
    headingRef.current?.focus();
  }, [kind]);

  // Focus Done button when confirmation renders
  useEffect(() => {
    if (statusKind === "success") {
      doneBtnRef.current?.focus();
    }
  }, [statusKind]);

  // Focus trap + Escape key handling
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (legalSubView) {
          event.preventDefault();
          setLegalSubView(null);
          return;
        }
        if (!isSubmitting) {
          event.preventDefault();
          onClose();
        }
        return;
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusables = getFocusableElements(dialogRef.current);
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

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, legalSubView, onClose]);

  const isDemo = kind === "demo";
  const purposeValue = isDemo ? values.demoPurpose : values.waitlistPurpose;
  const notesValue = isDemo ? values.demoNotes : values.waitlistNotes;

  const hasValidationError = Boolean(errors.name || errors.email || errors.purpose);
  const buddyMood: BuddyMood = isSubmitting
    ? "working"
    : statusKind === "success"
      ? "celebrate"
      : statusKind === "error" || hasValidationError
        ? "attention"
        : "curious";

  const toggleInterest = (option: string) => {
    onChangeValues((prev) => {
      const exists = prev.fieldOfInterest.includes(option);
      return {
        ...prev,
        fieldOfInterest: exists
          ? prev.fieldOfInterest.filter((item) => item !== option)
          : [...prev.fieldOfInterest, option],
      };
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    const nextErrors: { name?: string; email?: string; purpose?: string } = {};
    if (!values.name.trim()) {
      nextErrors.name = "Please enter your name.";
    }
    if (!values.email.trim() || !EMAIL_RE.test(values.email.trim())) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (isDemo && !purposeValue.trim()) {
      nextErrors.purpose = "Please choose what brings you here.";
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setStatusKind("idle");
      if (nextErrors.name) nameRef.current?.focus();
      else if (nextErrors.email) emailRef.current?.focus();
      else if (nextErrors.purpose) purposeRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    setStatusKind("idle");

    try {
      const payload = {
        name: values.name.trim(),
        email: values.email.trim(),
        phone: values.phone,
        location: values.location,
        field_of_work: values.fieldOfWork,
        purpose: purposeValue,
        field_of_interest: values.fieldOfInterest,
        notes: notesValue,
      };

      if (isDemo) {
        await submitDemoRequest(payload);
      } else {
        await submitWaitlistSignup(payload);
      }

      setSubmittedInfo({ name: payload.name, email: payload.email });
      setStatusKind("success");
    } catch {
      setStatusKind("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDone = () => {
    onResetValues();
    onClose();
  };

  const handleRetryFocus = () => {
    emailRef.current?.focus();
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="modal-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-heading"
        aria-describedby="modal-subtitle"
      >
        <div className="modal-header">
          <div className="modal-header__left">
            <BuddyAvatar
              color={isDemo ? MAUS_COLORS.blue : MAUS_COLORS.purple}
              mood={buddyMood}
              size={38}
            />
            <div>
              <h2 id="modal-heading" ref={headingRef} tabIndex={-1} className="modal-title">
                {legalSubView === "privacy"
                  ? "Privacy"
                  : legalSubView === "terms"
                    ? "Terms"
                    : isDemo
                      ? "Book a demo"
                      : "Join the waitlist"}
              </h2>
              <p id="modal-subtitle" className="modal-subtitle">
                {legalSubView
                  ? "Your form details are preserved when you go back."
                  : isDemo
                    ? "Tell us about you and what you're building. We'll follow up to schedule a live walkthrough."
                    : "Share a few details so we can invite you as beta spots open."}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Close dialog"
            disabled={isSubmitting}
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div className="modal-body">
          {legalSubView ? (
            <div className="legal-subview">
              {legalSubView === "privacy" ? (
                <>
                  <p>
                    Gérer Build Studio collects only the details you submit in the Book a demo or Join
                    the waitlist forms (such as your name, email, optional phone, location, work focus,
                    and notes) to schedule walkthroughs and send beta invites.
                  </p>
                  <p>
                    We do not sell your information or share it with third-party data brokers. To
                    update or delete your submission at any time, email{" "}
                    <a href="mailto:thegerer.company@gmail.com">thegerer.company@gmail.com</a>.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Gérer Build Studio is currently in beta. Submitting a demo request or joining the
                    waitlist does not create a paid obligation or guarantee immediate beta access.
                  </p>
                  <p>
                    Live desktop app integrations (Brilliant, Affinity) are available on macOS.
                    Questions about terms can be sent to{" "}
                    <a href="mailto:thegerer.company@gmail.com">thegerer.company@gmail.com</a>.
                  </p>
                </>
              )}
              <div className="legal-subview__actions">
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setLegalSubView(null)}
                >
                  Back to form
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Always-mounted live status region for assistive technology */}
              <div
                className={`modal-status ${statusKind !== "idle" ? `is-${statusKind}` : ""}`}
                role="status"
                aria-live="polite"
                aria-atomic="true"
              >
                {statusKind === "success" && submittedInfo && (
                  <div className="status-card status-card--success">
                    <p className="status-card__title">
                      {isDemo ? "Request received." : "You're on the list."}
                    </p>
                    <p className="status-card__body">
                      {isDemo
                        ? `Thanks, ${submittedInfo.name} — we've saved your demo request and will email ${submittedInfo.email} to schedule your walkthrough.`
                        : `Thanks, ${submittedInfo.name} — we've added ${submittedInfo.email} to the beta waitlist and will write when spots open.`}
                    </p>
                    <button
                      ref={doneBtnRef}
                      type="button"
                      className="btn btn--primary modal-done-btn"
                      onClick={handleDone}
                    >
                      Done
                    </button>
                  </div>
                )}

                {statusKind === "error" && (
                  <div className="status-card status-card--error">
                    <p className="status-card__title">That didn&apos;t go through.</p>
                    <p className="status-card__body">
                      {isDemo
                        ? "Your details are still here. Please try again, or email "
                        : "Your details are still here. Please check your connection and try again, or email "}
                      <a href="mailto:thegerer.company@gmail.com">thegerer.company@gmail.com</a>.
                    </p>
                    <button
                      type="button"
                      className="btn btn--secondary btn--retry"
                      onClick={handleRetryFocus}
                    >
                      Try again
                    </button>
                  </div>
                )}
              </div>

              {statusKind !== "success" && (
                <form className="modal-form" noValidate onSubmit={handleSubmit}>
                  <div className="form-grid">
                    {/* Row 1: Name & Email */}
                    <div className="form-field">
                      <label htmlFor="modal-name" className="field-label">
                        Name <span className="req-mark" aria-hidden="true">*</span>
                      </label>
                      <input
                        ref={nameRef}
                        id="modal-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        required
                        aria-required="true"
                        aria-invalid={Boolean(errors.name)}
                        aria-describedby="modal-name-error"
                        className={`field-input ${errors.name ? "is-invalid" : ""}`}
                        placeholder="Your full name"
                        value={values.name}
                        onChange={(e) => {
                          const v = e.target.value;
                          onChangeValues((prev) => ({ ...prev, name: v }));
                          if (errors.name && v.trim()) {
                            setErrors((prev) => ({ ...prev, name: undefined }));
                          }
                        }}
                      />
                      <p
                        id="modal-name-error"
                        className={`field-error ${errors.name ? "is-visible" : ""}`}
                        role="alert"
                      >
                        {errors.name ?? ""}
                      </p>
                    </div>

                    <div className="form-field">
                      <label htmlFor="modal-email" className="field-label">
                        Email <span className="req-mark" aria-hidden="true">*</span>
                      </label>
                      <input
                        ref={emailRef}
                        id="modal-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        aria-required="true"
                        aria-invalid={Boolean(errors.email)}
                        aria-describedby="modal-email-error"
                        className={`field-input ${errors.email ? "is-invalid" : ""}`}
                        placeholder="you@example.com"
                        value={values.email}
                        onChange={(e) => {
                          const v = e.target.value;
                          onChangeValues((prev) => ({ ...prev, email: v }));
                          if (errors.email && EMAIL_RE.test(v.trim())) {
                            setErrors((prev) => ({ ...prev, email: undefined }));
                          }
                        }}
                      />
                      <p
                        id="modal-email-error"
                        className={`field-error ${errors.email ? "is-visible" : ""}`}
                        role="alert"
                      >
                        {errors.email ?? ""}
                      </p>
                    </div>

                    {/* Row 2: Phone / Tel & Location */}
                    <div className="form-field">
                      <label htmlFor="modal-phone" className="field-label">
                        Phone / Tel
                      </label>
                      <input
                        id="modal-phone"
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        className="field-input"
                        placeholder="+1 555 000 0000"
                        value={values.phone}
                        onChange={(e) =>
                          onChangeValues((prev) => ({ ...prev, phone: e.target.value }))
                        }
                      />
                      {isDemo && (
                        <p className="field-helper">
                          Optional — if you prefer a call or WhatsApp follow-up.
                        </p>
                      )}
                    </div>

                    <div className="form-field">
                      <label htmlFor="modal-location" className="field-label">
                        Location
                      </label>
                      <input
                        id="modal-location"
                        name="location"
                        type="text"
                        autoComplete="address-level2"
                        className="field-input"
                        placeholder="City, Country"
                        value={values.location}
                        onChange={(e) =>
                          onChangeValues((prev) => ({ ...prev, location: e.target.value }))
                        }
                      />
                    </div>

                    {/* Row 3: Field of work & Purpose */}
                    <div className="form-field">
                      <label htmlFor="modal-work" className="field-label">
                        Field of work
                      </label>
                      <div className="select-wrap">
                        <select
                          id="modal-work"
                          name="field_of_work"
                          className="field-select"
                          value={values.fieldOfWork}
                          onChange={(e) =>
                            onChangeValues((prev) => ({ ...prev, fieldOfWork: e.target.value }))
                          }
                        >
                          <option value="">Select your field of work</option>
                          {FIELD_OF_WORK_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="form-field">
                      <label htmlFor="modal-purpose" className="field-label">
                        Purpose {isDemo && <span className="req-mark" aria-hidden="true">*</span>}
                      </label>
                      <div className="select-wrap">
                        <select
                          ref={purposeRef}
                          id="modal-purpose"
                          name="purpose"
                          required={isDemo}
                          aria-required={isDemo ? "true" : undefined}
                          aria-invalid={Boolean(errors.purpose)}
                          aria-describedby="modal-purpose-error"
                          className={`field-select ${errors.purpose ? "is-invalid" : ""}`}
                          value={purposeValue}
                          onChange={(e) => {
                            const v = e.target.value;
                            onChangeValues((prev) =>
                              isDemo ? { ...prev, demoPurpose: v } : { ...prev, waitlistPurpose: v },
                            );
                            if (errors.purpose && v.trim()) {
                              setErrors((prev) => ({ ...prev, purpose: undefined }));
                            }
                          }}
                        >
                          <option value="">
                            {isDemo
                              ? "What brings you to Gérer Build Studio?"
                              : "How do you plan to use it?"}
                          </option>
                          {(isDemo ? DEMO_PURPOSE_OPTIONS : WAITLIST_PURPOSE_OPTIONS).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                      <p
                        id="modal-purpose-error"
                        className={`field-error ${errors.purpose ? "is-visible" : ""}`}
                        role="alert"
                      >
                        {errors.purpose ?? ""}
                      </p>
                    </div>
                  </div>

                  {/* Row 4: Field of interest chips */}
                  <fieldset className="chip-fieldset">
                    <legend className="field-label">Field of interest</legend>
                    <p className="field-helper">
                      {isDemo ? "Pick what you'd like to explore" : "Pick what you'd like to build"}
                    </p>
                    <div className="chip-group">
                      {INTEREST_OPTIONS.map((option) => {
                        const selected = values.fieldOfInterest.includes(option);
                        return (
                          <button
                            key={option}
                            type="button"
                            className={`interest-chip ${selected ? "is-selected" : ""}`}
                            aria-pressed={selected}
                            onClick={() => toggleInterest(option)}
                          >
                            {selected && (
                              <span className="interest-chip__check" aria-hidden="true">
                                ✓
                              </span>
                            )}
                            <span>{option}</span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  {/* Row 5: Notes */}
                  <div className="form-field">
                    <label htmlFor="modal-notes" className="field-label">
                      {isDemo ? "What would you like to see?" : "What are you building?"}
                    </label>
                    <textarea
                      id="modal-notes"
                      name="notes"
                      rows={3}
                      className="field-textarea"
                      placeholder={
                        isDemo
                          ? "Live demo of Studio Preview, Buddy handoffs, custom teams…"
                          : "Websites, apps, design systems…"
                      }
                      value={notesValue}
                      onChange={(e) => {
                        const v = e.target.value;
                        onChangeValues((prev) =>
                          isDemo ? { ...prev, demoNotes: v } : { ...prev, waitlistNotes: v },
                        );
                      }}
                    />
                  </div>

                  {/* Footer actions */}
                  <div className="modal-footer">
                    <button
                      type="submit"
                      className="btn btn--primary modal-submit-btn"
                      disabled={isSubmitting}
                      aria-busy={isSubmitting}
                    >
                      {isSubmitting
                        ? isDemo
                          ? "Sending request…"
                          : "Joining waitlist…"
                        : isDemo
                          ? "Book a demo"
                          : "Join the waitlist"}
                    </button>

                    <div className="modal-switch-row">
                      <span>
                        {isDemo ? "Just want beta access updates?" : "Want a live walkthrough first?"}
                      </span>
                      <button
                        type="button"
                        className="text-link-btn"
                        disabled={isSubmitting}
                        onClick={() => onSwitchKind(isDemo ? "waitlist" : "demo")}
                      >
                        {isDemo ? "Join the waitlist →" : "Book a demo →"}
                      </button>
                    </div>

                    <div className="modal-privacy-row">
                      <span>
                        {isDemo
                          ? "We only use these details to coordinate your walkthrough."
                          : "We only use these details for beta invites and product updates."}
                      </span>
                      <span className="modal-legal-links">
                        <button
                          type="button"
                          className="legal-link-btn"
                          onClick={() => setLegalSubView("privacy")}
                        >
                          Privacy
                        </button>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          className="legal-link-btn"
                          onClick={() => setLegalSubView("terms")}
                        >
                          Terms
                        </button>
                      </span>
                    </div>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
