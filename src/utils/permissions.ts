import { UserRole } from '../types/dawai';

export interface RolePermissions {
  canApproveTransfers: boolean;
  canApprovePurchaseOrders: boolean;
  canManageFacilities: boolean;
  canManageMedicines: boolean;
  canResetSimulation: boolean;
  canModifyInventory: boolean;
  canProposeTransfers: boolean;
  canCreatePurchaseOrders: boolean;
}

const ROLE_PERMISSIONS: Record<UserRole, RolePermissions> = {
  'Hospital Administrator': {
    canApproveTransfers: true,
    canApprovePurchaseOrders: true,
    canManageFacilities: true,
    canManageMedicines: true,
    canResetSimulation: false,
    canModifyInventory: true,
    canProposeTransfers: true,
    canCreatePurchaseOrders: true,
  },
  'Supply Chain Manager': {
    canApproveTransfers: true,
    canApprovePurchaseOrders: true,
    canManageFacilities: true,
    canManageMedicines: true,
    canResetSimulation: true,
    canModifyInventory: true,
    canProposeTransfers: true,
    canCreatePurchaseOrders: true,
  },
  'Pharmacy Manager': {
    canApproveTransfers: false,
    canApprovePurchaseOrders: false,
    canManageFacilities: true,
    canManageMedicines: true,
    canResetSimulation: false,
    canModifyInventory: true,
    canProposeTransfers: true,
    canCreatePurchaseOrders: true,
  },
  'System Administrator': {
    canApproveTransfers: true,
    canApprovePurchaseOrders: true,
    canManageFacilities: true,
    canManageMedicines: true,
    canResetSimulation: true,
    canModifyInventory: true,
    canProposeTransfers: true,
    canCreatePurchaseOrders: true,
  },
};

export function getPermissions(role: UserRole): RolePermissions {
  return ROLE_PERMISSIONS[role] ?? ROLE_PERMISSIONS['Pharmacy Manager'];
}
