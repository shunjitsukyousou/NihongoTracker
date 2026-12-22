import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { BTN } from '../../components/ui/buttons';
import { isMobileApp } from '../../utils/nativeRuntime';
import StartTimerButton from '../components/StartTimerButton';
import StemHome from '../components/StemHome';

export default function StemHomeScreen() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={isMobileApp() ? 'sr-only' : 'text-3xl font-bold'}>STEM</h1>
        <div className={isMobileApp() ? 'grid w-full gap-2' : 'flex gap-2'}>
          <Link to="/stem/log" className={isMobileApp() ? BTN.primaryBlock : BTN.primary}>
            <Plus className="h-5 w-5" />
            New log
          </Link>
          <StartTimerButton className={isMobileApp() ? 'btn btn-outline w-full' : 'btn'} />
        </div>
      </div>
      <StemHome />
    </div>
  );
}
