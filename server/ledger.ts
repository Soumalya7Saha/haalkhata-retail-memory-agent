import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';

export interface ShopRecord {
  id: string;
  name: string;
  ownerWhatsapp: string;
  createdAt: string;
}

export interface LedgerOrderItem {
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
  lineTotal?: number;
}

export interface CustomerRecord {
  id: string;
  shopId: string;
  name: string;
  nickname: string;
  initials: string;
  address: string;
  phone: string;
  duesMemoryId: number | null;
  createdAt: string;
}

export interface OrderRecord {
  id: string;
  shopId: string;
  customerId: string;
  items: LedgerOrderItem[];
  summary: string;
  total: number;
  paidNow: number;
  creditAmount: number;
  deliveryDate: string;
  delivered: boolean;
  status: 'confirmed' | 'delivered';
  rawMessage: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  shopId: string;
  customerId: string;
  orderId: string | null;
  amount: number;
  kind: 'payment' | 'correction';
  note: string;
  createdAt: string;
}

export interface PromiseRecord {
  id: string;
  shopId: string;
  customerId: string;
  amount: number;
  dueDate: string;
  note: string;
  status: 'open' | 'done';
  createdAt: string;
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

export interface DailyDeliveryView {
  id: string;
  customerId: string;
  customerName: string;
  itemsSummary: string;
  total: number;
  deliveryDate: string;
  delivered: boolean;
}

export interface CollectionItemView {
  customerId: string;
  customerName: string;
  address: string;
  due: number;
  promisedDate: string | null;
  overdueDays: number;
  subtitle: string;
}

export interface TimelineEntryView {
  id: string;
  dateLabel: string;
  sortKey: string;
  kind: 'Order' | 'Payment' | 'Correction' | 'Promise';
  description: string;
  deltaAmount?: number;
  balanceAfter: number;
  status?: 'open' | 'done';
}

export interface CustomerLedgerView {
  customer: CustomerSummary;
  lastOrder: OrderRecord | null;
  openPromises: PromiseRecord[];
  timeline: TimelineEntryView[];
}

let activeDbPath = process.env.KHATA_DB_PATH
  ? path.resolve(process.env.KHATA_DB_PATH)
  : path.resolve(process.cwd(), 'data', 'khata.db');

let dbInstance: Database.Database | null = null;

export function generateOpaqueShopId(): string {
  return `shop_${crypto.randomBytes(3).toString('hex')}`;
}

export function setDbPath(customPath: string): void {
  closeDb();
  activeDbPath = path.resolve(customPath);
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function ensureDir(filePath: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function tableHasColumn(db: Database.Database, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((c) => c.name === column);
}

function getDb(): Database.Database {
  if (dbInstance) return dbInstance;
  ensureDir(activeDbPath);
  const db = new Database(activeDbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');

  db.exec(`
    CREATE TABLE IF NOT EXISTS shops (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner_whatsapp TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT NOT NULL,
      shop_id TEXT NOT NULL,
      name TEXT NOT NULL,
      nickname TEXT NOT NULL DEFAULT '',
      initials TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      dues_memory_id INTEGER,
      created_at TEXT NOT NULL,
      PRIMARY KEY (shop_id, id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT NOT NULL,
      shop_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      items_json TEXT NOT NULL,
      summary TEXT NOT NULL,
      total INTEGER NOT NULL,
      paid_now INTEGER NOT NULL DEFAULT 0,
      credit_amount INTEGER NOT NULL DEFAULT 0,
      delivery_date TEXT NOT NULL,
      delivered INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'confirmed',
      raw_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      PRIMARY KEY (shop_id, id)
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT NOT NULL,
      shop_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      name TEXT NOT NULL,
      qty REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_price INTEGER NOT NULL,
      line_total INTEGER NOT NULL,
      PRIMARY KEY (shop_id, id)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT NOT NULL,
      shop_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      order_id TEXT,
      amount INTEGER NOT NULL,
      kind TEXT NOT NULL DEFAULT 'payment',
      note TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (shop_id, id)
    );

    CREATE TABLE IF NOT EXISTS promises (
      id TEXT NOT NULL,
      shop_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      amount INTEGER NOT NULL,
      due_date TEXT NOT NULL,
      note TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL,
      PRIMARY KEY (shop_id, id)
    );
  `);

  // Safe additive column migrations for existing databases
  const customerCols = db.prepare(`PRAGMA table_info(customers)`).all() as Array<{
    name: string;
    pk: number;
  }>;
  const shopCol = customerCols.find((c) => c.name === 'shop_id');
  if (shopCol && shopCol.pk === 0) {
    const migratePk = db.transaction(() => {
      db.exec(`
        CREATE TABLE customers_new (
          id TEXT NOT NULL,
          shop_id TEXT NOT NULL,
          name TEXT NOT NULL,
          nickname TEXT NOT NULL DEFAULT '',
          initials TEXT NOT NULL,
          address TEXT NOT NULL,
          phone TEXT NOT NULL,
          dues_memory_id INTEGER,
          created_at TEXT NOT NULL,
          PRIMARY KEY (shop_id, id)
        );
        INSERT OR IGNORE INTO customers_new (id, shop_id, name, nickname, initials, address, phone, dues_memory_id, created_at)
        SELECT id, shop_id, name, '', initials, address, phone, dues_memory_id, created_at FROM customers;
        DROP TABLE customers;
        ALTER TABLE customers_new RENAME TO customers;

        CREATE TABLE orders_new (
          id TEXT NOT NULL,
          shop_id TEXT NOT NULL,
          customer_id TEXT NOT NULL,
          items_json TEXT NOT NULL,
          summary TEXT NOT NULL,
          total INTEGER NOT NULL,
          paid_now INTEGER NOT NULL DEFAULT 0,
          credit_amount INTEGER NOT NULL DEFAULT 0,
          delivery_date TEXT NOT NULL,
          delivered INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'confirmed',
          raw_message TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          PRIMARY KEY (shop_id, id)
        );
        INSERT OR IGNORE INTO orders_new (id, shop_id, customer_id, items_json, summary, total, paid_now, credit_amount, delivery_date, delivered, status, raw_message, created_at)
        SELECT id, shop_id, customer_id, items_json, summary, total, 0, total, delivery_date, delivered, CASE WHEN delivered = 1 THEN 'delivered' ELSE 'confirmed' END, raw_message, created_at FROM orders;
        DROP TABLE orders;
        ALTER TABLE orders_new RENAME TO orders;

        CREATE TABLE payments_new (
          id TEXT NOT NULL,
          shop_id TEXT NOT NULL,
          customer_id TEXT NOT NULL,
          order_id TEXT,
          amount INTEGER NOT NULL,
          kind TEXT NOT NULL DEFAULT 'payment',
          note TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (shop_id, id)
        );
        INSERT OR IGNORE INTO payments_new (id, shop_id, customer_id, order_id, amount, kind, note, created_at)
        SELECT id, shop_id, customer_id, NULL, amount, 'payment', note, created_at FROM payments;
        DROP TABLE payments;
        ALTER TABLE payments_new RENAME TO payments;

        CREATE TABLE promises_new (
          id TEXT NOT NULL,
          shop_id TEXT NOT NULL,
          customer_id TEXT NOT NULL,
          amount INTEGER NOT NULL,
          due_date TEXT NOT NULL,
          note TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'open',
          created_at TEXT NOT NULL,
          PRIMARY KEY (shop_id, id)
        );
        INSERT OR IGNORE INTO promises_new SELECT id, shop_id, customer_id, amount, due_date, note, status, created_at FROM promises;
        DROP TABLE promises;
        ALTER TABLE promises_new RENAME TO promises;
      `);
    });
    migratePk();
  }

  if (!tableHasColumn(db, 'customers', 'nickname')) {
    db.exec(`ALTER TABLE customers ADD COLUMN nickname TEXT NOT NULL DEFAULT ''`);
  }
  if (!tableHasColumn(db, 'orders', 'paid_now')) {
    db.exec(`ALTER TABLE orders ADD COLUMN paid_now INTEGER NOT NULL DEFAULT 0`);
  }
  if (!tableHasColumn(db, 'orders', 'credit_amount')) {
    db.exec(`ALTER TABLE orders ADD COLUMN credit_amount INTEGER NOT NULL DEFAULT 0`);
  }
  if (!tableHasColumn(db, 'orders', 'status')) {
    db.exec(`ALTER TABLE orders ADD COLUMN status TEXT NOT NULL DEFAULT 'confirmed'`);
  }
  if (!tableHasColumn(db, 'payments', 'order_id')) {
    db.exec(`ALTER TABLE payments ADD COLUMN order_id TEXT`);
  }
  if (!tableHasColumn(db, 'payments', 'kind')) {
    db.exec(`ALTER TABLE payments ADD COLUMN kind TEXT NOT NULL DEFAULT 'payment'`);
  }

  // Backfill order_items from existing orders.items_json if empty
  const existingOrders = db
    .prepare(`SELECT id, shop_id, items_json FROM orders`)
    .all() as Array<{ id: string; shop_id: string; items_json: string }>;
  const countItemsStmt = db.prepare(
    `SELECT COUNT(*) AS cnt FROM order_items WHERE shop_id = ? AND order_id = ?`
  );
  const insertItemStmt = db.prepare(
    `INSERT OR IGNORE INTO order_items (id, shop_id, order_id, name, qty, unit, unit_price, line_total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const ord of existingOrders) {
    const cnt = (countItemsStmt.get(ord.shop_id, ord.id) as { cnt: number }).cnt;
    if (cnt === 0) {
      try {
        const parsed = JSON.parse(ord.items_json) as LedgerOrderItem[];
        parsed.forEach((item, idx) => {
          const lineTotal = Math.round(item.qty * item.unitPrice);
          insertItemStmt.run(
            `${ord.id}-item-${idx}`,
            ord.shop_id,
            ord.id,
            item.name,
            item.qty,
            item.unit,
            Math.round(item.unitPrice),
            lineTotal
          );
        });
      } catch {
        // Ignore malformed legacy rows
      }
    }
  }

  dbInstance = db;
  return db;
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function formatShortDate(iso: string): string {
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

function daysBetween(olderIso: string, newerIso: string): number {
  const a = new Date(`${olderIso.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${newerIso.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.floor((b - a) / (1000 * 60 * 60 * 24)));
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ensureShop(input: {
  id: string;
  name: string;
  ownerWhatsapp: string;
}): ShopRecord {
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM shops WHERE id = ?`)
    .get(input.id) as
    | { id: string; name: string; owner_whatsapp: string; created_at: string }
    | undefined;
  if (existing) {
    return {
      id: existing.id,
      name: existing.name,
      ownerWhatsapp: existing.owner_whatsapp,
      createdAt: existing.created_at,
    };
  }

  // Ensure owner_whatsapp uniqueness when multiple local shopIds coexist
  const waTaken = db
    .prepare(`SELECT id FROM shops WHERE owner_whatsapp = ?`)
    .get(input.ownerWhatsapp) as { id: string } | undefined;
  const ownerWa = waTaken ? `${input.ownerWhatsapp}#${input.id}` : input.ownerWhatsapp;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT OR IGNORE INTO shops (id, name, owner_whatsapp, created_at)
     VALUES (?, ?, ?, ?)`
  ).run(input.id, input.name, ownerWa, now);

  return {
    id: input.id,
    name: input.name,
    ownerWhatsapp: ownerWa,
    createdAt: now,
  };
}

export function getShopByOwnerWhatsapp(ownerWhatsapp: string): ShopRecord | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM shops WHERE owner_whatsapp = ?`)
    .get(ownerWhatsapp.trim()) as
    | { id: string; name: string; owner_whatsapp: string; created_at: string }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    ownerWhatsapp: row.owner_whatsapp,
    createdAt: row.created_at,
  };
}

export function getShopById(shopId: string): ShopRecord | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM shops WHERE id = ?`)
    .get(shopId) as
    | { id: string; name: string; owner_whatsapp: string; created_at: string }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    ownerWhatsapp: row.owner_whatsapp,
    createdAt: row.created_at,
  };
}

export function computeCustomerTotals(
  shopId: string,
  customerId: string
): { totalCredit: number; totalPaid: number; due: number } {
  const db = getDb();
  const orderRow = db
    .prepare(
      `SELECT COALESCE(SUM(total), 0) AS total FROM orders WHERE shop_id = ? AND customer_id = ?`
    )
    .get(shopId, customerId) as { total: number };
  // payments.amount is positive for money received (reduces due) and negative for upward due corrections
  const payRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS paid FROM payments WHERE shop_id = ? AND customer_id = ?`
    )
    .get(shopId, customerId) as { paid: number };

  const totalCredit = orderRow?.total ?? 0;
  const totalPaid = payRow?.paid ?? 0;
  const due = Math.max(0, totalCredit - totalPaid);
  return { totalCredit, totalPaid, due };
}

export function computeCustomerDue(shopId: string, customerId: string): number {
  return computeCustomerTotals(shopId, customerId).due;
}

export function findCustomerByQuery(shopId: string, text: string): CustomerRecord | null {
  const db = getDb();
  const lower = text.toLowerCase();
  const rows = db
    .prepare(`SELECT * FROM customers WHERE shop_id = ?`)
    .all(shopId) as Array<{
    id: string;
    shop_id: string;
    name: string;
    nickname: string;
    initials: string;
    address: string;
    phone: string;
    dues_memory_id: number | null;
    created_at: string;
  }>;

  for (const r of rows) {
    const first = r.name.toLowerCase().split(/\s+/)[0];
    const nick = (r.nickname || '').toLowerCase();
    if (
      lower.includes(r.name.toLowerCase()) ||
      (first && first.length >= 3 && new RegExp(`\\b${first}\\b`, 'i').test(lower)) ||
      (nick && nick.length >= 3 && lower.includes(nick))
    ) {
      return {
        id: r.id,
        shopId: r.shop_id,
        name: r.name,
        nickname: r.nickname,
        initials: r.initials,
        address: r.address,
        phone: r.phone,
        duesMemoryId: r.dues_memory_id,
        createdAt: r.created_at,
      };
    }
  }
  return null;
}

export function ensureCustomer(
  shopId: string,
  input: { id?: string; name: string; nickname?: string; address?: string; phone?: string }
): CustomerRecord {
  const db = getDb();
  const cleanId =
    input.id?.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_') ||
    input.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

  const existing = db
    .prepare(`SELECT * FROM customers WHERE id = ? AND shop_id = ?`)
    .get(cleanId, shopId) as
    | {
        id: string;
        shop_id: string;
        name: string;
        nickname: string;
        initials: string;
        address: string;
        phone: string;
        dues_memory_id: number | null;
        created_at: string;
      }
    | undefined;

  if (existing) {
    if (input.nickname && !existing.nickname) {
      db.prepare(`UPDATE customers SET nickname = ? WHERE shop_id = ? AND id = ?`).run(
        input.nickname.trim(),
        shopId,
        cleanId
      );
      existing.nickname = input.nickname.trim();
    }
    return {
      id: existing.id,
      shopId: existing.shop_id,
      name: existing.name,
      nickname: existing.nickname || '',
      initials: existing.initials,
      address: existing.address,
      phone: existing.phone,
      duesMemoryId: existing.dues_memory_id,
      createdAt: existing.created_at,
    };
  }

  const now = new Date().toISOString();
  const initials = makeInitials(input.name);
  const address = input.address?.trim() || 'Shyambazar, Kolkata';
  const phone = input.phone?.trim() || '';
  const nickname = input.nickname?.trim() || '';

  db.prepare(
    `INSERT OR IGNORE INTO customers (id, shop_id, name, nickname, initials, address, phone, dues_memory_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`
  ).run(cleanId, shopId, input.name.trim(), nickname, initials, address, phone, now);

  const row = db
    .prepare(`SELECT * FROM customers WHERE id = ? AND shop_id = ?`)
    .get(cleanId, shopId) as
    | {
        id: string;
        shop_id: string;
        name: string;
        nickname: string;
        initials: string;
        address: string;
        phone: string;
        dues_memory_id: number | null;
        created_at: string;
      }
    | undefined;

  if (row) {
    return {
      id: row.id,
      shopId: row.shop_id,
      name: row.name,
      nickname: row.nickname || '',
      initials: row.initials,
      address: row.address,
      phone: row.phone,
      duesMemoryId: row.dues_memory_id,
      createdAt: row.created_at,
    };
  }

  return {
    id: cleanId,
    shopId,
    name: input.name.trim(),
    nickname,
    initials,
    address,
    phone,
    duesMemoryId: null,
    createdAt: now,
  };
}

export function setCustomerDuesMemoryId(
  shopId: string,
  customerId: string,
  memoryId: number | null
): void {
  const db = getDb();
  db.prepare(`UPDATE customers SET dues_memory_id = ? WHERE id = ? AND shop_id = ?`).run(
    memoryId,
    customerId,
    shopId
  );
}

export function getOrderItems(shopId: string, orderId: string): LedgerOrderItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT name, qty, unit, unit_price, line_total FROM order_items WHERE shop_id = ? AND order_id = ? ORDER BY id ASC`
    )
    .all(shopId, orderId) as Array<{
    name: string;
    qty: number;
    unit: string;
    unit_price: number;
    line_total: number;
  }>;

  return rows.map((r) => ({
    name: r.name,
    qty: r.qty,
    unit: r.unit,
    unitPrice: r.unit_price,
    lineTotal: r.line_total,
  }));
}

export function getLastOrder(shopId: string, customerId: string): OrderRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT * FROM orders WHERE shop_id = ? AND customer_id = ? ORDER BY created_at DESC LIMIT 1`
    )
    .get(shopId, customerId) as
    | {
        id: string;
        shop_id: string;
        customer_id: string;
        items_json: string;
        summary: string;
        total: number;
        paid_now: number;
        credit_amount: number;
        delivery_date: string;
        delivered: number;
        status: 'confirmed' | 'delivered';
        raw_message: string;
        created_at: string;
      }
    | undefined;

  if (!row) return null;
  const normalizedItems = getOrderItems(shopId, row.id);
  const items =
    normalizedItems.length > 0
      ? normalizedItems
      : (JSON.parse(row.items_json) as LedgerOrderItem[]);

  return {
    id: row.id,
    shopId: row.shop_id,
    customerId: row.customer_id,
    items,
    summary: row.summary,
    total: row.total,
    paidNow: row.paid_now ?? 0,
    creditAmount: row.credit_amount ?? row.total,
    deliveryDate: row.delivery_date,
    delivered: Boolean(row.delivered),
    status: row.status || (row.delivered ? 'delivered' : 'confirmed'),
    rawMessage: row.raw_message,
    createdAt: row.created_at,
  };
}

export function getOpenPromises(shopId: string, customerId: string): PromiseRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM promises WHERE shop_id = ? AND customer_id = ? AND status = 'open' ORDER BY due_date ASC`
    )
    .all(shopId, customerId) as Array<{
    id: string;
    shop_id: string;
    customer_id: string;
    amount: number;
    due_date: string;
    note: string;
    status: 'open' | 'done';
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    shopId: r.shop_id,
    customerId: r.customer_id,
    amount: r.amount,
    dueDate: r.due_date,
    note: r.note,
    status: r.status,
    createdAt: r.created_at,
  }));
}

export function listCustomers(shopId: string): CustomerSummary[] {
  const db = getDb();
  const today = todayIsoDate();
  const rows = db
    .prepare(`SELECT * FROM customers WHERE shop_id = ? ORDER BY name ASC`)
    .all(shopId) as Array<{
    id: string;
    shop_id: string;
    name: string;
    nickname: string;
    initials: string;
    address: string;
    phone: string;
    dues_memory_id: number | null;
    created_at: string;
  }>;

  return rows.map((c) => {
    const totals = computeCustomerTotals(shopId, c.id);
    const lastOrder = getLastOrder(shopId, c.id);
    const openPromises = getOpenPromises(shopId, c.id);
    const earliestPromise = openPromises[0] ?? null;
    const overdueDays =
      totals.due > 0 && earliestPromise && earliestPromise.dueDate < today
        ? daysBetween(earliestPromise.dueDate, today)
        : 0;

    return {
      id: c.id,
      shopId: c.shop_id,
      name: c.name,
      nickname: c.nickname || '',
      initials: c.initials,
      address: c.address,
      phone: c.phone,
      totalCredit: totals.totalCredit,
      totalPaid: totals.totalPaid,
      due: totals.due,
      overdueDays,
      promisedDate: earliestPromise ? earliestPromise.dueDate : null,
      lastOrderDate: lastOrder ? lastOrder.createdAt.slice(0, 10) : null,
      duesMemoryId: c.dues_memory_id,
      usualOrderChips: lastOrder
        ? lastOrder.items.slice(0, 4).map((i) => `${i.qty} ${i.unit} ${i.name}`)
        : [],
    };
  });
}

export function getCustomerLedger(
  shopId: string,
  customerId: string
): CustomerLedgerView | null {
  const summaries = listCustomers(shopId);
  const customer = summaries.find((c) => c.id === customerId);
  if (!customer) return null;

  const db = getDb();
  const orderRows = db
    .prepare(`SELECT * FROM orders WHERE shop_id = ? AND customer_id = ?`)
    .all(shopId, customerId) as Array<{
    id: string;
    summary: string;
    total: number;
    created_at: string;
  }>;

  const paymentRows = db
    .prepare(`SELECT * FROM payments WHERE shop_id = ? AND customer_id = ?`)
    .all(shopId, customerId) as Array<{
    id: string;
    amount: number;
    kind: 'payment' | 'correction';
    note: string;
    created_at: string;
  }>;

  const promiseRows = db
    .prepare(`SELECT * FROM promises WHERE shop_id = ? AND customer_id = ?`)
    .all(shopId, customerId) as Array<{
    id: string;
    amount: number;
    due_date: string;
    note: string;
    status: 'open' | 'done';
    created_at: string;
  }>;

  type RawEvent = {
    id: string;
    sortKey: string;
    dateLabel: string;
    kind: 'Order' | 'Payment' | 'Correction' | 'Promise';
    description: string;
    deltaAmount?: number;
    status?: 'open' | 'done';
  };

  const events: RawEvent[] = [];

  for (const o of orderRows) {
    events.push({
      id: o.id,
      sortKey: o.created_at,
      dateLabel: formatShortDate(o.created_at),
      kind: 'Order',
      description: o.summary,
      deltaAmount: o.total,
    });
  }

  for (const p of paymentRows) {
    const isCorrection = p.kind === 'correction';
    events.push({
      id: p.id,
      sortKey: p.created_at,
      dateLabel: formatShortDate(p.created_at),
      kind: isCorrection ? 'Correction' : 'Payment',
      description: p.note,
      deltaAmount: -p.amount,
    });
  }

  for (const pr of promiseRows) {
    events.push({
      id: pr.id,
      sortKey: pr.created_at,
      dateLabel: formatShortDate(pr.created_at),
      kind: 'Promise',
      description: `${pr.note} (${formatShortDate(pr.due_date)})${pr.status === 'done' ? ' · Settled' : ''}`,
      status: pr.status,
    });
  }

  events.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  let running = 0;
  const withBalance: TimelineEntryView[] = events.map((ev) => {
    if (typeof ev.deltaAmount === 'number') {
      running = Math.max(0, running + ev.deltaAmount);
    }
    return {
      ...ev,
      balanceAfter: running,
    };
  });

  withBalance.reverse();

  return {
    customer,
    lastOrder: getLastOrder(shopId, customerId),
    openPromises: getOpenPromises(shopId, customerId),
    timeline: withBalance,
  };
}

export function createOrder(
  shopId: string,
  input: {
    id?: string;
    customerId: string;
    items: LedgerOrderItem[];
    summary: string;
    total: number;
    paidNow?: number;
    deliveryDate: string;
    delivered?: boolean;
    rawMessage?: string;
    createdAt?: string;
    promise?: { amount: number; dueDate: string; note?: string } | null;
  }
): { order: OrderRecord; newDue: number } {
  const db = getDb();
  const id = input.id || `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const createdAt = input.createdAt || new Date().toISOString();
  const total = Math.max(
    0,
    Math.round(
      input.total || input.items.reduce((s, i) => s + Math.round(i.qty * i.unitPrice), 0)
    )
  );
  const paidNow = Math.max(0, Math.min(total, Math.round(input.paidNow ?? 0)));
  const creditAmount = Math.max(0, total - paidNow);
  const status: 'confirmed' | 'delivered' = input.delivered ? 'delivered' : 'confirmed';

  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT OR IGNORE INTO orders (id, shop_id, customer_id, items_json, summary, total, paid_now, credit_amount, delivery_date, delivered, status, raw_message, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        shopId,
        input.customerId,
        JSON.stringify(input.items),
        input.summary,
        total,
        paidNow,
        creditAmount,
        input.deliveryDate,
        input.delivered ? 1 : 0,
        status,
        input.rawMessage ?? '',
        createdAt
      );

    if (info.changes > 0) {
      const insertItem = db.prepare(
        `INSERT OR IGNORE INTO order_items (id, shop_id, order_id, name, qty, unit, unit_price, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      input.items.forEach((item, idx) => {
        const lineTotal = Math.round(item.qty * item.unitPrice);
        insertItem.run(
          `${id}-item-${idx}`,
          shopId,
          id,
          item.name,
          item.qty,
          item.unit,
          Math.round(item.unitPrice),
          lineTotal
        );
      });

      if (paidNow > 0) {
        db.prepare(
          `INSERT OR IGNORE INTO payments (id, shop_id, customer_id, order_id, amount, kind, note, created_at)
           VALUES (?, ?, ?, ?, ?, 'payment', ?, ?)`
        ).run(
          `pay-${id}`,
          shopId,
          input.customerId,
          id,
          paidNow,
          'Paid at order time',
          createdAt
        );
      }

      if (input.promise && input.promise.amount > 0 && input.promise.dueDate) {
        db.prepare(
          `INSERT OR IGNORE INTO promises (id, shop_id, customer_id, amount, due_date, note, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`
        ).run(
          `prm-${id}`,
          shopId,
          input.customerId,
          Math.round(input.promise.amount),
          input.promise.dueDate,
          input.promise.note || `Will pay ₹${Math.round(input.promise.amount)}`,
          createdAt
        );
      }
    }
  });

  tx();

  const newDue = computeCustomerDue(shopId, input.customerId);
  return {
    order: {
      id,
      shopId,
      customerId: input.customerId,
      items: input.items,
      summary: input.summary,
      total,
      paidNow,
      creditAmount,
      deliveryDate: input.deliveryDate,
      delivered: Boolean(input.delivered),
      status,
      rawMessage: input.rawMessage ?? '',
      createdAt,
    },
    newDue,
  };
}

export function recordPayment(
  shopId: string,
  input: {
    id?: string;
    customerId: string;
    orderId?: string | null;
    amount: number;
    kind?: 'payment' | 'correction';
    note?: string;
    createdAt?: string;
  }
): { payment: PaymentRecord; newDue: number; promisesClosed: number } {
  const db = getDb();
  const id = input.id || `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const kind: 'payment' | 'correction' = input.kind === 'correction' ? 'correction' : 'payment';
  const amount =
    kind === 'correction' ? Math.round(input.amount) : Math.max(1, Math.round(input.amount));
  const note =
    input.note?.trim() ||
    (kind === 'correction' ? 'Ledger balance correction' : 'Paid via UPI / GPay');
  const createdAt = input.createdAt || new Date().toISOString();

  let promisesClosed = 0;

  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT OR IGNORE INTO payments (id, shop_id, customer_id, order_id, amount, kind, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, shopId, input.customerId, input.orderId ?? null, amount, kind, note, createdAt);

    if (info.changes > 0 && amount > 0) {
      const newDueAfter = computeCustomerDue(shopId, input.customerId);
      const open = getOpenPromises(shopId, input.customerId);
      let budget = amount;

      for (const pr of open) {
        if (newDueAfter === 0 || budget >= pr.amount) {
          db.prepare(`UPDATE promises SET status = 'done' WHERE id = ? AND shop_id = ?`).run(
            pr.id,
            shopId
          );
          budget = Math.max(0, budget - pr.amount);
          promisesClosed++;
        }
      }
    }
  });

  tx();

  return {
    payment: {
      id,
      shopId,
      customerId: input.customerId,
      orderId: input.orderId ?? null,
      amount,
      kind,
      note,
      createdAt,
    },
    newDue: computeCustomerDue(shopId, input.customerId),
    promisesClosed,
  };
}

export function toggleOrderDelivered(shopId: string, orderId: string): boolean {
  const db = getDb();
  const row = db
    .prepare(`SELECT delivered FROM orders WHERE id = ? AND shop_id = ?`)
    .get(orderId, shopId) as { delivered: number } | undefined;
  if (!row) return false;
  const next = row.delivered ? 0 : 1;
  const status = next ? 'delivered' : 'confirmed';
  db.prepare(`UPDATE orders SET delivered = ?, status = ? WHERE id = ? AND shop_id = ?`).run(
    next,
    status,
    orderId,
    shopId
  );
  return Boolean(next);
}

export function getDailyDeliveries(shopId: string): DailyDeliveryView[] {
  const db = getDb();
  const today = todayIsoDate();
  const rows = db
    .prepare(
      `SELECT o.*, c.name AS customer_name
       FROM orders o
       JOIN customers c ON c.id = o.customer_id AND c.shop_id = o.shop_id
       WHERE o.shop_id = ? AND o.delivery_date <= ?
       ORDER BY o.delivered ASC, o.created_at DESC`
    )
    .all(shopId, today) as Array<{
    id: string;
    customer_id: string;
    customer_name: string;
    summary: string;
    total: number;
    delivery_date: string;
    delivered: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    customerId: r.customer_id,
    customerName: r.customer_name,
    itemsSummary: r.summary,
    total: r.total,
    deliveryDate: r.delivery_date,
    delivered: Boolean(r.delivered),
  }));
}

export function getCollections(shopId: string): CollectionItemView[] {
  const customers = listCustomers(shopId).filter((c) => c.due > 0);
  customers.sort((a, b) => {
    if (b.overdueDays !== a.overdueDays) return b.overdueDays - a.overdueDays;
    return b.due - a.due;
  });

  return customers.map((c) => ({
    customerId: c.id,
    customerName: c.name,
    address: c.address,
    due: c.due,
    promisedDate: c.promisedDate,
    overdueDays: c.overdueDays,
    subtitle: c.promisedDate ? `Promised ${formatShortDate(c.promisedDate)}` : c.address,
  }));
}

export function deleteCustomer(shopId: string, customerId: string): void {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM promises WHERE shop_id = ? AND customer_id = ?`).run(
      shopId,
      customerId
    );
    db.prepare(`DELETE FROM payments WHERE shop_id = ? AND customer_id = ?`).run(
      shopId,
      customerId
    );
    db.prepare(`DELETE FROM order_items WHERE shop_id = ? AND order_id IN (SELECT id FROM orders WHERE shop_id = ? AND customer_id = ?)`).run(
      shopId,
      shopId,
      customerId
    );
    db.prepare(`DELETE FROM orders WHERE shop_id = ? AND customer_id = ?`).run(
      shopId,
      customerId
    );
    db.prepare(`DELETE FROM customers WHERE shop_id = ? AND id = ?`).run(
      shopId,
      customerId
    );
  });
  tx();
}

export function clearShopData(shopId: string): string[] {
  const db = getDb();
  const ids = (
    db.prepare(`SELECT id FROM customers WHERE shop_id = ?`).all(shopId) as Array<{
      id: string;
    }>
  ).map((r) => r.id);

  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM promises WHERE shop_id = ?`).run(shopId);
    db.prepare(`DELETE FROM payments WHERE shop_id = ?`).run(shopId);
    db.prepare(`DELETE FROM order_items WHERE shop_id = ?`).run(shopId);
    db.prepare(`DELETE FROM orders WHERE shop_id = ?`).run(shopId);
    db.prepare(`DELETE FROM customers WHERE shop_id = ?`).run(shopId);
  });
  tx();
  return ids;
}

export function hasAnyCustomers(shopId: string): boolean {
  const db = getDb();
  const row = db
    .prepare(`SELECT COUNT(*) AS cnt FROM customers WHERE shop_id = ?`)
    .get(shopId) as { cnt: number };
  return (row?.cnt ?? 0) > 0;
}
