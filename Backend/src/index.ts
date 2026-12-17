import 'dotenv/config';
import { createServer } from 'http';
import { Server } from 'socket.io';
import app from './app.js';
import { closeDB, connectDB } from './db.js';
import Notification from './models/notification.model.js';
import { registerTextSessionSockets } from './services/textSessionSocket.js';
import User from './models/user.model.js';
import { getLocalOwnerId } from './services/localOwner.js';
import {
  IServerToClientEvents,
  IClientToServerEvents,
  ISocketData,
} from './types.js';
import { initCatalogue } from './services/catalogue.js';
import { initIgdbDumpScheduler } from './services/igdbDumpScheduler.js';
import { initVndbDumpScheduler } from './services/vndbDumpScheduler.js';
import { initAnilistTasteScheduler } from './services/anilistTasteScheduler.js';
import { initAchievementCronScheduler } from './services/achievements/cronAchievements.service.js';
import { initAnilistSyncScheduler } from './services/anilistSyncScheduler.js';
import { initDuelScheduler } from './services/duelScheduler.js';
import { initInsightsDigestScheduler } from './services/insightsDigestScheduler.js';


// Difficulty ratings and their XP bonus come from the public Jiten API.
process.env.JITEN_API_URL ||= 'https://api.jiten.moe/api';

const httpServer = createServer(app);

const corsOrigins: (string | boolean)[] = [];
if (process.env.FRONTEND_URL) {
  corsOrigins.push(process.env.FRONTEND_URL);
}
if (
  process.env.PROD_DOMAIN &&
  process.env.PROD_DOMAIN !== process.env.FRONTEND_URL
) {
  corsOrigins.push(process.env.PROD_DOMAIN);
}


if (corsOrigins.length === 0) {
  corsOrigins.push('http://localhost:5173');
}

console.log('Socket.IO CORS origins:', corsOrigins);

const io = new Server<
  IClientToServerEvents,
  IServerToClientEvents,
  {},
  ISocketData
>(httpServer, {
  cors: {
    origin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// The app has no sign-in, so every socket acts as the local owner.
io.use(async (socket, next) => {
  try {
    const user = await User.findById(await getLocalOwnerId()).select(
      'username _id moderation.banned'
    );
    if (user && !user.moderation?.banned) {
      socket.data.user = {
        userId: user._id.toString(),
        username: user.username,
      };
    }
  } catch (error) {
    console.error('Socket owner lookup failed:', error);
  }
  next();
});

registerTextSessionSockets(io);

async function startServer() {
  await connectDB();
  // Clubs were removed, so their old notifications have no screen to open.
  Notification.deleteMany({ type: /^club_/ }).catch((error) =>
    console.error('Club notification cleanup failed:', error)
  );
  initCatalogue();
  initIgdbDumpScheduler();
  initVndbDumpScheduler();
  initAnilistTasteScheduler();
  initAchievementCronScheduler();
  initAnilistSyncScheduler();
  initDuelScheduler();
  initInsightsDigestScheduler();
  const port = Number(process.env.PORT) || 3000;
  // The app has no sign-in, so listen only on this computer unless HOST says otherwise.
  const host = process.env.HOST || '127.0.0.1';
  httpServer.listen(port, host, () =>
    console.log(`Server on http://${host}:${port}`)
  );
}

let stopping = false;
async function stopServer(source: string) {
  if (stopping) return;
  stopping = true;
  console.log(`Stopping the server: ${source}`);
  // io.close also closes the HTTP server.
  io.close();
  try {
    await closeDB();
  } finally {
    process.exit(0);
  }
}

process.once('SIGINT', stopServer);
process.once('SIGTERM', stopServer);
// Windows sends this signal when the user closes the terminal window.
process.once('SIGHUP', stopServer);
// Windows has no signals between programs, so the desktop app sends a message.
process.on('message', (message) => {
  if (message === 'shutdown') void stopServer('The desktop app');
});
// The desktop app ended without a message.
if (process.connected) {
  process.once('disconnect', () => void stopServer('The desktop app'));
}

startServer().catch(async (error) => {
  console.error('Server startup failed:', error);
  await closeDB().catch(() => undefined);
  process.exit(1);
});
