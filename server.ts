import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  draftOrderFromMessage,
  draftReminderMessage,
  isGeminiConfigured,
} from './server/ai.ts';
import {
  computeCustomerDue,
  createOrder,
  deleteCustomer,
  ensureCustomer,
  formatShortDate,
  getCollections,
  getCustomerLedger,
  getDailyDeliveries,
  getLastOrder,
  getOpenPromises,
  listCustomers,
  recordPayment,
  setCustomerDuesMemoryId,
  todayIsoDate,
  toggleOrderDelivered,
  type LedgerOrderItem,
} from './server/ledger.ts';
import {
  context as memoryContext,
  correct as memoryCorrect,
  findDuesMemoryId,
  forget as memoryForget,
  isGeniffyConfigured,
  recall as memoryRecall,
  remember as memoryRemember,
  space_for,
} from './server/memory.ts';
import { seedDemoShop } from './server/seed.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const SHOP_ID = process.env.SHOP_ID?.trim() || 'sharma_store';
const SHOP_DISPLAY_NAME = 'Sharma Store';

function validateNonEmptyString(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function updateCurrentDuesMemory(
  shopId: string,
  customerId: string,
  customerName: string,
  newDue: number
): Promise<void> {
  const ledger = getCustomerLedger(shopId, customerId);
  const existingMemId = ledger?.customer.duesMemoryId ?? null;
  const text = `Current dues for ${customerName}: ₹${newDue} pending (as of ${todayIsoDate()}).`;

  try {
    const result = await memoryCorrect(shopId, customerId, existingMemId, text);
    const resolvedId = result.memoryId ?? (await findDuesMemoryId(shopId, customerId));
    if (resolvedId) {
      setCustomerDuesMemoryId(shopId, customerId, resolvedId);
    }
  } catch (err) {
    console.warn(
      `[Memory] Could not update current dues memory for ${customerId}:`,
      err instanceof Error ? err.message : err
    );
  }
}

async function startServer() {
  // Ensure initial test data is present on fresh start
  try {
    await seedDemoShop(SHOP_ID, { reset: false });
  } catch (err) {
    console.error('[Startup] Initial seed warning:', err instanceof Error ? err.message : err);
  }

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      shopId: SHOP_ID,
      shopName: SHOP_DISPLAY_NAME,
      geniffyConfigured: isGeniffyConfigured(),
      geminiConfigured: isGeminiConfigured(),
      storage: 'sqlite',
    });
  });

  app.get('/api/dashboard', (_req, res) => {
    const today = todayIsoDate();
    const deliveries = getDailyDeliveries(SHOP_ID);
    const collections = getCollections(SHOP_ID);
    const customers = listCustomers(SHOP_ID);
    const totalToCollect = collections.reduce((s, c) => s + c.due, 0);
    const pendingDeliveriesCount = deliveries.filter((d) => !d.delivered).length;

    res.json({
      shopId: SHOP_ID,
      shopName: SHOP_DISPLAY_NAME,
      todayIso: today,
      dateLabel: formatShortDate(today),
      deliveries,
      collections,
      customers,
      totalToCollect,
      pendingDeliveriesCount,
      geniffyConfigured: isGeniffyConfigured(),
      geminiConfigured: isGeminiConfigured(),
    });
  });

  app.get('/api/customers', (_req, res) => {
    res.json({ customers: listCustomers(SHOP_ID) });
  });

  app.get('/api/customers/:id', (req, res) => {
    const customerId = validateNonEmptyString(req.params.id);
    if (!customerId) {
      res.status(400).json({ error: 'Invalid customer id.' });
      return;
    }
    const ledger = getCustomerLedger(SHOP_ID, customerId);
    if (!ledger) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    res.json(ledger);
  });

  app.post('/api/orders/draft', async (req, res) => {
    const message = validateNonEmptyString(req.body?.message);
    if (!message) {
      res.status(400).json({ error: 'Please paste or type a customer message.' });
      return;
    }

    const rawCustomerId = validateNonEmptyString(req.body?.customerId);
    const rawCustomerName = validateNonEmptyString(req.body?.customerName);
    if (!rawCustomerId && !rawCustomerName) {
      res.status(400).json({ error: 'Select a customer or enter a customer name.' });
      return;
    }

    const customer = ensureCustomer(SHOP_ID, {
      id: rawCustomerId ?? undefined,
      name: rawCustomerName || rawCustomerId || 'Customer',
    });

    try {
      // MEMORY RULE 1: Always call recall() BEFORE the AI responds
      const recalled = await memoryRecall(SHOP_ID, customer.id, message);

      // Build authoritative <ledger> block from SQLite
      const due = computeCustomerDue(SHOP_ID, customer.id);
      const lastOrder = getLastOrder(SHOP_ID, customer.id);
      const openPromises = getOpenPromises(SHOP_ID, customer.id);

      const ledgerLines: string[] = [
        `Customer: ${customer.name} (${customer.address})`,
        `Current unpaid due: ₹${due}`,
      ];
      if (lastOrder) {
        ledgerLines.push(
          `Last confirmed order (${lastOrder.createdAt.slice(0, 10)}): ${lastOrder.items
            .map((i) => `${i.qty} ${i.unit} ${i.name} @ ₹${i.unitPrice}/${i.unit}`)
            .join(', ')} (Total ₹${lastOrder.total})`
        );
      } else {
        ledgerLines.push('Last confirmed order: None yet');
      }
      if (openPromises.length > 0) {
        ledgerLines.push(
          `Open promises: ${openPromises
            .map((p) => `₹${p.amount} promised by ${p.dueDate}`)
            .join('; ')}`
        );
      }

      const draft = await draftOrderFromMessage({
        customerName: customer.name,
        message,
        memoryBriefing: recalled.briefing,
        ledgerContext: ledgerLines.join('\n'),
        todayIso: todayIsoDate(),
      });

      res.json({
        customerId: customer.id,
        customerName: customer.name,
        existingDue: due,
        lastOrderDate: lastOrder ? formatShortDate(lastOrder.createdAt) : null,
        spaceId: recalled.spaceId,
        memoryMode: recalled.mode,
        memoryUsed: recalled.briefing,
        draft,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Couldn't read that message. Try again.";
      const status = msg.includes('GEMINI_API_KEY') ? 503 : 500;
      res.status(status).json({
        error: msg.includes('GEMINI_API_KEY')
          ? 'Gemini API key is not configured on the server. Set GEMINI_API_KEY to draft orders from messages, or add items manually below.'
          : "Couldn't read that message. Try again.",
        detail: msg,
      });
    }
  });

  app.post('/api/orders/confirm', async (req, res) => {
    const rawCustomerId = validateNonEmptyString(req.body?.customerId);
    const rawCustomerName = validateNonEmptyString(req.body?.customerName);
    const rawMessage = typeof req.body?.rawMessage === 'string' ? req.body.rawMessage.trim() : '';
    const deliveryDate = validateNonEmptyString(req.body?.deliveryDate) || todayIsoDate();

    if (!rawCustomerId && !rawCustomerName) {
      res.status(400).json({ error: 'Customer is required.' });
      return;
    }

    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const validItems: LedgerOrderItem[] = rawItems
      .filter(
        (i: unknown): i is LedgerOrderItem =>
          Boolean(i) &&
          typeof (i as LedgerOrderItem).name === 'string' &&
          Number((i as LedgerOrderItem).qty) > 0 &&
          Number((i as LedgerOrderItem).unitPrice) >= 0
      )
      .map((i: LedgerOrderItem) => ({
        name: i.name.trim(),
        qty: Number(i.qty),
        unit: (i.unit || 'kg').trim(),
        unitPrice: Math.round(Number(i.unitPrice)),
      }));

    if (validItems.length === 0) {
      res.status(400).json({ error: 'Order must contain at least one item.' });
      return;
    }

    const customer = ensureCustomer(SHOP_ID, {
      id: rawCustomerId ?? undefined,
      name: rawCustomerName || rawCustomerId || 'Customer',
    });

    const computedTotal = validItems.reduce(
      (sum, item) => sum + Math.round(item.qty * item.unitPrice),
      0
    );
    const summary = validItems.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(', ');

    const promiseInput =
      req.body?.paymentPromise &&
      Number(req.body.paymentPromise.amount) > 0 &&
      typeof req.body.paymentPromise.date === 'string'
        ? {
            amount: Math.round(Number(req.body.paymentPromise.amount)),
            dueDate: req.body.paymentPromise.date,
            note: `Promised ₹${Math.round(Number(req.body.paymentPromise.amount))}`,
          }
        : null;

    const { order, newDue } = createOrder(SHOP_ID, {
      customerId: customer.id,
      items: validItems,
      summary,
      total: computedTotal,
      deliveryDate,
      delivered: false,
      rawMessage,
      promise: promiseInput,
    });

    const today = todayIsoDate();

    // MEMORY RULE 2: Save customer's own message with date & owner-confirmed outcomes
    try {
      if (rawMessage) {
        await memoryRemember(
          SHOP_ID,
          customer.id,
          `[${today}] Customer WhatsApp message: "${rawMessage}"`,
          { title: 'WhatsApp message', saidAt: today }
        );
      }
      await memoryRemember(
        SHOP_ID,
        customer.id,
        `[${today}] Order confirmed: ${summary}. Total ₹${computedTotal}. Delivery scheduled for ${deliveryDate}.`,
        { title: 'Confirmed order', saidAt: today }
      );
      if (promiseInput) {
        await memoryRemember(
          SHOP_ID,
          customer.id,
          `[${today}] Payment promise: ${customer.name} promised to pay ₹${promiseInput.amount} by ${promiseInput.dueDate}.`,
          { title: 'Payment promise', saidAt: today }
        );
      }
      // MEMORY RULE 3: Keep ONE current dues memory via correct()
      await updateCurrentDuesMemory(SHOP_ID, customer.id, customer.name, newDue);
    } catch (err) {
      console.warn(
        '[Memory] Order saved to ledger, memory sync warning:',
        err instanceof Error ? err.message : err
      );
    }

    res.json({ order, newDue, customerId: customer.id });
  });

  app.post('/api/payments', async (req, res) => {
    const customerId = validateNonEmptyString(req.body?.customerId);
    const amount = Number(req.body?.amount);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

    if (!customerId) {
      res.status(400).json({ error: 'Customer id is required.' });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Payment amount must be greater than zero.' });
      return;
    }

    const ledger = getCustomerLedger(SHOP_ID, customerId);
    if (!ledger) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const { payment, newDue, promisesClosed } = recordPayment(SHOP_ID, {
      customerId,
      amount,
      note: note || 'Paid via UPI / GPay',
    });

    const today = todayIsoDate();

    // MEMORY RULE 2 & 3: Record payment outcome & correct() current dues
    try {
      await memoryRemember(
        SHOP_ID,
        customerId,
        `[${today}] Payment received: ₹${payment.amount} (${payment.note}).${promisesClosed > 0 ? ' Open promise settled.' : ''}`,
        { title: 'Payment received', saidAt: today }
      );
      await updateCurrentDuesMemory(SHOP_ID, customerId, ledger.customer.name, newDue);
    } catch (err) {
      console.warn(
        '[Memory] Payment saved to ledger, memory sync warning:',
        err instanceof Error ? err.message : err
      );
    }

    res.json({ payment, newDue, promisesClosed });
  });

  app.post('/api/deliveries/:orderId/toggle', (req, res) => {
    const orderId = validateNonEmptyString(req.params.orderId);
    if (!orderId) {
      res.status(400).json({ error: 'Invalid order id.' });
      return;
    }
    const delivered = toggleOrderDelivered(SHOP_ID, orderId);
    res.json({ orderId, delivered });
  });

  app.post('/api/reminders/draft', async (req, res) => {
    const customerId = validateNonEmptyString(req.body?.customerId);
    const lang = req.body?.lang === 'bn' ? 'bn' : 'en';
    if (!customerId) {
      res.status(400).json({ error: 'Customer id is required.' });
      return;
    }

    const ledger = getCustomerLedger(SHOP_ID, customerId);
    if (!ledger) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    let briefing = 'No extra memory notes.';
    try {
      const recalled = await memoryRecall(
        SHOP_ID,
        customerId,
        'payment reminder, promises, and language preference'
      );
      briefing = recalled.briefing;
    } catch {
      // Proceed with fallback briefing
    }

    const result = await draftReminderMessage({
      storeName: SHOP_DISPLAY_NAME,
      customerName: ledger.customer.name,
      dueAmount: ledger.customer.due,
      memoryBriefing: briefing,
      lang,
    });

    res.json({
      customerId,
      dueAmount: ledger.customer.due,
      lang,
      text: result.text,
      usedFallback: result.usedFallback,
    });
  });

  app.get('/api/memory/:customerId', async (req, res) => {
    const customerId = validateNonEmptyString(req.params.customerId);
    if (!customerId) {
      res.status(400).json({ error: 'Customer id is required.' });
      return;
    }

    try {
      const data = await memoryContext(SHOP_ID, customerId);
      res.json(data);
    } catch (err: unknown) {
      res.status(502).json({
        error: 'Unable to load Geniffy memory right now.',
        spaceId: space_for(SHOP_ID, customerId),
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  app.post('/api/memory/:customerId', async (req, res) => {
    const customerId = validateNonEmptyString(req.params.customerId);
    const text = validateNonEmptyString(req.body?.text);
    const title = validateNonEmptyString(req.body?.source) || 'Owner note';

    if (!customerId || !text) {
      res.status(400).json({ error: 'Customer id and memory text are required.' });
      return;
    }

    try {
      const saved = await memoryRemember(SHOP_ID, customerId, text, {
        title,
        saidAt: todayIsoDate(),
      });
      res.json(saved);
    } catch (err: unknown) {
      res.status(502).json({
        error: 'Unable to save memory right now.',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  app.delete('/api/customers/:customerId', async (req, res) => {
    const customerId = validateNonEmptyString(req.params.customerId);
    if (!customerId) {
      res.status(400).json({ error: 'Customer id is required.' });
      return;
    }

    try {
      await memoryForget(SHOP_ID, customerId);
      deleteCustomer(SHOP_ID, customerId);
      res.json({ forgotten: true, customerId });
    } catch (err: unknown) {
      res.status(502).json({
        error: 'Failed to erase customer memory.',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  app.post('/api/demo/seed', async (_req, res) => {
    try {
      const result = await seedDemoShop(SHOP_ID, { reset: true });
      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      res.status(500).json({
        error: 'Failed to seed demo data.',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Digital Khata (${SHOP_ID}) running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
