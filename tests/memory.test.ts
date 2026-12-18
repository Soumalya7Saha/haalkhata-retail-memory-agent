import assert from 'node:assert/strict';
import 'dotenv/config';
import {
  forget,
  isGeniffyConfigured,
  recall,
  remember,
  space_for,
  waitForSource,
} from '../server/memory.ts';

async function runMemorySmokeTest() {
  const testShop = 'sharma_store_test';
  const testCustomer = `smoke_${Date.now()}`;
  const expectedSpace = space_for(testShop, testCustomer);

  assert.equal(expectedSpace, `shop_${testShop}_cust_${testCustomer}`);
  console.log(`Testing space: ${expectedSpace} (mode: ${isGeniffyConfigured() ? 'geniffy' : 'local-fallback'})`);

  const noteText = 'Rina prefers Gobindobhog rice 5 kg and morning delivery before 11 AM.';

  try {
    const saved = await remember(testShop, testCustomer, noteText, {
      title: 'Smoke test note',
    });
    assert.ok(saved.sourceId, 'Expected remember() to return a sourceId');

    const waited = await waitForSource(testShop, testCustomer, saved.sourceId);
    console.log(`Source ${saved.sourceId} status: ${waited.status}`);

    const recalled = await recall(testShop, testCustomer, 'Gobindobhog rice delivery');
    console.log('Briefing received:\n', recalled.briefing);

    const normalized = recalled.briefing.toLowerCase();
    assert.ok(
      normalized.includes('gobindobhog') || normalized.includes('rice') || normalized.includes('11 am'),
      `Expected briefing to mention the saved note, got: ${recalled.briefing}`
    );

    console.log('PASS: briefing recalled the saved note.');
  } finally {
    await forget(testShop, testCustomer);
    console.log(`Cleaned up test space: ${expectedSpace}`);
  }
}

runMemorySmokeTest().catch((err) => {
  console.error('Memory smoke test failed:', err);
  process.exit(1);
});
