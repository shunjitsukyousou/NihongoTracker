import { Outlet } from 'react-router-dom';
import { useUserDataStore } from '../store/userData';
import LocalOwnerGate from './LocalOwnerGate';

function ProtectedRoutes() {
  const { user } = useUserDataStore();
  if (!user) return <LocalOwnerGate />;
  return <Outlet />;
}

export default ProtectedRoutes;
