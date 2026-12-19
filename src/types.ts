export type AppTab = 'today' | 'orders' | 'customers' | 'memory';

export type AIProviderMode = 'anthropic' | 'gemini' | 'rule-based';

export interface OrderItem {
  name: string;
  unit: string;
  qty: number;
  unitPrice: number;
  lineTotal?: number;
  addedFromMessage?: boolean;
}

export interface DeliveryOrder {
  id: string;
  customerId: string;
  customerName: string;
  itemsSummary: string;
  total: number;
  deliveryDate: string;
  delivered: boolean;
}

export interface CollectionItem {
  customerId: string;
  customerName: string;
  address: string;
  due: number;
  promisedDate: string | null;
  overdueDays: number;
  subtitle: string;
}

export interface CustomerSummary {
  id: string;
  shopId: string;
  name: string;
  nickname: string;
  initials: string;
  address: string;
  phone: string;
  totalCredit: number;
  totalPaid: number;
  due: number;
  overdueDays: number;
  promisedDate: string | null;
  lastOrderDate: string | null;
  duesMemoryId: number | null;
  usualOrderChips: string[];
}

export interface TimelineEntry {
  id: string;
  dateLabel: string;
  kind: 'Promise' | 'Payment' | 'Correction' | 'Order';
  description: string;
  deltaAmount?: number;
  balanceAfter: number;
  status?: 'open' | 'done';
}

export interface CustomerLedgerResponse {
  customer: CustomerSummary;
  lastOrder: {
    id: string;
    items: OrderItem[];
    summary: string;
    total: number;
    paidNow: number;
    creditAmount: number;
    deliveryDate: string;
    createdAt: string;
  } | null;
  timeline: TimelineEntry[];
}

export interface MemoryItemView {
  id: number;
  text: string;
  kind: string;
  sourceTitle: string;
  date: string;
}

export interface MemoryContextResponse {
  spaceId: string;
  contextText: string;
  memories: MemoryItemView[];
  mode: 'geniffy' | 'local-fallback';
}

export interface DashboardResponse {
  shopId: string;
  shopName: string;
  ownerWhatsapp: string;
  todayIso: string;
  dateLabel: string;
  deliveries: DeliveryOrder[];
  collections: CollectionItem[];
  customers: CustomerSummary[];
  totalToCollect: number;
  pendingDeliveriesCount: number;
  geniffyConfigured: boolean;
  geminiConfigured: boolean;
  anthropicConfigured: boolean;
  aiProvider: AIProviderMode;
}

export interface CatalogItem {
  id: string;
  name: string;
  unit: string;
  unitPrice: number;
}
