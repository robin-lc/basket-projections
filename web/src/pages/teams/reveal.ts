/** On a phone the team sheet is far below the standings: bring it into view once a team is picked. */
export function revealOnPhone(id: string) {
  if (!window.matchMedia("(max-width: 600px)").matches) return;
  requestAnimationFrame(() => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}
