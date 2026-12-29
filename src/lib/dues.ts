export interface Bill {
  id: string; monthYear?: string | null; billNumber?: string | null; totalAmount?: number | null; paidAmount?: number | null; dueAmount?: number | null;
  arrears?: number | null; dueDate?: string | null; status?: string | null; charges?: { item: string; amount: number }[] | null; paidAt?: string | null;
}

export function owed(bill: Bill): number {
  return Math.max(0, bill.dueAmount ?? (bill.totalAmount ?? 0) - (bill.paidAmount ?? 0));
}

export function totalOwed(bills: Bill[]): number {
  return Math.round(bills.reduce((sum, bill) => sum + owed(bill), 0) * 100) / 100;
}

export function isLate(bill: Bill, today: string): boolean {
  return owed(bill) > 0 && Boolean(bill.dueDate) && bill.dueDate!.slice(0, 10) < today;
}

/** The part of a bill to pay now. Empty means all of it. */
export function amountToPay(bill: Bill, text: string): number {
  const value = text.trim() ? Number(text.replace(/,/g, '').trim()) : owed(bill);
  if (!Number.isFinite(value) || value <= 0) throw new Error('Enter an amount above 0.');
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-6) throw new Error('The amount can have at most two decimals.');
  if (value > owed(bill)) throw new Error('That is more than what is left to pay on this bill.');
  return value;
}

export interface PaymentStart { orderId?: string | null; amount?: number | null; key?: string | null; currency?: string | null }

/** Without a payment company set up, the server hands out an order number that nobody can pay. */
export function canPayOnline(start: PaymentStart): boolean {
  return Boolean(start.key && start.orderId && !start.orderId.startsWith('order_mana_'));
}
