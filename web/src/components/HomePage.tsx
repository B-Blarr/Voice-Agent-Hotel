import { Link } from 'react-router';

/** Placeholder for the public hotel website, which will live at the root address. */
export function HomePage() {
  return (
    <>
      <p>Die Website des Hotels entsteht gerade.</p>
      <Link to="/team">Zum Teambereich</Link>
    </>
  );
}
