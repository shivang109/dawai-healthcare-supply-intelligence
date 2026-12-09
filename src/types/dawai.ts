export type UserRole =
  | 'Hospital Administrator'
  | 'Pharmacy Manager'
  | 'Supply Chain Manager'
  | 'System Administrator';

export type ModuleId =
  | 'dashboard'
  | 'inventory'
  | 'predictions'
  | 'expiry'
  | 'redistribution'
  | 'procurement'
  | 'assistant'
  | 'alerts'
  | 'reports'
  | 'admin';

export type RiskLevel = 'Critical' | 'High' | 'Medium' | 'Low';
export type DataSufficiency = 'sufficient' | 'limited' | 'insufficient';
export type DemandTrend = 'Surging' | 'Stable' | 'Declining';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  facilityId: string | null;
  facilityLabel: string;
  title: string;
}

export interface HealthcareFacility {
  id: string;
  code: string;
  name: string;
  shortName: string;
  city: string;
  region: string;
  beds: number;
  type: string;
  contactName: string;
  transitHoursTo: Record<string, number>;
}

export interface Medicine {
  id: string;
  code: string;
  name: string;
  scenarioAlias?: string;
  category: string;
  unit: string;
  manufacturer: string;
  unitCost: number;
  supplierName: string;
  leadTimeDays: number;
  storageRequirement: string;
}

export interface MedicineBatch {
  id: string;
  batchNumber: string;
  facilityId: string;
  medicineId: string;
  manufacturingDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  availableQuantity: number;
  reservedQuantity: number;
  minimumStockLevel: number;
}

export interface ConsumptionRecord {
  id: string;
  facilityId: string;
  medicineId: string;
  date: string; // YYYY-MM-DD
  quantityConsumed: number;
}

export interface ForecastPoint {
  date: string;
  label: string;
  actualConsumption?: number;
  projectedStock?: number;
  safetyStock?: number;
}

export interface StockoutPrediction {
  key: string;
  facilityId: string;
  facilityName: string;
  facilityShortName: string;
  medicineId: string;
  medicineName: string;
  scenarioAlias?: string;
  category: string;
  unit: string;
  currentStock: number;
  reservedStock: number;
  minimumStockLevel: number;
  pendingIncomingTransfers: number;
  pendingPurchaseOrders: number;
  avgDailyConsumption: number;
  expSmoothedDaily: number;
  daysRemaining: number;
  adjustedDaysRemaining: number;
  incomingBeforeStockout: number;
  predictedStockoutDate: string;
  supplierLeadTimeDays: number;
  riskLevel: RiskLevel;
  demandTrend?: DemandTrend;
  confidencePercent: number;
  historyDaysCount: number;
  dataSufficiency: DataSufficiency;
  recommendedAction: string;
  explanation: string;
  assumptions: string[];
  forecastSeries: ForecastPoint[];
}

export interface ExpiryRiskItem {
  batchId: string;
  batchNumber: string;
  facilityId: string;
  facilityName: string;
  facilityShortName: string;
  medicineId: string;
  medicineName: string;
  category: string;
  unit: string;
  availableQuantity: number;
  manufacturingDate: string;
  expiryDate: string;
  remainingShelfLifeDays: number;
  avgDailyConsumption: number;
  estimatedConsumptionBeforeExpiry: number;
  projectedWastageUnits: number;
  projectedWastageCost: number;
  fefoRank: number;
  severity: RiskLevel;
  suggestedAction: string;
  redistributionTargetFacilityId: string | null;
  redistributionTargetFacilityName: string | null;
}

export type TransferStatus = 'Pending' | 'Approved' | 'Rejected';

export interface TransferProposal {
  id: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  fromFacilityId: string;
  fromFacilityName: string;
  fromFacilityShortName: string;
  toFacilityId: string;
  toFacilityName: string;
  toFacilityShortName: string;
  batchId: string;
  batchNumber: string;
  batchExpiryDate: string;
  batchShelfLifeDays: number;
  recommendedQuantity: number;
  fromCurrentStock: number;
  fromSafetyStock: number;
  fromPostTransferStock: number;
  toCurrentStock: number;
  toAvgDailyConsumption: number;
  toDaysRemainingBefore: number;
  toDaysRemainingAfter: number;
  transitHours: number;
  priority: 'Critical' | 'High' | 'Medium';
  reason: string;
  assumptions: string[];
  status: TransferStatus;
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
  decisionNotes?: string;
  avoidsExpiryWastage?: boolean;
}

export type PurchaseOrderStatus = 'Pending Approval' | 'Ordered' | 'Received' | 'Cancelled';

export interface PurchaseOrder {
  id: string;
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  supplierName: string;
  unit: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  leadTimeDays: number;
  orderDate: string;
  expectedDeliveryDate: string;
  priority: 'Critical' | 'High' | 'Medium';
  status: PurchaseOrderStatus;
  createdBy: string;
  approvedBy?: string;
  notes?: string;
}

export interface ProcurementRecommendation {
  key: string;
  facilityId: string;
  facilityName: string;
  facilityShortName: string;
  medicineId: string;
  medicineName: string;
  supplierName: string;
  unit: string;
  currentStock: number;
  pendingIncoming: number;
  minimumStockLevel: number;
  avgDailyConsumption: number;
  forecast30DayDemand: number;
  reorderPoint: number;
  recommendedQuantity: number;
  suggestedReorderDate: string;
  estimatedReplenishmentDate: string;
  leadTimeDays: number;
  unitCost: number;
  estimatedCost: number;
  priority: 'Critical' | 'High' | 'Medium';
  rationale: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  actionType:
    | 'Transfer Approved'
    | 'Transfer Rejected'
    | 'Transfer Proposed'
    | 'Stock Added'
    | 'Stock Adjusted'
    | 'Consumption Logged'
    | 'Threshold Updated'
    | 'Purchase Order Created'
    | 'Purchase Order Received'
    | 'Purchase Order Cancelled'
    | 'Facility Added'
    | 'Medicine Added'
    | 'Simulation Reset';
  targetSummary: string;
  details: string;
}

export interface SystemAlert {
  id: string;
  type:
    | 'Critical Stockout'
    | 'Low Inventory'
    | 'Expiry Risk'
    | 'Redistribution'
    | 'Procurement'
    | 'Pending Approval';
  severity: RiskLevel;
  title: string;
  description: string;
  facilityName: string;
  medicineName: string;
  targetModule: ModuleId;
  createdAt: string;
}

export interface DawaiAppState {
  facilities: HealthcareFacility[];
  medicines: Medicine[];
  batches: MedicineBatch[];
  consumption: ConsumptionRecord[];
  transfers: TransferProposal[];
  purchaseOrders: PurchaseOrder[];
  auditLogs: AuditLogEntry[];
  readAlertIds: string[];
  dismissedRecommendationKeys: string[];
}
