import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  synthesizeLocalBriefing,
  synthesizeLocalChatReply,
  type NetworkContextSnapshot,
} from './server/aiFallback.ts';
import { createFirebaseAuthMiddleware } from './server/firebaseAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.dawai-data');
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

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

// Security headers & concise API request logger
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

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

app.post('/api/admin/assign-role', requireFirebaseAuth, (req, res) => {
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
  const incoming = req.body?.state;
  if (
    !incoming ||
    typeof incoming !== 'object' ||
    !Array.isArray(incoming.facilities) ||
    !Array.isArray(incoming.medicines) ||
    !Array.isArray(incoming.batches)
  ) {
    res.status(400).json({ error: 'Invalid DAWAI network state payload.' });
    return;
  }

  const db = readDb();
  db.state = incoming;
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

app.post('/api/ai/chat', requireFirebaseAuth, async (req, res) => {
  try {
    const { messages, networkContext } = req.body ?? {};
    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'A non-empty messages array is required.' });
      return;
    }

    const validMessages = messages
      .slice(-12)
      .filter((m: unknown): m is { role: string; content: string } => {
        if (!m || typeof m !== 'object') return false;
        const rec = m as Record<string, unknown>;
        return typeof rec.role === 'string' && typeof rec.content === 'string';
      });

    const latestUserPrompt =
      [...validMessages].reverse().find((m) => m.role === 'user')?.content ?? '';

    const ai = createGeminiClient();
    if (!ai) {
      const localReply = synthesizeLocalChatReply(
        latestUserPrompt,
        (networkContext ?? {}) as NetworkContextSnapshot
      );
      res.json({
        reply: localReply,
        mode: 'local-intelligence-engine',
      });
      return;
    }

    const sanitizedHistory = validMessages
      .map((m) => `${m.role === 'user' ? 'Administrator' : 'DAWAI Assistant'}: ${m.content.slice(0, 2000)}`)
      .join('\n\n');

    const systemInstruction = [
      'You are DAWAI Decision Intelligence, an AI healthcare supply-chain advisor for hospital administrators, pharmacy managers, and supply-chain coordinators.',
      'Your mission: Predict. Prevent. Protect.',
      'Strict rules:',
      '1. Ground EVERY answer exclusively in the LIVE NETWORK SNAPSHOT JSON provided below. Cite exact facility names, medicine names, batch numbers, quantities, daily consumption rates, days remaining, expiry dates, and safety stock thresholds.',
      '2. Always explicitly state the underlying data and assumptions (e.g., 14-day moving average / exponential smoothing consumption rate, FEFO priority, preserving supplier minimum safety stock, simulated dataset prototype notice).',
      '3. Emphasize that DAWAI recommendations require human review and manual approval before any physical transfer or purchase order is executed.',
      '4. Keep responses crisp, structured, scannable, and practical for clinical supply operators. Use concise bullet lists and clear headings. Avoid generic fluff.',
      '5. If the user asks about a medicine or facility not present in the snapshot, clearly say so instead of inventing numbers.',
    ].join('\n');

    const contextString = JSON.stringify(networkContext ?? {}, null, 2).slice(0, 32000);
    const prompt = `LIVE NETWORK SNAPSHOT (current state of DAWAI simulated facilities):\n\`\`\`json\n${contextString}\n\`\`\`\n\nCONVERSATION:\n${sanitizedHistory}\n\nProvide the next response as DAWAI Decision Intelligence:`;

    try {
      const response = await ai.models.generateContent({
        model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
        contents: prompt,
        config: {
          systemInstruction,
        },
      });

      const text = response.text?.trim();
      if (text) {
        res.json({ reply: text, mode: 'gemini' });
        return;
      }
    } catch (geminiErr: unknown) {
      console.warn(
        '[DAWAI Gemini fallback triggered]',
        geminiErr instanceof Error ? geminiErr.message : geminiErr
      );
    }

    const fallbackReply = synthesizeLocalChatReply(
      latestUserPrompt,
      (networkContext ?? {}) as NetworkContextSnapshot
    );
    res.json({
      reply: fallbackReply,
      mode: 'local-intelligence-engine',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error while processing chat.';
    console.error('[DAWAI /api/ai/chat error]', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/explain', requireFirebaseAuth, async (req, res) => {
  try {
    const { topic, itemData, networkSummary } = req.body ?? {};
    if (!topic || !itemData) {
      res.status(400).json({ error: 'Both topic and itemData are required.' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      const briefing = synthesizeLocalBriefing(
        String(topic),
        itemData as Record<string, unknown>,
        (networkSummary ?? {}) as Record<string, unknown>
      );
      res.json({ briefing, mode: 'local-intelligence-engine' });
      return;
    }

    const systemInstruction = [
      'You are DAWAI Decision Intelligence.',
      'Generate a concise, explainable executive supply-chain briefing (max 180 words).',
      'Structure into 3 short parts:',
      '1) Risk Assessment (why this shortage, expiry, or transfer matters right now using exact numbers)',
      '2) Recommended Action (specific transfer or procurement step, respecting safety stock & FEFO)',
      '3) Data & Assumptions (clearly state consumption window, lead time, and human approval requirement).',
      'Be direct, clinical, and accurate to the JSON provided.',
    ].join('\n');

    const prompt = `TOPIC: ${String(topic).slice(0, 200)}\n\nTARGET ITEM DATA:\n${JSON.stringify(itemData, null, 2).slice(0, 8000)}\n\nNETWORK CONTEXT:\n${JSON.stringify(networkSummary ?? {}, null, 2).slice(0, 8000)}`;

    try {
      const response = await ai.models.generateContent({
        model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
        contents: prompt,
        config: {
          systemInstruction,
        },
      });

      const text = response.text?.trim();
      if (text) {
        res.json({ briefing: text, mode: 'gemini' });
        return;
      }
    } catch (geminiErr: unknown) {
      console.warn(
        '[DAWAI /api/ai/explain fallback triggered]',
        geminiErr instanceof Error ? geminiErr.message : geminiErr
      );
    }

    const fallbackBriefing = synthesizeLocalBriefing(
      String(topic),
      itemData as Record<string, unknown>,
      (networkSummary ?? {}) as Record<string, unknown>
    );
    res.json({ briefing: fallbackBriefing, mode: 'local-intelligence-engine' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error while generating AI explanation.';
    console.error('[DAWAI /api/ai/explain error]', message);
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DAWAI server running at http://localhost:${PORT}`);
  });
}

startServer();
