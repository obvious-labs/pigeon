import './skip-link.css';

/** "Skip to content": off-screen until keyboard focus reaches it. */
export function SkipLink() {
  return (
    <a className="pg-skip" href="#main">
      Skip to content
    </a>
  );
}
