import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Package,
  TrendingDown,
  CalendarClock,
  ArrowLeftRight,
  ShoppingCart,
  MessageSquareText,
  Bell,
  FileBarChart2,
  Settings2,
  Menu,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import {
  DawaiAppState,
  ExpiryRiskItem,
  ModuleId,
  ProcurementRecommendation,
  TransferProposal,
  UserAccount,
} from './types/dawai';
import { createEmptyDawaiState } from './data/seedData';
import { computeNetworkIntelligence } from './engine/supplyIntelligence';
import {
  addBatchWorkflow,
  addFacilityWorkflow,
  addMedicineWorkflow,
  adjustBatchStockWorkflow,
  approvePurchaseOrderWorkflow,
  approveTransferWorkflow,
  cancelPurchaseOrderWorkflow,
  createCustomPurchaseOrderWorkflow,
  createManualTransferWorkflow,
  createPurchaseOrderWorkflow,
  logConsumptionWorkflow,
  proposeFefoTransferWorkflow,
  receivePurchaseOrderWorkflow,
  rejectTransferWorkflow,
  resolveActor,
  updateThresholdWorkflow,
  type WorkflowOutcome,
} from './engine/supplyWorkflows';
import { getPermissions } from './utils/permissions';
import { apiFetch } from './services/apiClient';
import {
  logoutFromFirebase,
  resolveUserAccountFromFirebase,
  subscribeToAuthState,
} from './services/firebaseAuthService';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { SidebarNav, type NavItemConfig } from './components/SidebarNav';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { PredictionsView } from './components/PredictionsView';
import { ExpiryView } from './components/ExpiryView';
import { RedistributionView } from './components/RedistributionView';
import { ProcurementView } from './components/ProcurementView';
import { AiAssistantView } from './components/AiAssistantView';
import { AlertsView } from './components/AlertsView';
import { ReportsView, AdminView } from './components/ReportsAndAdminViews';
import { TransferApprovalModal } from './components/TransferApprovalModal';

const AuthExperience = lazy(() =>
  import('./components/AuthExperience').then((m) => ({ default: m.AuthExperience }))
);

const LEGACY_STATE_STORAGE_KEY = 'dawai_network_state_v1';
const STATE_STORAGE_KEY = 'dawai_network_state_v2';

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'predictions', label: 'AI Predictions', icon: TrendingDown },
  { id: 'expiry', label: 'Expiry & FEFO', icon: CalendarClock },
  { id: 'redistribution', label: 'Redistribution', icon: ArrowLeftRight },
  { id: 'procurement', label: 'Procurement', icon: ShoppingCart },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquareText },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'admin', label: 'Network & Admin', icon: Settings2 },
];

const MODULE_TITLES: Record<ModuleId, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Supply Network Dashboard',
    subtitle: 'Real-time visibility across connected healthcare facilities',
  },
  inventory: {
    title: 'Inventory Management',
    subtitle: 'Batch-level stock tracking, adjustments, safety thresholds, and dispensing logs',
  },
  predictions: {
    title: 'Predictive Stockout Intelligence',
    subtitle: 'Demand forecasting, incoming pipeline adjustment, and lead-time risk analysis',
  },
  expiry: {
    title: 'Expiry Management (FEFO)',
    subtitle: 'Shelf-life timelines, wastage forecasting, and FEFO reallocation',
  },
  redistribution: {
    title: 'Redistribution Network',
    subtitle: 'Shortage-to-surplus matching and manual transfer authorization',
  },
  procurement: {
    title: 'Procurement Management',
    subtitle: 'Reorder point planning, supplier lead times, and purchase orders',
  },
  assistant: {
    title: 'AI Decision Intelligence Assistant',
    subtitle: 'Conversational supply-chain advisor grounded in live network data',
  },
  alerts: {
    title: 'Alerts & Notifications',
    subtitle: 'Actionable stockout, expiry, procurement, and approval notifications',
  },
  reports: {
    title: 'Reports & Analytics',
    subtitle: 'Operational charts, CSV exports, and live healthcare network KPIs',
  },
  admin: {
    title: 'Network & Administration',
    subtitle: 'Connected facilities, role permissions, and immutable audit trail',
  },
};

function loadInitialState(): DawaiAppState {
  try {
    localStorage.removeItem(LEGACY_STATE_STORAGE_KEY);
    const raw = localStorage.getItem(STATE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DawaiAppState;
      if (parsed && Array.isArray(parsed.facilities) && Array.isArray(parsed.batches)) {
        return parsed;
      }
    }
  } catch {
    // Fall back to empty baseline if localStorage JSON is unavailable or corrupted
  }
  return createEmptyDawaiState();
}

export default function App() {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [state, setState] = useState<DawaiAppState>(() => loadInitialState());
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [selectedFacilityFilter, setSelectedFacilityFilter] = useState<string>('all');
  const [reviewingTransfer, setReviewingTransfer] = useState<TransferProposal | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const hasHydratedFromServer = useRef(false);
  const skipNextServerSync = useRef(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4200);
  };

  // Firebase Authentication state listener (persists sessions across reloads)
  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeToAuthState(async (fbUser) => {
      if (!active) return;
      if (!fbUser) {
        setUser(null);
        setAuthLoading(false);
        return;
      }
      try {
        const account = await resolveUserAccountFromFirebase(fbUser);
        if (active) setUser(account);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setAuthLoading(false);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Hydrate persisted state from backend once authenticated
  useEffect(() => {
    if (!user) return;
    let active = true;
    apiFetch('/api/state')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        hasHydratedFromServer.current = true;
        if (
          data.initialized &&
          data.state &&
          Array.isArray(data.state.facilities) &&
          Array.isArray(data.state.batches)
        ) {
          skipNextServerSync.current = true;
          setState(data.state as DawaiAppState);
        }
      })
      .catch(() => {
        hasHydratedFromServer.current = true;
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  // Persist to localStorage & sync debounced state to backend after server hydration completes
  useEffect(() => {
    try {
      localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota restrictions
    }

    if (!user || !hasHydratedFromServer.current) return;
    if (skipNextServerSync.current) {
      skipNextServerSync.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      apiFetch('/api/state', {
        method: 'PUT',
        body: JSON.stringify({ state }),
      })
        .then(async (res) => {
          if (!res.ok) {
            const errData = (await res.json().catch(() => ({}))) as { error?: string };
            if (errData.error) {
              showToast(`Sync notice: ${errData.error}`);
            }
          }
        })
        .catch(() => {
          showToast('Offline notice: changes saved locally and will sync when reconnected.');
        });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [state, user]);

  const intel = useMemo(() => computeNetworkIntelligence(state), [state]);
  const permissions = useMemo(
    () => getPermissions(user?.role ?? 'Pharmacy Manager'),
    [user?.role]
  );
  const actor = useMemo(() => resolveActor(user), [user]);

  const unreadAlertsCount = useMemo(
    () => intel.alerts.filter((a) => !state.readAlertIds.includes(a.id)).length,
    [intel.alerts, state.readAlertIds]
  );

  const applyOutcome = (outcome: WorkflowOutcome): boolean => {
    if (outcome.ok) {
      setState(outcome.state);
    }
    showToast(outcome.message);
    return outcome.ok;
  };

  const handleApproveTransfer = (proposal: TransferProposal, approvedQty: number, notes: string) => {
    if (applyOutcome(approveTransferWorkflow(state, proposal, approvedQty, notes, actor))) {
      setReviewingTransfer(null);
    }
  };

  const handleRejectTransfer = (proposal: TransferProposal, notes: string) => {
    if (applyOutcome(rejectTransferWorkflow(state, proposal, notes, actor))) {
      setReviewingTransfer(null);
    }
  };

  const handleCreateManualTransfer = (payload: {
    medicineId: string;
    fromFacilityId: string;
    toFacilityId: string;
    quantity: number;
    reason: string;
  }) => {
    const outcome = createManualTransferWorkflow(state, intel.predictions, payload, actor);
    if (applyOutcome(outcome) && outcome.createdProposal) {
      setReviewingTransfer(outcome.createdProposal);
    }
  };

  const handleProposeFefoTransfer = (item: ExpiryRiskItem) => {
    const outcome = proposeFefoTransferWorkflow(state, intel, item, actor);
    if (applyOutcome(outcome) && outcome.createdProposal) {
      setReviewingTransfer(outcome.createdProposal);
      setActiveModule('redistribution');
    }
  };

  const handleResetSimulation = () => {
    if (!permissions.canResetSimulation) {
      showToast('Permission denied: only System or Supply Chain Administrators can clear network data.');
      return;
    }

    const fresh = createEmptyDawaiState();
    setState(fresh);
    setSelectedFacilityFilter('all');
    apiFetch('/api/state/reset', {
      method: 'POST',
      body: JSON.stringify({ state: fresh }),
    }).catch(() => {
      showToast('Unable to reset remote database cleanly; retry while connected.');
    });
    showToast('All network data cleared to a clean empty baseline.');
  };

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    try {
      await logoutFromFirebase();
    } catch {
      // Clear local session cleanly even if signOut call fails transiently
    } finally {
      setUser(null);
      showToast('Signed out of DAWAI.');
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#131D15] text-white flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#4F7942]" />
        <div className="font-display text-sm font-semibold tracking-wider">
          Verifying DAWAI Session...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <ErrorBoundary fallbackTitle="Authentication View Error">
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#131D15] text-white flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[#4F7942]" />
              <div className="font-display text-sm font-semibold tracking-wider">
                Loading DAWAI Pharmacy Experience...
              </div>
            </div>
          }
        >
          <AuthExperience
            onAuthenticated={(loggedInUser) => {
              setUser(loggedInUser);
              setActiveModule('dashboard');
              showToast(`Signed in as ${loggedInUser.name} (${loggedInUser.role}).`);
            }}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }

  const activeMeta = MODULE_TITLES[activeModule];

  return (
    <ErrorBoundary fallbackTitle="DAWAI Workspace Error">
      <div className="dawai-dashboard min-h-screen bg-[#F5F8F5] text-[#171717] flex">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#4F7942] focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
        >
          Skip to main content
        </a>

        <SidebarNav
          navItems={NAV_ITEMS}
          activeModule={activeModule}
          user={user}
          unreadAlertsCount={unreadAlertsCount}
          pendingRedistributions={intel.kpis.pendingRedistributions}
          criticalStockouts={intel.kpis.criticalStockouts}
          mobileMenuOpen={mobileMenuOpen}
          onSelectModule={setActiveModule}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onSignOut={handleSignOut}
        />

        {/* Main Content Workspace */}
        <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
          <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#DDE6DD] px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 -ml-1 text-[#374151] hover:bg-[#F5F8F5] rounded-lg"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[#718096] truncate">
                  <span className="hidden sm:inline font-semibold text-[#4F7942]">DAWAI</span>
                  <span className="hidden sm:inline" aria-hidden="true">/</span>
                  <h1 className="font-editorial text-lg sm:text-[21px] text-[#171717] truncate">
                    {activeMeta.title}
                  </h1>
                </div>
                <p className="hidden md:block text-[11px] text-[#718096] truncate">
                  {activeMeta.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <select
                aria-label="Filter workspace by healthcare facility"
                value={selectedFacilityFilter}
                onChange={(e) => setSelectedFacilityFilter(e.target.value)}
                className="h-9 px-2 sm:px-2.5 text-xs bg-[#FAFDF9] border border-[#D4DFD4] rounded-lg text-[#171717] max-w-[108px] sm:max-w-[230px]"
              >
                <option value="all">All Connected Facilities ({state.facilities.length})</option>
                {state.facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.shortName}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setActiveModule('alerts')}
                aria-label={`Open alerts (${unreadAlertsCount} unread)`}
                className="relative h-9 w-9 bg-[#FAFDF9] hover:bg-[#EDF4EB] border border-[#D4DFD4] rounded-lg inline-flex items-center justify-center text-[#374151] cursor-pointer transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadAlertsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white font-mono text-[10px] font-semibold flex items-center justify-center">
                    {unreadAlertsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveModule('assistant')}
                className="h-9 px-3.5 bg-[#007FFF] hover:bg-[#0066CC] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Ask AI Assistant</span>
                <span className="sm:hidden">AI</span>
              </button>
            </div>
          </header>

          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-5 right-5 z-50 max-w-md bg-[#171717] text-white text-xs px-4 py-3 rounded-lg shadow-lg flex items-center gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-[#86EFAC] shrink-0" aria-hidden="true" />
              <span className="leading-snug">{toast}</span>
            </div>
          )}

          <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto focus:outline-none">
            <ErrorBoundary fallbackTitle={`Error rendering ${activeMeta.title}`}>
              {activeModule === 'dashboard' && (
                <DashboardView
                  state={state}
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  onNavigate={setActiveModule}
                  onReviewTransfer={(p) => setReviewingTransfer(p)}
                />
              )}

              {activeModule === 'inventory' && (
                <InventoryView
                  state={state}
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  onNavigate={setActiveModule}
                  onAddMedicine={(p) => applyOutcome(addMedicineWorkflow(state, p, actor))}
                  onAddBatch={(p) => applyOutcome(addBatchWorkflow(state, p, actor))}
                  onAdjustBatchStock={(p) => applyOutcome(adjustBatchStockWorkflow(state, p, actor))}
                  onLogConsumption={(p) => applyOutcome(logConsumptionWorkflow(state, p, actor))}
                  onUpdateThreshold={(p) => applyOutcome(updateThresholdWorkflow(state, p, actor))}
                />
              )}

              {activeModule === 'predictions' && (
                <PredictionsView
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  onNavigate={setActiveModule}
                />
              )}

              {activeModule === 'expiry' && (
                <ExpiryView
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  onProposeFefoTransfer={handleProposeFefoTransfer}
                />
              )}

              {activeModule === 'redistribution' && (
                <RedistributionView
                  state={state}
                  intel={intel}
                  onReviewTransfer={(p) => setReviewingTransfer(p)}
                  onCreateManualTransfer={handleCreateManualTransfer}
                />
              )}

              {activeModule === 'procurement' && (
                <ProcurementView
                  state={state}
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  currentUser={user}
                  onCreatePurchaseOrder={(rec: ProcurementRecommendation) =>
                    applyOutcome(createPurchaseOrderWorkflow(state, rec, actor))
                  }
                  onCreateCustomPurchaseOrder={(p) =>
                    applyOutcome(createCustomPurchaseOrderWorkflow(state, p, actor))
                  }
                  onApprovePurchaseOrder={(id) =>
                    applyOutcome(approvePurchaseOrderWorkflow(state, id, actor))
                  }
                  onCancelPurchaseOrder={(id) =>
                    applyOutcome(cancelPurchaseOrderWorkflow(state, id, actor))
                  }
                  onReceivePurchaseOrder={(id) =>
                    applyOutcome(receivePurchaseOrderWorkflow(state, id, actor))
                  }
                />
              )}

              {activeModule === 'assistant' && (
                <AiAssistantView
                  state={state}
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  currentUser={user}
                />
              )}

              {activeModule === 'alerts' && (
                <AlertsView
                  state={state}
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  readAlertIds={state.readAlertIds}
                  onMarkRead={(id) =>
                    setState((prev) => ({
                      ...prev,
                      readAlertIds: Array.from(new Set([...prev.readAlertIds, id])),
                    }))
                  }
                  onMarkAllRead={(ids) =>
                    setState((prev) => ({
                      ...prev,
                      readAlertIds: Array.from(new Set([...prev.readAlertIds, ...ids])),
                    }))
                  }
                  onNavigate={setActiveModule}
                />
              )}

              {activeModule === 'reports' && <ReportsView state={state} intel={intel} />}

              {activeModule === 'admin' && (
                <AdminView
                  state={state}
                  currentUser={user}
                  onAddFacility={(p) => applyOutcome(addFacilityWorkflow(state, p, actor))}
                  onResetSimulation={handleResetSimulation}
                />
              )}
            </ErrorBoundary>
          </main>
        </div>

        {reviewingTransfer && (
          <TransferApprovalModal
            proposal={reviewingTransfer}
            currentUser={user}
            onClose={() => setReviewingTransfer(null)}
            onApprove={handleApproveTransfer}
            onReject={handleRejectTransfer}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
