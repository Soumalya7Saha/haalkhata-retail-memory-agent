import { useEffect, useState } from 'react';
import { CustomerSummary, OrderItem } from '../types';

interface OrdersScreenProps {
  customers: CustomerSummary[];
  activeCustomerId: string;
  todayIso: string;
  isDark: boolean;
  onSelectCustomer: (customerId: string) => void;
  onToggleTheme: () => void;
  onOrderConfirmed: (customerId: string) => Promise<void>;
}

const CATALOG_OPTIONS = [
  { name: 'Gobindobhog rice', unit: 'kg', unitPrice: 110 },
  { name: 'Mustard oil', unit: 'L', unitPrice: 175 },
  { name: 'Masoor dal', unit: 'kg', unitPrice: 120 },
  { name: 'Aashirvaad atta', unit: 'kg', unitPrice: 55 },
  { name: 'Tata salt', unit: 'kg', unitPrice: 28 },
  { name: 'Darjeeling tea', unit: 'kg', unitPrice: 420 },
  { name: 'Refined sugar', unit: 'kg', unitPrice: 48 },
  { name: 'Jyoti potatoes', unit: 'kg', unitPrice: 32 },
  { name: 'Red onions', unit: 'kg', unitPrice: 45 },
];

export function OrdersScreen({
  customers,
  activeCustomerId,
  todayIso,
  isDark,
  onSelectCustomer,
  onToggleTheme,
  onOrderConfirmed,
}: OrdersScreenProps) {
  const selectedCustomer = customers.find((c) => c.id === activeCustomerId) ?? customers[0] ?? null;

  const [useCustomCustomer, setUseCustomCustomer] = useState(false);
  const [customCustomerName, setCustomCustomerName] = useState('');
  const [message, setMessage] = useState('same as last time, plus 2 kg atta');
  const [items, setItems] = useState<OrderItem[]>([]);
  const [deliveryDate, setDeliveryDate] = useState(todayIso);
  const [draftNote, setDraftNote] = useState('Ready to read WhatsApp message');
  const [existingDue, setExistingDue] = useState<number>(selectedCustomer?.due ?? 0);
  const [memoryUsed, setMemoryUsed] = useState<string>('');
  const [paymentPromise, setPaymentPromise] = useState<{ amount: number; date: string } | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedBanner, setConfirmedBanner] = useState<string | null>(null);
  const [addItemIdx, setAddItemIdx] = useState(3);

  // Sync customer context & preload last order preview when switching customers
  useEffect(() => {
    setErrorMsg(null);
    setConfirmedBanner(null);
    setPaymentPromise(null);
    if (!useCustomCustomer && selectedCustomer) {
      setExistingDue(selectedCustomer.due);
      void fetch(`/api/customers/${encodeURIComponent(selectedCustomer.id)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((ledger) => {
          if (ledger?.lastOrder?.items) {
            setItems(ledger.lastOrder.items);
            setDraftNote(
              selectedCustomer.lastOrderDate
                ? `Filled from last order on ${selectedCustomer.lastOrderDate}`
                : 'Loaded last order'
            );
          } else {
            setItems([]);
            setDraftNote('No past orders yet');
          }
        })
        .catch(() => {
          setItems([]);
        });

      void fetch(`/api/memory/${encodeURIComponent(selectedCustomer.id)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((mem) => {
          if (mem?.contextText) {
            setMemoryUsed(mem.contextText);
          }
        })
        .catch(() => {
          setMemoryUsed('');
        });
    } else {
      setExistingDue(0);
      setItems([]);
      setMemoryUsed('');
    }
  }, [selectedCustomer?.id, useCustomCustomer]);

  const orderTotal = items.reduce((sum, item) => sum + Math.round(item.qty * item.unitPrice), 0);

  const stepQty = (idx: number, delta: number) => {
    setItems((prev) =>
      prev
        .map((item, i) =>
          i === idx
            ? { ...item, qty: Math.max(0, +(item.qty + delta * 0.5).toFixed(2)) }
            : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const handleAddCatalogItem = () => {
    const cat = CATALOG_OPTIONS[addItemIdx];
    if (!cat) return;
    setItems((prev) => {
      const existingIndex = prev.findIndex(
        (i) => i.name.toLowerCase() === cat.name.toLowerCase() && i.unit.toLowerCase() === cat.unit.toLowerCase()
      );
      if (existingIndex >= 0) {
        return prev.map((item, i) =>
          i === existingIndex ? { ...item, qty: +(item.qty + 1).toFixed(2) } : item
        );
      }
      return [...prev, { ...cat, qty: 1, addedFromMessage: false }];
    });
  };

  const handleDraftFromMessage = async () => {
    const trimmed = message.trim();
    if (!trimmed) {
      setErrorMsg('Please paste or type a customer message.');
      return;
    }
    if (useCustomCustomer && !customCustomerName.trim()) {
      setErrorMsg('Please enter the customer name.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    setConfirmedBanner(null);

    try {
      const res = await fetch('/api/orders/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: useCustomCustomer ? undefined : selectedCustomer?.id,
          customerName: useCustomCustomer ? customCustomerName.trim() : selectedCustomer?.name,
          message: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Couldn't read that message. Try again.");
      }

      setExistingDue(data.existingDue ?? 0);
      setMemoryUsed(data.memoryUsed || '');
      setPaymentPromise(data.draft?.paymentPromise ?? null);
      if (data.draft?.deliveryDate) {
        setDeliveryDate(data.draft.deliveryDate);
      }
      setDraftNote(data.draft?.note || 'Drafted from message');

      if (Array.isArray(data.draft?.items) && data.draft.items.length > 0) {
        setItems(data.draft.items);
      } else {
        setItems([]);
        setErrorMsg(
          data.draft?.cannotOrderReason || 'No orderable items found in that message.'
        );
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Couldn't read that message. Try again."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirm = async () => {
    const activeItems = items.filter((i) => i.qty > 0);
    if (activeItems.length === 0 || isConfirming) return;

    setIsConfirming(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/orders/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: useCustomCustomer ? undefined : selectedCustomer?.id,
          customerName: useCustomCustomer ? customCustomerName.trim() : selectedCustomer?.name,
          items: activeItems,
          deliveryDate,
          rawMessage: message.trim(),
          paymentPromise,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not confirm order.');
      }
      setConfirmedBanner(
        `Order confirmed (₹${orderTotal.toLocaleString('en-IN')}) and saved to ledger & memory.`
      );
      setUseCustomCustomer(false);
      setCustomCustomerName('');
      await onOrderConfirmed(data.customerId);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to confirm order.');
    } finally {
      setIsConfirming(false);
    }
  };

  const handleDiscard = () => {
    setItems([]);
    setPaymentPromise(null);
    setConfirmedBanner(null);
    setErrorMsg(null);
  };

  const activeName = useCustomCustomer
    ? customCustomerName.trim() || 'New customer'
    : selectedCustomer?.name || 'Customer';

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-100">
            Orders · {activeName}
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            New order
          </h1>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="glass rounded-full w-11 h-11 shrink-0 flex items-center justify-center text-sm font-bold text-slate-900 dark:text-white active:scale-95 transition"
        >
          {isDark ? '☀' : '☾'}
        </button>
      </header>

      {/* Customer picker */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {customers.map((c) => {
          const active = !useCustomCustomer && c.id === selectedCustomer?.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setUseCustomCustomer(false);
                onSelectCustomer(c.id);
              }}
              className={`min-h-[40px] rounded-full px-4 py-1.5 text-xs whitespace-nowrap transition active:scale-95 ${
                active
                  ? 'glass-nav-active font-bold text-emerald-950 dark:text-white'
                  : 'glass font-semibold text-slate-700 dark:text-slate-100'
              }`}
            >
              {c.name}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setUseCustomCustomer(true)}
          className={`min-h-[40px] rounded-full px-4 py-1.5 text-xs whitespace-nowrap transition active:scale-95 ${
            useCustomCustomer
              ? 'glass-nav-active font-bold text-emerald-950 dark:text-white'
              : 'glass font-semibold text-slate-700 dark:text-slate-100'
          }`}
        >
          + New customer
        </button>
      </div>

      {useCustomCustomer && (
        <input
          type="text"
          value={customCustomerName}
          onChange={(e) => setCustomCustomerName(e.target.value)}
          placeholder="Customer name (e.g. Ananya Chatterjee)"
          aria-label="New customer name"
          className="w-full glass rounded-full px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-white/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left column: WhatsApp message input + memory used */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass glass-card rounded-tl-lg p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-100">
              <span className="font-bold">{activeName} · WhatsApp</span>
              <span>Paste message</span>
            </div>

            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Paste customer message (English, Hinglish, or বাংলা)…"
              aria-label="Customer WhatsApp message"
              className="w-full rounded-2xl bg-white/55 dark:bg-black/25 border border-slate-300/80 dark:border-white/25 px-3 py-2.5 text-base font-semibold text-slate-900 dark:text-white leading-snug focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            />

            <div className="flex flex-wrap gap-1.5">
              {[
                'same as last time',
                'same as last week, plus 2 kg atta',
                'make rice 10 kg, no sugar this time',
                'আগের বারের মতো, সাথে ২ কেজি আটা',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setMessage(preset)}
                  className="glass rounded-full px-3 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-100 active:scale-95 transition"
                >
                  “{preset}”
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleDraftFromMessage}
              disabled={isLoading}
              className="glass-green w-full min-h-[44px] rounded-full py-2.5 px-4 text-sm font-bold active:scale-[0.98] transition disabled:opacity-50"
            >
              {isLoading ? 'Reading message…' : 'Draft order from memory'}
            </button>

            {errorMsg && (
              <div className="glass-coral glass-box px-3.5 py-2.5 text-xs font-semibold text-white">
                {errorMsg}
              </div>
            )}
          </div>

          <details className="glass glass-card p-4">
            <summary className="text-sm font-bold text-slate-900 dark:text-white cursor-pointer list-none flex items-center justify-between min-h-[32px]">
              <span>Memory used for {activeName.split(' ')[0]}</span>
              <span className="text-xs text-slate-700 dark:text-slate-100">▾</span>
            </summary>
            <div className="mt-3 text-xs text-slate-700 dark:text-slate-100 leading-relaxed whitespace-pre-line">
              {memoryUsed || 'No memories recalled for this customer yet.'}
            </div>
          </details>
        </div>

        {/* Right column: Draft order card */}
        <div className="lg:col-span-7">
          {isLoading ? (
            <div className="glass glass-card p-8 text-center space-y-2">
              <div className="w-6 h-6 border-2 border-emerald-700/40 dark:border-white/40 border-t-emerald-700 dark:border-t-white rounded-full animate-spin mx-auto" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">Reading message…</p>
            </div>
          ) : (
            <section className="glass glass-card p-4 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Draft order</h2>
                <span className="glass rounded-full px-3 py-1 text-xs font-semibold text-slate-800 dark:text-white">
                  {draftNote}
                </span>
              </div>

              {existingDue > 0 && (
                <div className="glass-coral glass-box px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white tabular-nums">
                    {activeName.split(' ')[0]} has ₹{existingDue.toLocaleString('en-IN')} pending
                  </span>
                  <span className="text-xs font-semibold text-white">Existing khata due</span>
                </div>
              )}

              {paymentPromise && (
                <div className="glass glass-box px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-emerald-200">
                  Promise noted: ₹{paymentPromise.amount.toLocaleString('en-IN')} by {paymentPromise.date}
                </div>
              )}

              {confirmedBanner && (
                <div className="glass-green glass-box px-3.5 py-2.5 text-xs font-bold text-white">
                  ✓ {confirmedBanner}
                </div>
              )}

              {items.length === 0 ? (
                <div className="py-5 text-center">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-100">
                    No items in draft yet. Draft from a WhatsApp message or add an item below.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {items.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className={`flex items-center justify-between py-2 ${
                        idx < items.length - 1
                          ? 'border-b border-slate-300/60 dark:border-white/15'
                          : ''
                      }`}
                    >
                      <div className="pr-2">
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-100 tabular-nums">
                          ₹{item.unitPrice} / {item.unit}
                          {item.addedFromMessage ? ' · Added from message' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => stepQty(idx, -1)}
                          aria-label={`Decrease ${item.name} quantity`}
                          className="glass w-9 h-9 rounded-full text-sm font-bold text-slate-900 dark:text-white active:scale-95 transition"
                        >
                          −
                        </button>
                        <span className="text-sm font-bold w-14 text-center text-slate-900 dark:text-white tabular-nums">
                          {item.qty} {item.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() => stepQty(idx, 1)}
                          aria-label={`Increase ${item.name} quantity`}
                          className="glass w-9 h-9 rounded-full text-sm font-bold text-slate-900 dark:text-white active:scale-95 transition"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <select
                  value={addItemIdx}
                  onChange={(e) => setAddItemIdx(Number(e.target.value))}
                  aria-label="Select item to add"
                  className="glass flex-1 min-h-[40px] rounded-full px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white bg-transparent focus:outline-none"
                >
                  {CATALOG_OPTIONS.map((cat, i) => (
                    <option key={cat.name} value={i} className="text-slate-900 bg-white">
                      {cat.name} (₹{cat.unitPrice}/{cat.unit})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddCatalogItem}
                  className="glass min-h-[40px] rounded-full px-4 py-1.5 text-xs font-bold text-slate-900 dark:text-white active:scale-95 transition whitespace-nowrap"
                >
                  + Add item
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-300/60 dark:border-white/20">
                <div className="glass glass-box p-3">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-100">Total</p>
                  <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                    ₹{orderTotal.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="glass glass-box p-3">
                  <label
                    htmlFor="del-date"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-100"
                  >
                    Delivery date
                  </label>
                  <input
                    id="del-date"
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="bg-transparent text-sm font-bold text-slate-900 dark:text-white w-full mt-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={orderTotal <= 0 || isConfirming}
                  className="glass-green w-full min-h-[48px] py-3 rounded-full text-base font-bold active:scale-[0.98] transition disabled:opacity-50"
                >
                  {isConfirming ? 'Saving order…' : 'Confirm order'}
                </button>
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="w-full min-h-[40px] py-2 rounded-full text-sm font-semibold text-slate-700 dark:text-slate-100 hover:text-slate-950 dark:hover:text-white transition"
                >
                  Discard
                </button>
              </div>
            </section>
          )}
        </div>
      </div>

      <footer className="text-center pt-1 pb-2">
        <p className="text-xs font-medium text-slate-700 dark:text-slate-100">Test data only</p>
      </footer>
    </div>
  );
}
