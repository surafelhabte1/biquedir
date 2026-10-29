// A restored document must request current server authorization, not reuse its
// saved HTML. Hiding before the BF-cache snapshot prevents stale context display.
export function installHistoryRefresh(target: Window, root: HTMLElement) {
  const hide = () => { root.style.visibility = "hidden"; };
  const restore = (event: PageTransitionEvent) => {
    if (event.persisted) target.location.reload();
    else root.style.visibility = "";
  };
  target.addEventListener("pagehide", hide);
  target.addEventListener("pageshow", restore);
  return () => {
    target.removeEventListener("pagehide", hide);
    target.removeEventListener("pageshow", restore);
    root.style.visibility = "";
  };
}
