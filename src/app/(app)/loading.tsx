/**
 * The app route group's loading boundary: every navigation inside the
 * signed-in shell shows the shell with this quiet state instead of a
 * frozen frame while the segment's server work runs.
 */
export default function AppLoading() {
  return (
    <div className="pg-loading" role="status" aria-live="polite">
      <p className="pg-t-eyebrow ob-loading-note">Loading</p>
    </div>
  );
}
