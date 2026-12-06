import { useCallback, useEffect, useRef, useState } from "react";
import { BuddyAvatar, MAUS_COLORS } from "./components/BuddyAvatar";
import { HeroWorkspace } from "./components/HeroWorkspace";
import { TeamStrip } from "./components/TeamStrip";
import { WorkflowShowcases } from "./components/WorkflowShowcases";
import { PermissionShowcase } from "./components/PermissionShowcase";
import {
  FormModal,
  type LegalKind,
  type ModalKind,
  type SharedFormValues,
} from "./components/FormModal";
import { LegalModal } from "./components/LegalModal";
import { useMotionControl } from "./lib/motion";

const INITIAL_VALUES: SharedFormValues = {
  name: "",
  email: "",
  phone: "",
  location: "",
  fieldOfWork: "",
  demoPurpose: "",
  waitlistPurpose: "",
  fieldOfInterest: [],
  demoNotes: "",
  waitlistNotes: "",
};

const NAV_LINKS = [
  { label: "How it works", href: "#how-it-works" },
  { label: "Buddies", href: "#buddies" },
  { label: "Tools", href: "#tools" },
  { label: "Control", href: "#control" },
];

const ARC_BUDDIES = [
  { name: "Yv", color: MAUS_COLORS.purple, mood: "proud" as const },
  { name: "SoSo", color: MAUS_COLORS.blue, mood: "working" as const },
  { name: "Z", color: MAUS_COLORS.orange, mood: "happy" as const },
  { name: "Marty", color: MAUS_COLORS.pink, mood: "excited" as const },
  { name: "Dell", color: MAUS_COLORS.teal, mood: "success" as const },
];

export function App() {
  const { isPlaying, toggleMotion } = useMotionControl();

  const [activeModal, setActiveModal] = useState<ModalKind | null>(null);
  const [activeLegal, setActiveLegal] = useState<LegalKind | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [formValues, setFormValues] = useState<SharedFormValues>(INITIAL_VALUES);

  const pageShellRef = useRef<HTMLDivElement>(null);
  const mainFooterRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const pendingFocusRestoreRef = useRef(false);

  const anyDialogOpen = activeModal !== null || activeLegal !== null;

  // Apply inert to background when modal or drawer is open, and restore focus after inert is cleared
  useEffect(() => {
    const shell = pageShellRef.current;
    if (shell) {
      if (anyDialogOpen) {
        shell.setAttribute("inert", "");
      } else {
        shell.removeAttribute("inert");
        if (pendingFocusRestoreRef.current) {
          pendingFocusRestoreRef.current = false;
          const target = lastTriggerRef.current;
          if (target && target.isConnected) {
            target.focus();
          } else {
            menuBtnRef.current?.focus();
          }
        }
      }
    }
  }, [anyDialogOpen]);

  useEffect(() => {
    const mainFooter = mainFooterRef.current;
    if (mainFooter) {
      if (drawerOpen) {
        mainFooter.setAttribute("inert", "");
      } else {
        mainFooter.removeAttribute("inert");
      }
    }
  }, [drawerOpen]);

  useEffect(() => {
    if (anyDialogOpen || drawerOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
    return undefined;
  }, [anyDialogOpen, drawerOpen]);

  // Mobile drawer keyboard focus trap + Escape
  useEffect(() => {
    if (!drawerOpen) return;

    const drawerEl = drawerRef.current;
    const focusables = drawerEl
      ? Array.from(
          drawerEl.querySelectorAll<HTMLElement>(
            "a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])",
          ),
        )
      : [];
    focusables[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawerOpen(false);
        menuBtnRef.current?.focus();
        return;
      }

      if (event.key === "Tab" && drawerRef.current) {
        const items = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            "a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])",
          ),
        );
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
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
  }, [drawerOpen]);

  const resolveReturnFocusTarget = useCallback((triggerEl?: HTMLElement | null) => {
    const candidate = triggerEl ?? (document.activeElement as HTMLElement | null);
    if (candidate && drawerRef.current?.contains(candidate)) {
      return menuBtnRef.current;
    }
    return candidate;
  }, []);

  const openModal = useCallback(
    (kind: ModalKind, triggerEl?: HTMLElement | null) => {
      lastTriggerRef.current = resolveReturnFocusTarget(triggerEl);
      pendingFocusRestoreRef.current = false;
      setDrawerOpen(false);
      setActiveLegal(null);
      setActiveModal(kind);
    },
    [resolveReturnFocusTarget],
  );

  const openLegal = useCallback(
    (kind: LegalKind, triggerEl?: HTMLElement | null) => {
      lastTriggerRef.current = resolveReturnFocusTarget(triggerEl);
      pendingFocusRestoreRef.current = false;
      setDrawerOpen(false);
      setActiveModal(null);
      setActiveLegal(kind);
    },
    [resolveReturnFocusTarget],
  );

  const closeAllModals = useCallback(() => {
    pendingFocusRestoreRef.current = true;
    setActiveModal(null);
    setActiveLegal(null);
  }, []);

  return (
    <>
      <div ref={pageShellRef} className="page-shell">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>

        <header className="site-header">
          <div className="container nav-inner">
            <a href="#top" className="brand-link">
              <img src="/assets/app-icon.svg" alt="" width={28} height={28} className="brand-icon" />
              <span className="brand-name">Gérer Build Studio</span>
            </a>

            <nav className="desktop-nav" aria-label="Primary">
              {NAV_LINKS.map((link) => (
                <a key={link.href} href={link.href} className="nav-link">
                  {link.label}
                </a>
              ))}
              <button
                type="button"
                className="btn btn--primary nav-cta"
                onClick={(e) => openModal("demo", e.currentTarget)}
              >
                Book a demo
              </button>
            </nav>

            <div className="mobile-nav-actions">
              <button
                type="button"
                className="btn btn--primary mobile-nav-cta"
                onClick={(e) => openModal("demo", e.currentTarget)}
              >
                Book a demo
              </button>
              <button
                ref={menuBtnRef}
                type="button"
                className="menu-toggle-btn"
                aria-expanded={drawerOpen}
                aria-controls="mobile-nav-drawer"
                aria-label={drawerOpen ? "Close menu" : "Open menu"}
                onClick={() => setDrawerOpen((prev) => !prev)}
              >
                <span className="menu-icon" aria-hidden="true">
                  <span />
                  <span />
                </span>
              </button>
            </div>
          </div>

          {drawerOpen && (
            <div
              className="drawer-backdrop"
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                  setDrawerOpen(false);
                  menuBtnRef.current?.focus();
                }
              }}
            >
              <div
                ref={drawerRef}
                id="mobile-nav-drawer"
                className="mobile-drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Mobile navigation"
              >
                <div className="mobile-drawer__head">
                  <span className="brand-name">Gérer Build Studio</span>
                  <button
                    type="button"
                    className="modal-close-btn"
                    aria-label="Close menu"
                    onClick={() => {
                      setDrawerOpen(false);
                      menuBtnRef.current?.focus();
                    }}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </div>
                <nav className="mobile-drawer__links" aria-label="Mobile">
                  {NAV_LINKS.map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      className="mobile-drawer__link"
                      onClick={() => setDrawerOpen(false)}
                    >
                      {link.label}
                    </a>
                  ))}
                </nav>
                <div className="mobile-drawer__ctas">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => openModal("demo", menuBtnRef.current)}
                  >
                    Book a demo
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => openModal("waitlist", menuBtnRef.current)}
                  >
                    Join the waitlist
                  </button>
                </div>
              </div>
            </div>
          )}
        </header>

        <div ref={mainFooterRef}>
          <main id="main-content">
            {/* Section 1: Hero */}
            <section id="top" className="hero-section">
              <div className="container">
                <div className="hero-copy">
                  <p className="hero-eyebrow">GÉRER BUILD STUDIO</p>
                  <h1 className="hero-headline">
                    Build with a team that never leaves the studio.
                  </h1>
                  <p className="hero-sub">
                    A desktop studio where AI Buddies design, code, and review your web projects
                    inside your own tools.
                  </p>
                  <div className="hero-ctas">
                    <button
                      type="button"
                      className="btn btn--primary btn--lg"
                      onClick={(e) => openModal("demo", e.currentTarget)}
                    >
                      Book a demo
                    </button>
                    <a href="#how-it-works" className="btn btn--ghost-link btn--lg">
                      See how it works →
                    </a>
                  </div>
                </div>

                <HeroWorkspace isPlaying={isPlaying} onToggleMotion={toggleMotion} />
              </div>
            </section>

            {/* Section 2: Meet the Team Strip */}
            <TeamStrip />

            {/* Section 3: Watch a Project Happen */}
            <WorkflowShowcases />

            {/* Section 4: Inside Your Tools */}
            <section id="tools" className="section section--hairline">
              <div className="container">
                <div className="section-head">
                  <h2 className="section-title">They work where you work.</h2>
                  <p className="section-sub">
                    No chat-only advice. Buddies edit real files inside your apps.
                  </p>
                </div>

                <ul className="tools-list">
                  <li className="tool-row">
                    <div className="tool-row__main">
                      <img
                        src="/assets/app-icon.svg"
                        alt=""
                        width={40}
                        height={40}
                        className="tool-icon"
                      />
                      <div>
                        <div className="tool-name">Studio Preview</div>
                        <p className="tool-desc">
                          Live web pages, source code, and pinned comments.
                        </p>
                      </div>
                    </div>
                    <span className="tool-status">
                      <span className="tool-status__dot" aria-hidden="true" />
                      Ready
                    </span>
                  </li>

                  <li className="tool-row">
                    <div className="tool-row__main">
                      <img
                        src="/assets/brilliant.png"
                        alt=""
                        width={40}
                        height={40}
                        className="tool-icon"
                      />
                      <div>
                        <div className="tool-name">
                          Brilliant <span className="tool-platform">(macOS)</span>
                        </div>
                        <p className="tool-desc">
                          UI design, wireframes, and design systems.
                        </p>
                      </div>
                    </div>
                    <span className="tool-status">
                      <span className="tool-status__dot" aria-hidden="true" />
                      Ready
                    </span>
                  </li>

                  <li className="tool-row">
                    <div className="tool-row__main">
                      <img
                        src="/assets/affinity.png"
                        alt=""
                        width={40}
                        height={40}
                        className="tool-icon"
                      />
                      <div>
                        <div className="tool-name">
                          Affinity <span className="tool-platform">(macOS)</span>
                        </div>
                        <p className="tool-desc">
                          Layouts, vectors, and web graphics.
                        </p>
                      </div>
                    </div>
                    <span className="tool-status">
                      <span className="tool-status__dot" aria-hidden="true" />
                      Ready
                    </span>
                  </li>
                </ul>

                <p className="tools-footnote">
                  Live desktop app integrations (Brilliant, Affinity) are available on macOS.
                </p>
              </div>
            </section>

            {/* Section 5: You Stay in Charge */}
            <section id="control" className="section section--hairline">
              <div className="container">
                <div className="control-grid">
                  <div className="control-copy">
                    <h2 className="section-title">
                      You approve the plan.
                      <br />
                      You get the final say.
                    </h2>
                    <p className="section-sub">
                      Visible goals, assigned reviewers, and permission modes you control.
                    </p>

                    <ul className="control-points">
                      <li>
                        <strong>Approve before work starts</strong> — Big plans wait for your OK.
                      </li>
                      <li>
                        <strong>Review every handoff</strong> — Comment in Preview, approve, or send
                        back.
                      </li>
                      <li>
                        <strong>Set your pace</strong> — Switch between <strong>Ask me</strong>,{" "}
                        <strong>Trusted</strong>, and <strong>Away</strong> anytime.
                      </li>
                    </ul>
                  </div>

                  <PermissionShowcase />
                </div>
              </div>
            </section>

            {/* Section 6: Built for Your Projects, on Your Machine */}
            <section id="local" className="section section--hairline">
              <div className="container local-band">
                <span className="local-path-pill">~/Projects/northstar-web</span>
                <h2 className="section-title">Made for real projects. Runs on your computer.</h2>
                <p className="section-sub local-band__body">
                  Your projects stay in your local folders. Buddies think through the AI engine you
                  connect, under your own account.
                </p>
              </div>
            </section>

            {/* Section 7: Get Started — Clean CTA Band (no inline forms) */}
            <section id="get" className="section section--hairline get-section">
              <div className="container get-band">
                <div className="buddy-arc" aria-hidden="true">
                  {ARC_BUDDIES.map((buddy, index) => (
                    <div key={buddy.name} className={`buddy-arc__item buddy-arc__item--${index}`}>
                      <BuddyAvatar color={buddy.color} mood={buddy.mood} size={56} />
                    </div>
                  ))}
                </div>

                <h2 className="section-title get-band__title">Your team is ready.</h2>
                <p className="section-sub">
                  Book a live walkthrough or join the beta waitlist.
                </p>

                <div className="get-band__ctas">
                  <button
                    type="button"
                    className="btn btn--primary btn--lg"
                    onClick={(e) => openModal("demo", e.currentTarget)}
                  >
                    Book a demo
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--lg"
                    onClick={(e) => openModal("waitlist", e.currentTarget)}
                  >
                    Join the waitlist
                  </button>
                </div>

                <div className="get-band__legal">
                  <button
                    type="button"
                    className="legal-link-btn"
                    onClick={(e) => openLegal("privacy", e.currentTarget)}
                  >
                    Privacy
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    className="legal-link-btn"
                    onClick={(e) => openLegal("terms", e.currentTarget)}
                  >
                    Terms
                  </button>
                </div>
              </div>
            </section>
          </main>

          {/* Footer */}
          <footer className="site-footer">
            <div className="container footer-inner">
              <div className="footer-top">
                <div className="footer-brand">
                  <img src="/assets/app-icon.svg" alt="" width={24} height={24} />
                  <span>Gérer Build Studio</span>
                </div>

                <div className="footer-links">
                  <a
                    href="https://instagram.com/gererbuild.studio"
                    target="_blank"
                    rel="noreferrer"
                    className="footer-link"
                  >
                    @gererbuild.studio
                  </a>
                  <a href="mailto:thegerer.company@gmail.com" className="footer-link">
                    thegerer.company@gmail.com
                  </a>
                  <button
                    type="button"
                    className="footer-link footer-link--btn"
                    onClick={(e) => openLegal("privacy", e.currentTarget)}
                  >
                    Privacy
                  </button>
                  <button
                    type="button"
                    className="footer-link footer-link--btn"
                    onClick={(e) => openLegal("terms", e.currentTarget)}
                  >
                    Terms
                  </button>
                </div>
              </div>

              <p className="footer-tagline">
                Gérer Build Studio is where makers and AI Buddies build together.
              </p>
            </div>
          </footer>
        </div>
      </div>

      {activeModal && (
        <FormModal
          kind={activeModal}
          values={formValues}
          onChangeValues={setFormValues}
          onResetValues={() => setFormValues(INITIAL_VALUES)}
          onSwitchKind={(next) => setActiveModal(next)}
          onClose={closeAllModals}
        />
      )}

      {activeLegal && <LegalModal kind={activeLegal} onClose={closeAllModals} />}
    </>
  );
}
