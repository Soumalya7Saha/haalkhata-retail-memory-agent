import {
  clearShopData,
  computeCustomerDue,
  createOrder,
  ensureCustomer,
  ensureShop,
  hasAnyCustomers,
  recordPayment,
  setCustomerDuesMemoryId,
  todayIsoDate,
} from './ledger.ts';
import {
  correct,
  findDuesMemoryId,
  forget,
  remember,
} from './memory.ts';

function offsetIsoDate(daysDelta: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysDelta);
  return d.toISOString().slice(0, 10);
}

let activeSeedPromise: Promise<{ seededCustomers: string[] }> | null = null;

export async function seedDemoShop(
  shopId: string,
  options: { reset?: boolean; shopName?: string; ownerWhatsapp?: string } = {}
): Promise<{ seededCustomers: string[] }> {
  if (activeSeedPromise) {
    return activeSeedPromise;
  }
  activeSeedPromise = runSeedDemoShop(shopId, options).finally(() => {
    activeSeedPromise = null;
  });
  return activeSeedPromise;
}

async function runSeedDemoShop(
  shopId: string,
  options: { reset?: boolean; shopName?: string; ownerWhatsapp?: string } = {}
): Promise<{ seededCustomers: string[] }> {
  ensureShop({
    id: shopId,
    name: options.shopName || 'Sharma Store',
    ownerWhatsapp: options.ownerWhatsapp || process.env.OWNER_WHATSAPP?.trim() || '+91 98300 00001',
  });

  if (!options.reset && hasAnyCustomers(shopId)) {
    return { seededCustomers: [] };
  }

  if (options.reset) {
    const existingIds = clearShopData(shopId);
    for (const cid of existingIds) {
      await forget(shopId, cid).catch((err) => {
        console.warn(`[Seed] forget(${cid}) skipped:`, err instanceof Error ? err.message : err);
      });
    }
  }

  const today = todayIsoDate();
  const fiveDaysAgo = offsetIsoDate(-5);
  const fourDaysAgo = offsetIsoDate(-4);
  const threeDaysAgo = offsetIsoDate(-3);
  const twoDaysAgo = offsetIsoDate(-2);
  const yesterday = offsetIsoDate(-1);

  // 1. Ramesh Das — regular customer with nickname "Ramesh-da" for "usual order for Ramesh" demo
  const ramesh = ensureCustomer(shopId, {
    id: 'ramesh_das',
    name: 'Ramesh Das',
    nickname: 'Ramesh-da',
    address: '5/1 Bagbazar St, Kolkata',
    phone: '+91 98302 66778',
  });

  createOrder(shopId, {
    id: 'ord-seed-ramesh-1',
    customerId: ramesh.id,
    items: [
      { name: 'Mustard oil', qty: 1, unit: 'L', unitPrice: 175 },
      { name: 'Gobindobhog rice', qty: 2, unit: 'kg', unitPrice: 110 },
      { name: 'Refined sugar', qty: 1, unit: 'kg', unitPrice: 48 },
    ],
    summary: '1 L Mustard oil, 2 kg Gobindobhog rice, 1 kg Refined sugar',
    total: 443,
    paidNow: 200,
    deliveryDate: fiveDaysAgo,
    delivered: true,
    rawMessage: '1 litre tel, 2 kg chal, 1 kg chini — 200 taka dilam, baki thak',
    createdAt: `${fiveDaysAgo}T10:15:00Z`,
    promise: {
      amount: 243,
      dueDate: yesterday,
      note: 'Promised remaining ₹243 next visit',
    },
  });

  const rameshDue = computeCustomerDue(shopId, ramesh.id);

  // 2. Rina Das — ordered ₹905, paid ₹455 via UPI, ₹450 due (overdue 2 days)
  const rina = ensureCustomer(shopId, {
    id: 'rina_das',
    name: 'Rina Das',
    nickname: 'Rina-di',
    address: '14B Raja Nabakrishna St, Shyambazar',
    phone: '+91 98300 11223',
  });

  createOrder(shopId, {
    id: 'ord-seed-rina-1',
    customerId: rina.id,
    items: [
      { name: 'Gobindobhog rice', qty: 5, unit: 'kg', unitPrice: 110 },
      { name: 'Mustard oil', qty: 1, unit: 'L', unitPrice: 175 },
      { name: 'Masoor dal', qty: 1.5, unit: 'kg', unitPrice: 120 },
    ],
    summary: '5 kg Gobindobhog rice, 1 L Mustard oil, 1.5 kg Masoor dal',
    total: 905,
    paidNow: 0,
    deliveryDate: fourDaysAgo,
    delivered: true,
    rawMessage: '5 kg gobindobhog rice, 1 L mustard oil, 1.5 kg masoor dal',
    createdAt: `${fourDaysAgo}T09:30:00Z`,
    promise: {
      amount: 450,
      dueDate: twoDaysAgo,
      note: 'Promised to pay remaining ₹450',
    },
  });

  recordPayment(shopId, {
    id: 'pay-seed-rina-1',
    customerId: rina.id,
    orderId: 'ord-seed-rina-1',
    amount: 455,
    kind: 'payment',
    note: 'Paid via UPI at delivery',
    createdAt: `${fourDaysAgo}T11:15:00Z`,
  });

  const rinaDue = computeCustomerDue(shopId, rina.id);

  // 3. Suman Roy — today's delivery, settled via GPay
  const suman = ensureCustomer(shopId, {
    id: 'suman_roy',
    name: 'Suman Roy',
    nickname: 'Suman-da',
    address: '8/2 Hatibagan Lane, Kolkata',
    phone: '+91 98311 44556',
  });

  createOrder(shopId, {
    id: 'ord-seed-suman-1',
    customerId: suman.id,
    items: [
      { name: 'Aashirvaad atta', qty: 5, unit: 'kg', unitPrice: 55 },
      { name: 'Tata salt', qty: 1, unit: 'kg', unitPrice: 28 },
      { name: 'Darjeeling tea', qty: 0.5, unit: 'kg', unitPrice: 420 },
    ],
    summary: '5 kg Aashirvaad atta, 1 kg Tata salt, 0.5 kg Darjeeling tea',
    total: 513,
    paidNow: 0,
    deliveryDate: today,
    delivered: false,
    rawMessage: '5 kg atta, 1 kg tata salt, 500 g darjeeling tea',
    createdAt: `${today}T08:45:00Z`,
  });

  recordPayment(shopId, {
    id: 'pay-seed-suman-1',
    customerId: suman.id,
    orderId: 'ord-seed-suman-1',
    amount: 513,
    kind: 'payment',
    note: 'Paid full via GPay',
    createdAt: `${today}T08:55:00Z`,
  });

  const sumanDue = computeCustomerDue(shopId, suman.id);

  // 4. Mala Ghosh — home kitchen with ₹1,900 due (overdue 1 day) & today's delivery
  const mala = ensureCustomer(shopId, {
    id: 'mala_ghosh',
    name: 'Mala Ghosh',
    nickname: 'Mala-di',
    address: '22 Sovabazar St · Home Kitchen',
    phone: '+91 98304 77889',
  });

  createOrder(shopId, {
    id: 'ord-seed-mala-1',
    customerId: mala.id,
    items: [
      { name: 'Gobindobhog rice', qty: 10, unit: 'kg', unitPrice: 110 },
      { name: 'Mustard oil', qty: 2, unit: 'L', unitPrice: 175 },
    ],
    summary: '10 kg Gobindobhog rice, 2 L Mustard oil',
    total: 1450,
    paidNow: 0,
    deliveryDate: threeDaysAgo,
    delivered: true,
    rawMessage: '10 kg rice, 2 L mustard oil for tiffin batch',
    createdAt: `${threeDaysAgo}T10:00:00Z`,
    promise: {
      amount: 1900,
      dueDate: yesterday,
      note: 'Weekly home kitchen settlement',
    },
  });

  recordPayment(shopId, {
    id: 'pay-seed-mala-1',
    customerId: mala.id,
    orderId: 'ord-seed-mala-1',
    amount: 445,
    kind: 'payment',
    note: 'Cash advance at counter',
    createdAt: `${threeDaysAgo}T10:30:00Z`,
  });

  createOrder(shopId, {
    id: 'ord-seed-mala-2',
    customerId: mala.id,
    items: [
      { name: 'Jyoti potatoes', qty: 10, unit: 'kg', unitPrice: 32 },
      { name: 'Red onions', qty: 5, unit: 'kg', unitPrice: 45 },
      { name: 'Mustard oil', qty: 2, unit: 'L', unitPrice: 175 },
    ],
    summary: '10 kg Jyoti potatoes, 5 kg Red onions, 2 L Mustard oil',
    total: 895,
    paidNow: 0,
    deliveryDate: today,
    delivered: false,
    rawMessage: '10 kg potatoes, 5 kg onions, 2 L mustard oil',
    createdAt: `${today}T07:50:00Z`,
  });

  const malaDue = computeCustomerDue(shopId, mala.id);

  // Sync isolated memories per customer through server/memory.ts
  const syncMemories = async () => {
    // Ramesh Das
    await remember(
      shopId,
      ramesh.id,
      `[${fiveDaysAgo}] Customer message (Ramesh-da): "1 litre tel, 2 kg chal, 1 kg chini — 200 taka dilam, baki thak"`,
      { title: 'WhatsApp message', saidAt: fiveDaysAgo }
    );
    await remember(
      shopId,
      ramesh.id,
      `[${fiveDaysAgo}] Usual order confirmed: 1 L Mustard oil, 2 kg Gobindobhog rice, 1 kg Refined sugar. Total ₹443. Paid ₹200 at counter, ₹243 kept on baki.`,
      { title: 'Confirmed order', saidAt: fiveDaysAgo }
    );
    await remember(
      shopId,
      ramesh.id,
      'Known as Ramesh-da from Bagbazar St. Often asks for his usual order in Banglish and settles remaining baki on Sunday evening.',
      { title: 'Customer profile' }
    );
    const rameshDueRes = await correct(
      shopId,
      ramesh.id,
      null,
      `Current dues for Ramesh Das: ₹${rameshDue} pending.`
    );
    const rameshMemId = rameshDueRes.memoryId ?? (await findDuesMemoryId(shopId, ramesh.id));
    if (rameshMemId) setCustomerDuesMemoryId(shopId, ramesh.id, rameshMemId);

    // Rina Das
    await remember(
      shopId,
      rina.id,
      `[${fourDaysAgo}] Customer message: "5 kg gobindobhog rice, 1 L mustard oil, 1.5 kg masoor dal"`,
      { title: 'WhatsApp message', saidAt: fourDaysAgo }
    );
    await remember(
      shopId,
      rina.id,
      `[${fourDaysAgo}] Order confirmed: 5 kg Gobindobhog rice, 1 L Mustard oil, 1.5 kg Masoor dal. Total ₹905. Paid ₹455 via UPI.`,
      { title: 'Confirmed order', saidAt: fourDaysAgo }
    );
    await remember(
      shopId,
      rina.id,
      `[${fourDaysAgo}] Payment promise: Rina promised to pay remaining ₹450 by ${twoDaysAgo}.`,
      { title: 'Payment promise', saidAt: fourDaysAgo }
    );
    await remember(
      shopId,
      rina.id,
      'Prefers morning delivery before 11 AM at 14B Raja Nabakrishna St, Shyambazar.',
      { title: 'Delivery preference' }
    );
    const rinaDueRes = await correct(
      shopId,
      rina.id,
      null,
      `Current dues for Rina Das: ₹${rinaDue} pending.`
    );
    const rinaMemId = rinaDueRes.memoryId ?? (await findDuesMemoryId(shopId, rina.id));
    if (rinaMemId) setCustomerDuesMemoryId(shopId, rina.id, rinaMemId);

    // Suman Roy
    await remember(
      shopId,
      suman.id,
      `[${today}] Customer message: "5 kg atta, 1 kg tata salt, 500 g darjeeling tea"`,
      { title: 'WhatsApp message', saidAt: today }
    );
    await remember(
      shopId,
      suman.id,
      `[${today}] Order confirmed: 5 kg Aashirvaad atta, 1 kg Tata salt, 0.5 kg Darjeeling tea (₹513). Paid ₹513 via GPay.`,
      { title: 'Confirmed order', saidAt: today }
    );
    await remember(
      shopId,
      suman.id,
      'Always prefers Darjeeling loose leaf tea (500 g pack) and pays via GPay immediately.',
      { title: 'Customer preference' }
    );
    const sumanDueRes = await correct(
      shopId,
      suman.id,
      null,
      `Current dues for Suman Roy: ₹${sumanDue} pending.`
    );
    const sumanMemId = sumanDueRes.memoryId ?? (await findDuesMemoryId(shopId, suman.id));
    if (sumanMemId) setCustomerDuesMemoryId(shopId, suman.id, sumanMemId);

    // Mala Ghosh
    await remember(
      shopId,
      mala.id,
      'Runs tiffin home kitchen at 22 Sovabazar St; orders bulk potatoes, onions, and mustard oil.',
      { title: 'Customer profile' }
    );
    await remember(
      shopId,
      mala.id,
      `[${today}] Order confirmed: 10 kg Jyoti potatoes, 5 kg Red onions, 2 L Mustard oil (₹895).`,
      { title: 'Confirmed order', saidAt: today }
    );
    const malaDueRes = await correct(
      shopId,
      mala.id,
      null,
      `Current dues for Mala Ghosh: ₹${malaDue} pending.`
    );
    const malaMemId = malaDueRes.memoryId ?? (await findDuesMemoryId(shopId, mala.id));
    if (malaMemId) setCustomerDuesMemoryId(shopId, mala.id, malaMemId);
  };

  await syncMemories().catch((err) => {
    console.warn('[Seed] Memory sync warning:', err instanceof Error ? err.message : err);
  });

  return { seededCustomers: [ramesh.id, rina.id, suman.id, mala.id] };
}
