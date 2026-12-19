import assert from 'node:assert/strict';
import { parseOrderDeterministically } from '../server/ai.ts';

function runParserTests() {
  // 1. Banglish credit order: "2 kg chini, baki thak"
  const creditOrder = parseOrderDeterministically({
    message: '2 kg chini, baki thak',
  });
  assert.equal(creditOrder.parserMode, 'rule-based');
  assert.equal(creditOrder.isCredit, true);
  assert.equal(creditOrder.paidNow, null);
  assert.equal(creditOrder.items.length, 1);
  assert.equal(creditOrder.items[0].name, 'Refined sugar');
  assert.equal(creditOrder.items[0].qty, 2);
  assert.equal(creditOrder.items[0].unit, 'kg');

  // 2. Banglish with customer name & partial payment: "Ramesh ke 1 litre tel dio, 100 taka dilo"
  const partialOrder = parseOrderDeterministically({
    message: 'Ramesh ke 1 litre tel dio, 100 taka dilo',
  });
  assert.equal(partialOrder.customerNameHint, 'Ramesh');
  assert.equal(partialOrder.paidNow, 100);
  assert.equal(partialOrder.items.length, 1);
  assert.equal(partialOrder.items[0].name, 'Mustard oil');
  assert.equal(partialOrder.items[0].qty, 1);
  assert.equal(partialOrder.items[0].unit, 'L');

  // 3. "usual order for Ramesh" referencing previous order
  const lastItems = [
    { name: 'Mustard oil', qty: 1, unit: 'L', unitPrice: 175 },
    { name: 'Gobindobhog rice', qty: 2, unit: 'kg', unitPrice: 110 },
    { name: 'Refined sugar', qty: 1, unit: 'kg', unitPrice: 48 },
  ];
  const usual = parseOrderDeterministically({
    message: 'usual order for Ramesh',
    lastOrderItems: lastItems,
    lastOrderDate: 'Mon 14 Dec',
  });
  assert.equal(usual.customerNameHint, 'Ramesh');
  assert.equal(usual.items.length, 3);
  assert.ok(usual.note.includes('Mon 14 Dec'));

  // 4. Repeat + removal + replacement + addition + duplicate merge
  const modified = parseOrderDeterministically({
    message: 'same as last time, no sugar, make rice 10 kg, plus 2 kg atta and 1 kg atta',
    lastOrderItems: lastItems,
    lastOrderDate: 'Mon 14 Dec',
  });
  const sugar = modified.items.find((i) => i.name === 'Refined sugar');
  const rice = modified.items.find((i) => i.name === 'Gobindobhog rice');
  const atta = modified.items.find((i) => i.name === 'Aashirvaad atta');
  assert.equal(sugar, undefined, 'Expected sugar to be removed');
  assert.equal(rice?.qty, 10, 'Expected rice to be updated to 10 kg');
  assert.equal(atta?.qty, 3, 'Expected duplicate atta additions to merge to 3 kg');

  // 5. Bengali script with Bengali digits
  const bengali = parseOrderDeterministically({
    message: 'আগের বারের মতো, সাথে ২ কেজি আটা',
    lastOrderItems: [{ name: 'Gobindobhog rice', qty: 5, unit: 'kg', unitPrice: 110 }],
    lastOrderDate: '14 Dec',
  });
  assert.equal(bengali.items.length, 2);
  const bnAtta = bengali.items.find((i) => i.name === 'Aashirvaad atta');
  assert.equal(bnAtta?.qty, 2);
  assert.equal(bnAtta?.unit, 'kg');

  // 6. Pure greeting should not invent items
  const empty = parseOrderDeterministically({ message: 'hello dada kemon achen?' });
  assert.equal(empty.items.length, 0);
  assert.ok(empty.cannotOrderReason);

  console.log('PASS: all 6 Banglish/Bengali/English order parser checks passed.');
}

runParserTests();
