import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  closeDb,
  computeCustomerTotals,
  createOrder,
  ensureCustomer,
  ensureShop,
  findCustomerByQuery,
  getCustomerLedger,
  getOrderItems,
  getShopByOwnerWhatsapp,
  listCustomers,
  recordPayment,
  setDbPath,
} from '../server/ledger.ts';

function runLedgerTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'khata-ledger-test-'));
  const dbPath = path.join(tmpDir, 'test.db');

  try {
    setDbPath(dbPath);

    // 1. Opaque shop IDs & owner_whatsapp lookup
    const shopA = ensureShop({
      id: 'shop_a1b2c3',
      name: 'Sharma Store',
      ownerWhatsapp: '+91 98300 10001',
    });
    const shopB = ensureShop({
      id: 'shop_d4e5f6',
      name: 'Sen Kirana',
      ownerWhatsapp: '+91 98300 20002',
    });
    assert.equal(getShopByOwnerWhatsapp('+91 98300 10001')?.id, shopA.id);
    assert.equal(getShopByOwnerWhatsapp('+91 98300 20002')?.id, shopB.id);

    // 2. Per-shop isolation for identical customer IDs
    const rameshA = ensureCustomer(shopA.id, {
      id: 'ramesh_das',
      name: 'Ramesh Das',
      nickname: 'Ramesh-da',
      address: 'Bagbazar, Kolkata',
    });
    const rameshB = ensureCustomer(shopB.id, {
      id: 'ramesh_das',
      name: 'Ramesh Das',
      nickname: 'Ramesh',
      address: 'Ballygunge, Kolkata',
    });

    assert.equal(findCustomerByQuery(shopA.id, 'usual order for Ramesh-da')?.id, rameshA.id);

    // 3. Order + order_items + paidNow partial payment + promise
    const orderRes = createOrder(shopA.id, {
      id: 'ord-test-1',
      customerId: rameshA.id,
      items: [
        { name: 'Mustard oil', qty: 1, unit: 'L', unitPrice: 175 },
        { name: 'Gobindobhog rice', qty: 2, unit: 'kg', unitPrice: 110 },
        { name: 'Refined sugar', qty: 1, unit: 'kg', unitPrice: 48 },
      ],
      summary: '1 L Mustard oil, 2 kg Gobindobhog rice, 1 kg Refined sugar',
      total: 443,
      paidNow: 200,
      deliveryDate: '2026-12-20',
      delivered: true,
      promise: { amount: 243, dueDate: '2026-12-22', note: 'Will pay Sunday' },
    });

    assert.equal(orderRes.order.paidNow, 200);
    assert.equal(orderRes.order.creditAmount, 243);
    assert.equal(orderRes.newDue, 243);
    assert.equal(getOrderItems(shopA.id, 'ord-test-1').length, 3);

    // Ensure Shop B is completely isolated from Shop A
    assert.equal(computeCustomerTotals(shopB.id, rameshB.id).due, 0);
    assert.equal(listCustomers(shopB.id).length, 1);
    assert.equal(listCustomers(shopB.id)[0].totalCredit, 0);

    // 4. Correction increases due (-50) then payment settles due and closes promise
    const corr = recordPayment(shopA.id, {
      customerId: rameshA.id,
      amount: -50,
      kind: 'correction',
      note: 'Missed spice packet',
    });
    assert.equal(corr.newDue, 293);

    const ledgerBeforeClose = getCustomerLedger(shopA.id, rameshA.id);
    assert.ok(ledgerBeforeClose?.timeline.some((t) => t.kind === 'Correction'));

    // 5. Close & reopen SQLite DB to verify cross-session persistence
    closeDb();
    setDbPath(dbPath);

    const afterReopenTotals = computeCustomerTotals(shopA.id, rameshA.id);
    assert.equal(afterReopenTotals.totalCredit, 443);
    assert.equal(afterReopenTotals.totalPaid, 150); // 200 paidNow - 50 upward correction
    assert.equal(afterReopenTotals.due, 293);

    const settle = recordPayment(shopA.id, {
      customerId: rameshA.id,
      amount: 293,
      kind: 'payment',
      note: 'Full settlement via UPI',
    });
    assert.equal(settle.newDue, 0);
    assert.equal(settle.promisesClosed, 1);

    console.log('PASS: all ledger math, shop isolation, correction, and reopen persistence checks passed.');
  } finally {
    closeDb();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runLedgerTests();
