import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const LOOK = 'inline-flex cursor-pointer items-center gap-1.5 text-sm text-base-content/70 hover:text-base-content';

/** Goes back to the page before this one. A page that opened first has none, so it gets a link to `to`. */
export default function BackLink({ to, label }: { to: string; label: string }) {
  const navigate = useNavigate();
  if (window.history.state?.idx > 0) {
    return (
      <button type="button" className={LOOK} onClick={() => navigate(-1)}>
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>
    );
  }
  return (
    <Link to={to} className={LOOK}>
      <ArrowLeft className="h-4 w-4" />
      {label}
    </Link>
  );
}
