/**
 * One placeholder body for the shell's route scaffolding: the page title in
 * the display face and one line saying the package that fills it. Feature
 * PRs replace this component's usage, not the shell.
 */
export function PlaceholderPage({ title }: { title: string }) {
  return (
    <section className="placeholder">
      <h1 className="placeholder-title">{title}</h1>
      <p className="placeholder-note">This page arrives with its package.</p>
    </section>
  );
}
