import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { BTN } from '../../components/ui/buttons';
import { isMobileApp } from '../../utils/nativeRuntime';
import StemHome from '../components/StemHome';

export default function StemHomeScreen() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={isMobileApp() ? 'sr-only' : 'text-3xl font-bold'}>STEM</h1>
        <Link to="/stem/log" className={isMobileApp() ? BTN.primaryBlock : BTN.primary}>
          <Plus className="h-5 w-5" />
          New log
        </Link>
      </div>
      <StemHome />
    </div>
  );
}
