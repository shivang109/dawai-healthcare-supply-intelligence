import { GoogleGenAI, type Content } from '@google/genai';
import { buildAuthoritativeAiContext, normalizeAppState } from './aiContext.ts';
import {
  synthesizeLocalBriefing,
  synthesizeLocalChatReply,
  type FallbackReason,
} from './aiFallback.ts';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash';

function redactSecretFromMessage(raw: string): string {
  return raw
    .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/(AIza[0-9A-Za-z_-]{20,})/g, '[REDACTED_KEY]');
}

export function createGeminiClient(apiKeyOverride?: string): GoogleGenAI | null {
  const apiKey = (apiKeyOverride ?? process.env.GEMINI_API_KEY ?? '').trim();
  if (
    !apiKey ||
    apiKey === 'MY_GEMINI_API_KEY' ||
    apiKey === 'YOUR_GEMINI_API_KEY'
  ) {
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

export async function callGeminiWithRetry(params: {
  ai: GoogleGenAI;
  model: string;
  systemInstruction: string;
  contents: Content[] | string;
  timeoutMs?: number;
  allowModelFallback?: boolean;
}): Promise<{ text: string; modelUsed: string } | { fallbackReason: FallbackReason }> {
  const timeoutMs = params.timeoutMs ?? 35000;
  const maxAttempts = 2;
  let activeModel = params.model;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await params.ai.models.generateContent({
        model: activeModel,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          temperature: 0.2,
          abortSignal: controller.signal,
        },
      });
      clearTimeout(timer);

      const text = response.text?.trim();
      if (text) {
        return { text, modelUsed: activeModel };
      }
      return { fallbackReason: 'empty_response' };
    } catch (err: unknown) {
      clearTimeout(timer);
      const isAbort =
        controller.signal.aborted ||
        (err instanceof Error && err.name === 'AbortError');
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status: unknown }).status)
          : 0;
      const errMsg = redactSecretFromMessage(
        err instanceof Error ? err.message : String(err)
      );

      console.warn(
        `[DAWAI Gemini attempt ${attempt}/${maxAttempts} model=${activeModel} failed]`,
        isAbort ? 'timeout' : status ? `HTTP ${status}: ${errMsg.slice(0, 140)}` : errMsg.slice(0, 160)
      );

      if (isAbort) {
        if (attempt < maxAttempts) continue;
        return { fallbackReason: 'timeout' };
      }

      // If configured model was deprecated/unavailable (404), retry once with FALLBACK_GEMINI_MODEL if permitted
      if (
        status === 404 &&
        params.allowModelFallback !== false &&
        activeModel !== FALLBACK_GEMINI_MODEL &&
        attempt < maxAttempts
      ) {
        activeModel = FALLBACK_GEMINI_MODEL;
        continue;
      }

      const isTransient = status === 429 || status === 503 || status === 502 || status === 0;
      if (isTransient && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }

      return { fallbackReason: 'api_error' };
    }
  }

  return { fallbackReason: 'api_error' };
}

export async function processAiChat(params: {
  rawState: unknown;
  userRole: string;
  restrictedFacilityId: string | null;
  selectedFacilityFilter: string;
  messages: Array<{ role: string; content: string }>;
  apiKeyOverride?: string;
  modelOverride?: string;
  timeoutMs?: number;
  allowModelFallback?: boolean;
}) {
  const authoritativeContext = buildAuthoritativeAiContext({
    rawState: normalizeAppState(params.rawState),
    userRole: params.userRole,
    restrictedFacilityId: params.restrictedFacilityId,
    selectedFacilityFilter: params.selectedFacilityFilter,
  });

  const ai = createGeminiClient(params.apiKeyOverride);
  const geminiConfigured = Boolean(ai);
  const modelName =
    params.modelOverride?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    DEFAULT_GEMINI_MODEL;

  if (!ai) {
    const reply = synthesizeLocalChatReply(
      params.messages,
      authoritativeContext,
      'not_configured'
    );
    return {
      reply,
      mode: 'local-intelligence-engine' as const,
      geminiConfigured: false,
      fallbackReason: 'not_configured' as FallbackReason,
      dataStatus: authoritativeContext.dataStatus,
    };
  }

  const contextString = JSON.stringify(authoritativeContext).slice(0, 42000);
  const systemInstruction = [
    'You are DAWAI Decision Intelligence, an expert AI healthcare supply-chain advisor for hospital administrators, pharmacy managers, and supply-chain coordinators.',
    'Tagline & Mission: Predict. Prevent. Protect.',
    '',
    'STRICT ACCURACY & GROUNDING RULES:',
    '1. Ground EVERY operational fact, KPI, facility name, medicine name, batch number, stock quantity, expiry date, consumption rate, lead time, and safety threshold EXCLUSIVELY in the AUTHORITATIVE LIVE SNAPSHOT JSON below.',
    '2. NEVER invent, guess, or extrapolate facilities, medicines, quantities, batches, or predictions that are not in the snapshot.',
    '3. Distinguish clearly between ACTUAL RECORDED VALUES (stock, reserved, batches, expiry dates, POs) and AI-ESTIMATED FORECASTS (avgDailyUse, daysLeft, estStockoutDate, projectedWastage).',
    '4. If `dataStatus.isEmpty` is true or required records are missing (`hasBatches === false`, `hasConsumptionHistory === false`, or `dataSufficiency === "insufficient"`), clearly state the exact gap instead of pretending data exists or claiming 0 risks.',
    '5. Answer the user’s ACTUAL question directly FIRST (including capability/hypothetical questions like "If I add everything, can you give me a whole summary?") before presenting supplementary context.',
    '6. Maintain conversation memory across the turns: resolve references like "that medicine", "those hospitals", "what about expiry?", or requests for deeper explanation using earlier conversation messages.',
    `7. Respect user permissions: caller role is "${authoritativeContext.scope.userRole}" (canApproveTransfers=${authoritativeContext.scope.canApproveTransfers}). All recommendations are advisory and require authorized human review & manual approval before executing transfers or purchase orders.`,
    '',
    'RESPONSE FORMAT:',
    '- Start with a crisp, direct answer heading and 1-2 sentence takeaway.',
    '- Include relevant numbers, facility & medicine names, and risk levels in clean Markdown tables or concise bullet lists.',
    '- End with Data Limitations, Reporting Period, and Recommended Next Actions.',
    '',
    'AUTHORITATIVE LIVE NETWORK SNAPSHOT (source of truth from DAWAI backend database):',
    '```json',
    contextString,
    '```',
  ].join('\n');

  const contents: Content[] = params.messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const geminiResult = await callGeminiWithRetry({
    ai,
    model: modelName,
    systemInstruction,
    contents,
    timeoutMs: params.timeoutMs,
    allowModelFallback: params.allowModelFallback,
  });

  if ('text' in geminiResult) {
    return {
      reply: geminiResult.text,
      mode: 'gemini' as const,
      modelUsed: geminiResult.modelUsed,
      geminiConfigured: true,
      dataStatus: authoritativeContext.dataStatus,
    };
  }

  const fallbackReply = synthesizeLocalChatReply(
    params.messages,
    authoritativeContext,
    geminiResult.fallbackReason
  );
  return {
    reply: fallbackReply,
    mode: 'local-intelligence-engine' as const,
    geminiConfigured,
    fallbackReason: geminiResult.fallbackReason,
    dataStatus: authoritativeContext.dataStatus,
  };
}

export async function processAiExplain(params: {
  topic: string;
  itemData: Record<string, unknown>;
  networkSummary: Record<string, unknown>;
  apiKeyOverride?: string;
  modelOverride?: string;
  timeoutMs?: number;
}) {
  const ai = createGeminiClient(params.apiKeyOverride);
  if (!ai) {
    const briefing = synthesizeLocalBriefing(
      params.topic,
      params.itemData,
      params.networkSummary
    );
    return {
      briefing,
      mode: 'local-intelligence-engine' as const,
      geminiConfigured: false,
      fallbackReason: 'not_configured' as FallbackReason,
    };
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

  const prompt = `TOPIC: ${params.topic.slice(0, 200)}\n\nTARGET ITEM DATA:\n${JSON.stringify(params.itemData).slice(0, 8000)}\n\nNETWORK CONTEXT:\n${JSON.stringify(params.networkSummary).slice(0, 8000)}`;

  const geminiResult = await callGeminiWithRetry({
    ai,
    model:
      params.modelOverride?.trim() ||
      process.env.GEMINI_MODEL?.trim() ||
      DEFAULT_GEMINI_MODEL,
    systemInstruction,
    contents: prompt,
    timeoutMs: params.timeoutMs ?? 24000,
  });

  if ('text' in geminiResult) {
    return {
      briefing: geminiResult.text,
      mode: 'gemini' as const,
      modelUsed: geminiResult.modelUsed,
      geminiConfigured: true,
    };
  }

  const fallbackBriefing = synthesizeLocalBriefing(
    params.topic,
    params.itemData,
    params.networkSummary
  );
  return {
    briefing: fallbackBriefing,
    mode: 'local-intelligence-engine' as const,
    geminiConfigured: true,
    fallbackReason: geminiResult.fallbackReason,
  };
}
