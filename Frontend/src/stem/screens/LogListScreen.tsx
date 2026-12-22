import { Link } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { BTN } from '../../components/ui/buttons';
import { isMobileApp } from '../../utils/nativeRuntime';
import StemLogBrowser from '../components/StemLogBrowser';

export default function LogListScreen() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={isMobileApp() ? 'sr-only' : 'text-3xl font-bold'}>Logs</h1>
        <Link to="/stem/log" className={BTN.primary}>
          <Pencil className="h-4 w-4" />
          New log
        </Link>
      </div>
      <StemLogBrowser />
    </div>
  );
}
