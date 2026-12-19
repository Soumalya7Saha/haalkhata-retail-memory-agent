import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildLedgerCsv,
  buildLedgerPdf,
  escapeCsvCell,
  safeFilenamePart,
} from '../server/export.ts';
import {
  closeDb,
  createOrder,
  ensureCustomer,
  ensureShop,
  getCustomerLedger,
  recordPayment,
  setDbPath,
} from '../server/ledger.ts';

async function runExportTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'khata-export-test-'));
  const dbPath = path.join(tmpDir, 'export.db');

  try {
    // 1. Filename sanitization & CSV formula injection protection
    assert.equal(safeFilenamePart('../Ramesh Das!'), 'ramesh_das');
    assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
    assert.equal(escapeCsvCell('+91 98300'), "'+91 98300");
    assert.equal(escapeCsvCell('rice, dal'), '"rice, dal"');
    assert.equal(escapeCsvCell(-200, { numeric: true }), '-200');

    // 2. Build ledger with order, partial payment, correction, and Bengali description
    setDbPath(dbPath);
    const shop = ensureShop({
      id: 'shop_export_01',
      name: 'Sharma Store',
      ownerWhatsapp: '+91 98300 55555',
    });
    const ramesh = ensureCustomer(shop.id, {
      id: 'ramesh_das',
      name: 'Ramesh Das',
      nickname: 'Ramesh-da',
      address: '5/1 Bagbazar St, Kolkata',
      phone: '+91 98302 66778',
    });

    createOrder(shop.id, {
      id: 'ord-exp-1',
      customerId: ramesh.id,
      items: [
        { name: 'Mustard oil', qty: 1, unit: 'L', unitPrice: 175 },
        { name: 'Gobindobhog rice', qty: 2, unit: 'kg', unitPrice: 110 },
      ],
      summary: '1 L Mustard oil, 2 kg Gobindobhog rice (চাল)',
      total: 395,
      paidNow: 150,
      deliveryDate: '2026-12-18',
      delivered: true,
      createdAt: '2026-12-18T10:00:00Z',
    });

    recordPayment(shop.id, {
      id: 'pay-exp-corr',
      customerId: ramesh.id,
      amount: -50,
      kind: 'correction',
      note: '=Missed spice packet',
      createdAt: '2026-12-19T09:00:00Z',
    });

    const ledger = getCustomerLedger(shop.id, ramesh.id);
    assert.ok(ledger, 'Expected ledger to exist');

    // 3. Verify CSV statement
    const csv = buildLedgerCsv({
      shop,
      ledger,
      generatedDateIso: '2026-12-19',
    });
    assert.ok(csv.startsWith('\uFEFF'), 'Expected UTF-8 BOM for Excel compatibility');
    assert.ok(csv.includes('Date,Type,Description,Change_INR,Balance_After_INR'));
    assert.ok(csv.includes("'=Missed spice packet"), 'Expected CSV formula injection to be escaped');
    assert.ok(csv.includes('Summary,Total Credit (INR),,,395'));
    assert.ok(csv.includes('Summary,Total Paid (INR),,,100'));
    assert.ok(csv.includes('Summary,Current Due (INR),,,295'));

    // 4. Verify PDF statement buffer
    const pdf = await buildLedgerPdf({
      shop,
      ledger,
      generatedDateIso: '2026-12-19',
    });
    assert.ok(Buffer.isBuffer(pdf));
    assert.ok(pdf.length > 1000, `Expected non-trivial PDF output, got ${pdf.length} bytes`);
    assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-', 'Expected valid PDF header');

    console.log(`PASS: CSV and PDF export checks passed (PDF size: ${pdf.length} bytes).`);
  } finally {
    closeDb();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runExportTests().catch((err) => {
  console.error('Export test failed:', err);
  process.exit(1);
});
