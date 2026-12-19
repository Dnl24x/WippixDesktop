/* Wippix Glass System - specular tracking
 * Moves the highlight toward the pointer over glass surfaces. Cheap: one
 * CSS custom property pair per hovered element, rAF-throttled, no timers.
 */
(() => {
  const SELECTOR = [
    ".topbar",
    "nav.dock",
    ".tahoe-widget",
    ".desktop-widget",
    "#controlCentre .control-tile",
    "#cometSystemMenu",
    ".spotlight-modal",
    ".notification-center",
    ".start-menu",
    ".icon-context-menu",
    ".app-window",
    ".settings-modal",
    ".lock-status-toggle",
    "#lockPowerButton",
    "#lockAccountButton"
  ].join(", ");

  let frame = 0;
  let target = null;
  let px = 0;
  let py = 0;

  const apply = () => {
    frame = 0;
    if (!target || !target.isConnected) return;
    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    target.style.setProperty("--gs-mx", (((px - rect.left) / rect.width) * 100).toFixed(1) + "%");
    target.style.setProperty("--gs-my", (((py - rect.top) / rect.height) * 100).toFixed(1) + "%");
  };

  addEventListener("pointermove", event => {
    const el = event.target && event.target.closest ? event.target.closest(SELECTOR) : null;
    if (el !== target) {
      if (target) {
        target.style.removeProperty("--gs-mx");
        target.style.removeProperty("--gs-my");
      }
      target = el;
    }
    px = event.clientX;
    py = event.clientY;
    if (target && !frame) frame = requestAnimationFrame(apply);
  }, { passive: true });
})();
