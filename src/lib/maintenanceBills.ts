export interface MaintenanceBillChargeLine {
  item: string;
  amount: number;
}

export interface MaintenanceBillItem {
  id: string;
  monthYear: string;
  billNumber: string;
  maintenanceAmount?: number;
  waterCharges?: number;
  sinkingFund?: number;
  parkingCharges?: number;
  discountAmount?: number;
  penaltyLateFee?: number;
  totalAmount: number;
  paidAmount?: number;
  dueAmount?: number;
  arrears?: number;
  dueDate?: string;
  status: string;
  charges?: MaintenanceBillChargeLine[];
  receiptUrl?: string;
  paymentMethod?: string;
  paidAt?: string;
}

export const CHARGE_CATEGORY_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: 'All Categories' },
  { value: 'MAINTENANCE', label: 'Maintenance' },
  { value: 'SINKING_FUND', label: 'Sinking Fund' },
  { value: 'WATER', label: 'Water Charges' },
  { value: 'PARKING', label: 'Parking' },
  { value: 'PENALTY', label: 'Late Penalty' },
  { value: 'DISCOUNT', label: 'Discount' },
  { value: 'GST', label: 'GST' },
];

export function buildStatementPath(category: string): string {
  const trimmed = category.trim().toUpperCase();
  return trimmed
    ? `/finance/maintenance/bills/statement?category=${encodeURIComponent(trimmed)}`
    : '/finance/maintenance/bills/statement';
}

export function resolveBillChargeLines(bill: MaintenanceBillItem): MaintenanceBillChargeLine[] {
  if (Array.isArray(bill.charges) && bill.charges.length > 0) {
    return bill.charges.filter((c) => Number.isFinite(Number(c.amount)));
  }
  const candidates: Array<[string, number | undefined]> = [
    ['Maintenance', bill.maintenanceAmount],
    ['Sinking Fund', bill.sinkingFund],
    ['Water Charges', bill.waterCharges],
    ['Parking Charges', bill.parkingCharges],
    ['Late Penalty', bill.penaltyLateFee],
    ['Discount', bill.discountAmount && bill.discountAmount > 0 ? -bill.discountAmount : undefined],
  ];
  return candidates
    .filter(([, amount]) => amount !== undefined && Number(amount) !== 0)
    .map(([item, amount]) => ({ item, amount: Number(amount) }));
}
