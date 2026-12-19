import 'dotenv/config';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { draftOrderFromMessage, getActiveAIProvider } from '../server/ai.ts';
import {
  closeDb,
  computeCustomerDue,
  createOrder,
  ensureCustomer,
  ensureShop,
  findCustomerByQuery,
  getLastOrder,
  setDbPath,
  todayIsoDate,
} from '../server/ledger.ts';
import {
  correct,
  forget,
  isGeniffyConfigured,
  recall,
  remember,
  space_for,
} from '../server/memory.ts';

async function runDemo() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'khata-demo-'));
  const dbPath = path.join(tmpDir, 'demo-khata.db');
  const shopId = 'shop_demo_ps02';
  const customerId = 'ramesh_das';
  const today = todayIsoDate();

  console.log('=== Digital Khata (PS-02) Cross-Session Demo ===');
  console.log(`Memory mode : ${isGeniffyConfigured() ? 'geniffy (live)' : 'local-fallback (no GENIFFY_API_KEY)'}`);
  console.log(`AI parser   : ${getActiveAIProvider()}`);
  console.log(`Space ID    : ${space_for(shopId, customerId)}\n`);

  try {
    // --- SESSION 1: Take Banglish order + partial payment, save to ledger & Geniffy ---
    console.log('[Session 1] Opening shop ledger & taking order...');
    setDbPath(dbPath);
    ensureShop({
      id: shopId,
      name: 'Sharma Store (Demo)',
      ownerWhatsapp: '+91 98300 99999',
    });
    const ramesh = ensureCustomer(shopId, {
      id: customerId,
      name: 'Ramesh Das',
      nickname: 'Ramesh-da',
      address: '5/1 Bagbazar St, Kolkata',
      phone: '+91 98302 66778',
    });

    const msg1 = '1 litre tel, 2 kg chal, 1 kg chini, 200 taka dilo, baki thak';
    console.log(`  WhatsApp in : "${msg1}"`);

    const parsed1 = await draftOrderFromMessage({
      customerName: ramesh.name,
      message: msg1,
      memoryBriefing: (await recall(shopId, ramesh.id, msg1)).briefing,
      ledgerContext: `Customer: ${ramesh.name}\nCurrent unpaid due: ₹0`,
      todayIso: today,
    });

    const total1 = parsed1.items.reduce((s, i) => s + Math.round(i.qty * i.unitPrice), 0);
    const paid1 = parsed1.paidNow ?? 0;

    const { order, newDue } = createOrder(shopId, {
      customerId: ramesh.id,
      items: parsed1.items,
      summary: parsed1.summary,
      total: total1,
      paidNow: paid1,
      deliveryDate: today,
      delivered: true,
      rawMessage: msg1,
    });

    await remember(
      shopId,
      ramesh.id,
      `[${today}] Customer message: "${msg1}"`,
      { title: 'WhatsApp message', saidAt: today }
    );
    await remember(
      shopId,
      ramesh.id,
      `[${today}] Order confirmed: ${order.summary}. Total ₹${order.total}. Paid now ₹${order.paidNow}, baki ₹${order.creditAmount}.`,
      { title: 'Confirmed order', saidAt: today }
    );
    await correct(
      shopId,
      ramesh.id,
      null,
      `Current dues for Ramesh Das: ₹${newDue} pending.`
    );

    console.log(`  Saved order : ${order.summary}`);
    console.log(`  Totals      : ₹${order.total} total | ₹${order.paidNow} paid | ₹${order.creditAmount} baki (due: ₹${newDue})\n`);

    // Close DB to simulate ending the session / restarting the app
    console.log('[Restart] Closing SQLite database to simulate reopening in a new session...\n');
    closeDb();

    // --- SESSION 2: Reopen DB, send "usual order for Ramesh", recall history & dues ---
    console.log('[Session 2] Reopening shop ledger...');
    setDbPath(dbPath);
    const msg2 = 'usual order for Ramesh';
    console.log(`  WhatsApp in : "${msg2}"`);

    const matched = findCustomerByQuery(shopId, msg2);
    if (!matched) {
      throw new Error('Could not resolve Ramesh from message after reopening DB.');
    }

    const recalled = await recall(shopId, matched.id, msg2);
    const dueNow = computeCustomerDue(shopId, matched.id);
    const lastOrder = getLastOrder(shopId, matched.id);

    console.log(`  Matched     : ${matched.name} (${matched.nickname})`);
    console.log(`  Due from DB : ₹${dueNow}`);
    console.log('  Recalled memory before drafting:\n' + recalled.briefing.split('\n').map((l) => `    ${l}`).join('\n'));

    const parsed2 = await draftOrderFromMessage({
      customerName: matched.name,
      message: msg2,
      memoryBriefing: recalled.briefing,
      ledgerContext: `Customer: ${matched.name}\nCurrent unpaid due: ₹${dueNow}\nLast confirmed order: ${lastOrder?.summary ?? 'None'}`,
      todayIso: today,
      lastOrderItems: lastOrder?.items ?? [],
      lastOrderDate: lastOrder?.createdAt.slice(0, 10) ?? null,
    });

    console.log(`  Drafted order (${parsed2.parserMode}): ${parsed2.summary}`);
    console.log('\n=== Demo completed successfully ===');
  } finally {
    await forget(shopId, customerId).catch(() => {});
    closeDb();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runDemo().catch((err) => {
  console.error('Demo failed:', err);
  process.exit(1);
});
