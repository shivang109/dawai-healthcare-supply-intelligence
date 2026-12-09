import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { normalizeAppState } from './server/aiContext.ts';
import {
  createGeminiClient,
  processAiChat,
  processAiExplain,
} from './server/geminiService.ts';
import {
  createRateLimiter,
  enforceStateMutationPermissions,
  validateDawaiStatePayload,
} from './server/stateGuard.ts';
import { createFirebaseAuthMiddleware } from './server/firebaseAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.basename(__dirname) === 'dist' ? path.resolve(__dirname, '..') : __dirname;

const DATA_DIR = path.resolve(ROOT_DIR, '.dawai-data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID?.trim() ||
  process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
  'dawai-bfee2';

interface PersistedDatabase {
  state: unknown | null;
  trustedRoles: Record<string, string>;
  updatedAt: string;
}

const EMPTY_NETWORK_STATE = {
  facilities: [],
  medicines: [],
  batches: [],
  consumption: [],
  transfers: [],
  purchaseOrders: [],
  auditLogs: [],
  readAlertIds: [],
  dismissedRecommendationKeys: [],
};

function readDb(): PersistedDatabase {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
      return {
        state: parsed.state ?? EMPTY_NETWORK_STATE,
        trustedRoles:
          parsed.trustedRoles && typeof parsed.trustedRoles === 'object'
            ? parsed.trustedRoles
            : {},
        updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      };
    }
  } catch (err) {
    console.error('[DAWAI DB read error]', err);
  }
  return { state: EMPTY_NETWORK_STATE, trustedRoles: {}, updatedAt: new Date().toISOString() };
}

function writeDb(db: PersistedDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tempFile, DB_FILE);
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

// Security headers & concise API request logger
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  if (req.path.startsWith('/api/')) {
    const start = Date.now();
    res.on('finish', () => {
      const ms = Date.now() - start;
      console.log(`[DAWAI API] ${req.method} ${req.path} -> ${res.statusCode} (${ms}ms)`);
    });
  }
  next();
});

const requireFirebaseAuth = createFirebaseAuthMiddleware(
  () => FIREBASE_PROJECT_ID,
  () => readDb().trustedRoles
);

const aiRateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30 });
const adminRateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15 });

app.get('/api/health', (_req, res) => {
  const hasGemini = Boolean(createGeminiClient());
  res.json({
    status: 'ok',
    service: 'dawai-supply-intelligence',
    firebaseProjectId: FIREBASE_PROJECT_ID,
    aiMode: hasGemini ? 'gemini' : 'local-intelligence-engine',
    timestamp: new Date().toISOString(),
  });
});

// --- PROTECTED AUTH SESSION & ROLE AUTHORIZATION ---

app.get('/api/auth/session', requireFirebaseAuth, (req, res) => {
  const fbUser = req.firebaseUser!;
  res.json({
    uid: fbUser.uid,
    email: fbUser.email,
    role: fbUser.role,
  });
});

app.post('/api/admin/assign-role', requireFirebaseAuth, adminRateLimiter, (req, res) => {
  const caller = req.firebaseUser!;
  if (caller.role !== 'System Administrator' && caller.role !== 'Supply Chain Manager') {
    res.status(403).json({
      error: 'Forbidden: elevated administrator privileges required to assign roles.',
    });
    return;
  }

  const targetUid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
  const targetRole = typeof req.body?.role === 'string' ? req.body.role.trim() : '';
  const allowed = new Set([
    'Hospital Administrator',
    'Pharmacy Manager',
    'Supply Chain Manager',
    'System Administrator',
  ]);
  if (!targetUid || !allowed.has(targetRole)) {
    res.status(400).json({ error: 'Valid target uid and role are required.' });
    return;
  }

  const db = readDb();
  db.trustedRoles[targetUid] = targetRole;
  db.updatedAt = new Date().toISOString();
  writeDb(db);
  res.json({ ok: true, uid: targetUid, role: targetRole });
});

// --- PROTECTED PRIMARY NETWORK STATE PERSISTENCE API ---
// Critical inventory, batches, consumption, and transfers remain in the primary backend database.

app.get('/api/state', requireFirebaseAuth, (_req, res) => {
  const db = readDb();
  res.json({
    initialized: db.state !== null,
    state: db.state,
    updatedAt: db.updatedAt,
  });
});

app.put('/api/state', requireFirebaseAuth, (req, res) => {
  const validation = validateDawaiStatePayload(req.body?.state);
  if (!validation.ok) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const caller = req.firebaseUser!;
  const db = readDb();
  const currentState = normalizeAppState(db.state);

  const authz = enforceStateMutationPermissions({
    role: caller.role,
    currentState,
    incomingState: validation.state,
  });
  if (!authz.allowed) {
    res.status(403).json({ error: authz.error });
    return;
  }

  db.state = validation.state;
  db.updatedAt = new Date().toISOString();
  writeDb(db);
  res.json({ ok: true, updatedAt: db.updatedAt });
});

app.post('/api/state/reset', requireFirebaseAuth, (req, res) => {
  const caller = req.firebaseUser!;
  if (caller.role !== 'System Administrator' && caller.role !== 'Supply Chain Manager') {
    res.status(403).json({
      error: 'Forbidden: only System Administrators or Supply Chain Managers can reset network data.',
    });
    return;
  }

  const freshState = req.body?.state ?? EMPTY_NETWORK_STATE;
  const db = readDb();
  db.state = freshState;
  db.updatedAt = new Date().toISOString();
  writeDb(db);
  res.json({ ok: true, updatedAt: db.updatedAt });
});

// --- PROTECTED AI DECISION INTELLIGENCE API (GEMINI + DETERMINISTIC FALLBACK) ---

app.post('/api/ai/chat', requireFirebaseAuth, aiRateLimiter, async (req, res) => {
  try {
    const caller = req.firebaseUser!;
    const { messages, selectedFacilityFilter, userFacilityId } = req.body ?? {};

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'A non-empty messages array is required.' });
      return;
    }

    const validMessages = messages
      .slice(-16)
      .filter((m: unknown): m is { role: string; content: string } => {
        if (!m || typeof m !== 'object') return false;
        const rec = m as Record<string, unknown>;
        return (
          (rec.role === 'user' || rec.role === 'assistant') &&
          typeof rec.content === 'string' &&
          rec.content.trim().length > 0
        );
      })
      .map((m) => ({
        role: m.role,
        content: m.content.trim().slice(0, 2500),
      }));

    if (validMessages.length === 0) {
      res.status(400).json({ error: 'At least one valid user message is required.' });
      return;
    }

    const db = readDb();
    const claimFacilityId =
      typeof caller.claims?.facilityId === 'string' && caller.claims.facilityId.trim()
        ? caller.claims.facilityId.trim()
        : null;
    const requestedRestrictedFacility =
      typeof userFacilityId === 'string' && userFacilityId.trim()
        ? userFacilityId.trim()
        : null;

    const result = await processAiChat({
      rawState: db.state,
      userRole: caller.role,
      restrictedFacilityId: claimFacilityId ?? requestedRestrictedFacility,
      selectedFacilityFilter:
        typeof selectedFacilityFilter === 'string' ? selectedFacilityFilter : 'all',
      messages: validMessages,
    });

    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error while processing chat.';
    console.error('[DAWAI /api/ai/chat error]', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/explain', requireFirebaseAuth, aiRateLimiter, async (req, res) => {
  try {
    const { topic, itemData, networkSummary } = req.body ?? {};
    if (!topic || !itemData) {
      res.status(400).json({ error: 'Both topic and itemData are required.' });
      return;
    }

    const result = await processAiExplain({
      topic: String(topic),
      itemData: itemData as Record<string, unknown>,
      networkSummary: (networkSummary ?? {}) as Record<string, unknown>,
    });

    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error while generating AI explanation.';
    console.error('[DAWAI /api/ai/explain error]', message);
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DAWAI server running at http://localhost:${PORT}`);
  });
}

startServer();
