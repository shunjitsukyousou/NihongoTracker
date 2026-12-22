import { isMobileApp } from '../../utils/nativeRuntime';
import StemStats from '../components/StemStats';

export default function StemStatsScreen() {
  return (
    <div className="space-y-6">
      <h1 className={isMobileApp() ? 'sr-only' : 'text-3xl font-bold'}>Statistics</h1>
      <StemStats />
    </div>
  );
}
