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
import {
  initUsersIndex,
  syncAllUsers,
} from './services/meilisearch/userIndex.js';
import {
  initMediaIndexes,
  syncApprovedRequestMedia,
  syncAllMedia,
} from './services/meilisearch/mediaIndex.js';
import meiliClient from './services/meilisearch/meiliClient.js';
import { initIgdbDumpScheduler } from './services/igdbDumpScheduler.js';
import { initVndbDumpScheduler } from './services/vndbDumpScheduler.js';
import { initAnilistTasteScheduler } from './services/anilistTasteScheduler.js';
import { initAchievementCronScheduler } from './services/achievements/cronAchievements.service.js';
import { initAnilistSyncScheduler } from './services/anilistSyncScheduler.js';
import { initDuelScheduler } from './services/duelScheduler.js';
import { initInsightsDigestScheduler } from './services/insightsDigestScheduler.js';



const MEILI_STARTUP_TIMEOUT_MS = 90000;
const MEILI_RETRY_INTERVAL_MS = 3000;

function sleep(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function waitForMeilisearchReady() {
  const startedAt = Date.now();

  while (Date.now() - startedAt < MEILI_STARTUP_TIMEOUT_MS) {
    try {
      await meiliClient.health();
      console.log('✅ Meilisearch is reachable');
      return true;
    } catch {
      console.log('⏳ Waiting for Meilisearch to become ready...');
      await sleep(MEILI_RETRY_INTERVAL_MS);
    }
  }

  console.error('❌ Timed out waiting for Meilisearch to become ready');
  return false;
}

async function bootstrapMeilisearch() {
  const meiliReady = await waitForMeilisearchReady();

  if (!meiliReady) {
    return;
  }

  await Promise.all([initUsersIndex(), initMediaIndexes()]);
  await Promise.all([syncAllUsers(), syncAllMedia()]);
  await syncApprovedRequestMedia();
}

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
  bootstrapMeilisearch().catch((error) => console.error('Meilisearch init error:', error));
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
async function stopServer(signal: NodeJS.Signals) {
  if (stopping) return;
  stopping = true;
  console.log(`${signal} received, stopping the server`);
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

startServer().catch(async (error) => {
  console.error('Server startup failed:', error);
  await closeDB().catch(() => undefined);
  process.exit(1);
});
