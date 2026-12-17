import { io } from 'socket.io-client';
import { getMobileAccessToken } from '../offline/mobileSession';
import { computerAddress, isNativeApp } from './nativeRuntime';

/** Opens the live connection of the texthooker rooms. */
export function connectRealtime() {
  if (!isNativeApp()) return io({ withCredentials: true });
  return io(computerAddress(), {
    auth: { token: getMobileAccessToken() },
    // Capacitor replaces the HTTP requests of the page, so a WebSocket is more reliable.
    transports: ['websocket', 'polling'],
    tryAllTransports: true,
  });
}
