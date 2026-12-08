import React, { useMemo, useRef, useState } from 'react';
import { Send, Sparkles, Loader2, AlertCircle, RotateCcw } from 'lucide-react';
import { DawaiAppState } from '../types/dawai';
import { NetworkIntelligence } from '../engine/supplyIntelligence';
import { MarkdownText } from './ui/MarkdownText';
import { apiFetch } from '../services/apiClient';

interface AiAssistantViewProps {
  state: DawaiAppState;
  intel: NetworkIntelligence;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode?: 'gemini' | 'local-intelligence-engine';
}

const SUGGESTED_PROMPTS = [
  'Which medicines may run out this week?',
  'Which facility has excess stock across the network?',
  'Which batches are expiring soon?',
  'Recommend a redistribution plan across connected facilities.',
  'What medicines require procurement?',
  'Summarize the most critical supply-chain risks right now.',
];

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({ state, intel }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Welcome to DAWAI Decision Intelligence. I analyze live stock levels, 14-day consumption forecasts, FEFO batch expiries, incoming orders, and safety-stock thresholds across all connected facilities.\n\nSelect a quick operational question or ask anything about shortages, surplus inventory, redistribution plans, or procurement priorities.',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const networkContext = useMemo(() => {
    return {
      asOfDate: new Date().toISOString().slice(0, 10),
      kpis: intel.kpis,
      facilities: state.facilities.map((f) => ({
        id: f.id,
        code: f.code,
        name: f.name,
        beds: f.beds,
        transitHoursTo: f.transitHoursTo,
      })),
      stockoutPredictions: intel.predictions.map((p) => ({
        facility: p.facilityName,
        facilityId: p.facilityId,
        medicine: p.medicineName,
        alias: p.scenarioAlias ?? null,
        stock: p.currentStock,
        reserved: p.reservedStock,
        unit: p.unit,
        safetyMin: p.minimumStockLevel,
        avgDailyUse: p.avgDailyConsumption,
        daysLeft: p.daysRemaining,
        adjustedDaysLeft: p.adjustedDaysRemaining,
        pendingIncoming: p.pendingIncomingTransfers + p.pendingPurchaseOrders,
        estStockoutDate: p.predictedStockoutDate,
        leadTimeDays: p.supplierLeadTimeDays,
        risk: p.riskLevel,
        dataSufficiency: p.dataSufficiency,
      })),
      imminentExpiryBatches: intel.expiryRisks
        .filter((e) => e.remainingShelfLifeDays <= 60 || e.projectedWastageUnits > 0)
        .map((e) => ({
          batch: e.batchNumber,
          medicine: e.medicineName,
          facility: e.facilityName,
          available: e.availableQuantity,
          unit: e.unit,
          expiryDate: e.expiryDate,
          shelfLifeDays: e.remainingShelfLifeDays,
          estUseBeforeExpiry: e.estimatedConsumptionBeforeExpiry,
          projectedWastage: e.projectedWastageUnits,
          projectedWastageCost: e.projectedWastageCost,
          candidateTarget: e.redistributionTargetFacilityName,
        })),
      pendingRedistributionProposals: intel.recommendedTransfers.map((t) => ({
        id: t.id,
        medicine: t.medicineName,
        from: t.fromFacilityName,
        to: t.toFacilityName,
        qty: t.recommendedQuantity,
        unit: t.unit,
        batch: t.batchNumber,
        fromAfter: t.fromPostTransferStock,
        fromSafetyMin: t.fromSafetyStock,
        toDaysBefore: t.toDaysRemainingBefore,
        toDaysAfter: t.toDaysRemainingAfter,
        transitHours: t.transitHours,
        avoidsExpiryWastage: t.avoidsExpiryWastage,
      })),
      topProcurementNeeds: intel.procurementRecommendations.slice(0, 12).map((r) => ({
        facility: r.facilityName,
        medicine: r.medicineName,
        currentStock: r.currentStock,
        pendingIncoming: r.pendingIncoming,
        forecast30d: r.forecast30DayDemand,
        reorderPoint: r.reorderPoint,
        recommendedQty: r.recommendedQuantity,
        suggestedReorderDate: r.suggestedReorderDate,
        supplier: r.supplierName,
        leadTimeDays: r.leadTimeDays,
        priority: r.priority,
      })),
    };
  }, [state.facilities, intel]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    setErrorMsg(null);

    window.setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);

    try {
      const res = await apiFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          networkContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to receive response from DAWAI AI Assistant.');
      }

      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        timestamp: new Date().toISOString(),
        mode: data.mode,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI server.');
    } finally {
      setLoading(false);
      window.setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:h-[calc(100vh-150px)] min-h-[540px]">
      {/* Left Sidebar: Quick Operational Queries & Live Grounding Scope */}
      <aside className="lg:col-span-4 bg-white border border-[#DDE6DD] rounded-xl p-5 flex flex-col justify-between lg:overflow-y-auto">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#007FFF]" aria-hidden="true" />
            <h2 className="font-display text-sm font-bold text-[#171717]">
              Supply Intelligence Queries
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#718096] leading-relaxed">
            Grounded in live inventory, FEFO batch expiries, and consumption forecasts across all {state.facilities.length} facilities.
          </p>

          <div className="mt-4 space-y-2">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading}
                onClick={() => sendMessage(prompt)}
                className="w-full text-left p-3 text-xs font-medium text-[#171717] bg-[#FAFDF9] hover:bg-[#EDF4EB] border border-[#DCE5DC] hover:border-[#4F7942] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[#E5ECE5] text-[11px] text-[#718096] space-y-1.5">
          <div className="font-semibold text-[#374151]">Live Data Grounding Snapshot</div>
          <div className="font-mono tabular-nums">
            {intel.kpis.criticalStockouts} critical stockouts · {intel.kpis.expiringBatchesCount} expiring batches · {intel.kpis.pendingRedistributions} pending proposals
          </div>
          <p>
            Every response identifies underlying data and assumptions. Recommendations require administrator approval.
          </p>
        </div>
      </aside>

      {/* Right Main Chat Pane */}
      <section className="lg:col-span-8 bg-white border border-[#DDE6DD] rounded-xl flex flex-col overflow-hidden min-h-[460px]">
        <div className="px-5 py-3.5 border-b border-[#E5ECE5] flex items-center justify-between bg-[#FAFDF9]">
          <div>
            <h3 className="font-display text-sm font-bold text-[#171717]">
              DAWAI Conversational Decision Assistant
            </h3>
            <p className="text-[11px] text-[#718096]">
              Ask operational questions about shortages, surplus stock, expiry risks, and procurement.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setMessages([messages[0]]);
              setErrorMsg(null);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#718096] hover:text-[#171717] border border-[#D4DFD4] bg-white rounded-md cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear Chat</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-xl px-4 py-3 text-xs ${
                  msg.role === 'user'
                    ? 'bg-[#4F7942] text-white'
                    : 'bg-[#F5F8F5] border border-[#DCE5DC] text-[#171717]'
                }`}
              >
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <span
                    className={`text-[10px] font-semibold ${
                      msg.role === 'user' ? 'text-[#DCEFD8]' : 'text-[#0066CC]'
                    }`}
                  >
                    {msg.role === 'user' ? 'Administrator' : 'DAWAI Decision Intelligence'}
                  </span>
                  {msg.mode && (
                    <span className="text-[10px] font-mono text-[#718096]">
                      {msg.mode === 'gemini' ? 'Gemini AI' : 'Live Network Engine'}
                    </span>
                  )}
                </div>
                <MarkdownText content={msg.content} invert={msg.role === 'user'} />
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-xl px-4 py-3 bg-[#EBF5FF] border border-[#BFDBFE] text-xs text-[#0066CC] inline-flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analyzing connected facility inventory and consumption forecasts...</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-4 border-t border-[#E5ECE5] bg-white flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about stockouts, expiry risks, surplus facilities, or procurement..."
            aria-label="Ask DAWAI AI Assistant"
            className="flex-1 h-10 px-3.5 text-xs bg-[#FAFDF9] border border-[#D4DFD4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007FFF]/30 focus:border-[#007FFF]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="h-10 px-4 bg-[#007FFF] hover:bg-[#0066CC] disabled:opacity-50 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Send</span>
          </button>
        </form>
      </section>
    </div>
  );
};
