import Dashboard from '../components/Dashboard';
import { useUserDataStore } from '../store/userData';
import LocalOwnerGate from '../contexts/LocalOwnerGate';

function HomeScreen() {
  const { user } = useUserDataStore();
  return user ? <Dashboard /> : <LocalOwnerGate />;
}

export default HomeScreen;
