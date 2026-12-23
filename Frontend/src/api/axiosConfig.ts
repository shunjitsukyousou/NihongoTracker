import axios from 'axios';
import { useUserDataStore } from '../store/userData';

const axiosInstance = axios.create({ baseURL: '/api/' });

axiosInstance.interceptors.response.use(undefined, (error) => {
  // The computer does not know this phone any more. Without a user, `LocalOwnerGate` asks for the
  // code. Several requests can fail together, and the first one already removed the user.
  const { user, handleTokenExpiration } = useUserDataStore.getState();
  if (error.response?.status === 401 && user) handleTokenExpiration();
  return Promise.reject(error);
});

export default axiosInstance;
