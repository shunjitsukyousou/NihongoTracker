import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { BTN } from '../../components/ui/buttons';
import StartTimerButton from '../components/StartTimerButton';
import StemHome from '../components/StemHome';

export default function StemHomeScreen() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">STEM</h1>
        <div className="flex gap-2">
          <Link to="/stem/log" className={BTN.primary}>
            <Plus className="h-5 w-5" />
            New log
          </Link>
          <StartTimerButton className="btn" />
        </div>
      </div>
      <StemHome />
    </div>
  );
}
