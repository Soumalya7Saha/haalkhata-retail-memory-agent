import { useEffect, useState } from 'react';
import { CustomerLedgerResponse, CustomerSummary } from '../types';

interface CustomersScreenProps {
  customers: CustomerSummary[];
  activeCustomerId: string;
  refreshTick: number;
  isDark: boolean;
  onSelectCustomer: (customerId: string) => void;
  onToggleTheme: () => void;
  onOpenRecordPayment: (customer: CustomerSummary) => void;
  onOpenRemind: (target: { customerId: string; customerName: string; due: number }, lang: 'en' | 'bn') => void;
  onOrderForCustomer: (customerId: string) => void;
}

export function CustomersScreen({
  customers,
  activeCustomerId,
  refreshTick,
  isDark,
  onSelectCustomer,
  onToggleTheme,
  onOpenRecordPayment,
  onOpenRemind,
  onOrderForCustomer,
}: CustomersScreenProps) {
  const [ledger, setLedger] = useState<CustomerLedgerResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const selected = customers.find((c) => c.id === activeCustomerId) ?? customers[0] ?? null;

  useEffect(() => {
    if (!selected) {
      setLedger(null);
      return;
    }
    setLoading(true);
    void fetch(`/api/customers/${encodeURIComponent(selected.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CustomerLedgerResponse | null) => {
        setLedger(data);
      })
      .finally(() => setLoading(false));
  }, [selected?.id, refreshTick]);

  if (!selected) {
    return (
      <div className="space-y-5">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Customers</h1>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="glass rounded-full w-11 h-11 flex items-center justify-center text-sm font-bold text-slate-900 dark:text-white"
          >
            {isDark ? '☀' : '☾'}
          </button>
        </header>
        <div className="glass glass-card p-8 text-center space-y-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">No customers yet</h2>
          <p className="text-sm text-slate-700 dark:text-slate-100">
            Load demo data from Today or draft an order for a new customer.
          </p>
        </div>
      </div>
    );
  }

  const displayCustomer = ledger?.customer ?? selected;

  return (
    <div className="space-y-5">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {customers.map((c) => {
          const active = c.id === selected.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectCustomer(c.id)}
              className={`min-h-[40px] rounded-full px-4 py-1.5 text-xs whitespace-nowrap transition active:scale-95 ${
                active
                  ? 'glass-nav-active font-bold text-emerald-950 dark:text-white'
                  : 'glass font-semibold text-slate-700 dark:text-slate-100'
              }`}
            >
              {c.name}
              {c.due > 0 ? ` · ₹${c.due.toLocaleString('en-IN')}` : ''}
            </button>
          );
        })}
      </div>

      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="glass w-12 h-12 rounded-full flex items-center justify-center text-lg font-extrabold text-slate-900 dark:text-white shrink-0">
            {displayCustomer.initials}
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {displayCustomer.name}
            </h1>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-100">
              {displayCustomer.address}
            </p>
          </div>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-5">
          {displayCustomer.due > 0 ? (
            <section className="glass-coral glass-card p-5 space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-white">Due now</p>
                <p className="text-4xl font-extrabold text-white mt-1 tabular-nums">
                  Due now ₹{displayCustomer.due.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenRecordPayment(displayCustomer)}
                  className="glass-green flex-1 min-h-[44px] py-2.5 rounded-full text-center text-sm font-bold active:scale-95 transition"
                >
                  Record payment
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenRemind(
                      {
                        customerId: displayCustomer.id,
                        customerName: displayCustomer.name,
                        due: displayCustomer.due,
                      },
                      'en'
                    )
                  }
                  className="glass flex-1 min-h-[44px] py-2.5 rounded-full text-sm font-bold text-slate-900 dark:text-white active:scale-95 transition"
                >
                  Remind
                </button>
              </div>
            </section>
          ) : (
            <section className="glass glass-card p-5 space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-200">
                  All clear
                </p>
                <p className="text-4xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  ₹0 due
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOrderForCustomer(displayCustomer.id)}
                className="glass-green w-full min-h-[44px] py-2.5 rounded-full text-center text-sm font-bold active:scale-95 transition"
              >
                New order for {displayCustomer.name.split(' ')[0]}
              </button>
            </section>
          )}

          <section className="space-y-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white px-1">Usual order</h2>
            {displayCustomer.usualOrderChips.length === 0 ? (
              <p className="text-xs text-slate-700 dark:text-slate-100 px-1">
                No previous orders yet.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {displayCustomer.usualOrderChips.map((chip) => (
                  <span
                    key={chip}
                    className="glass rounded-full px-3.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="lg:col-span-7 space-y-3">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white px-1">Timeline</h2>

          {loading ? (
            <div className="glass glass-card p-6 text-center space-y-2">
              <div className="w-5 h-5 border-2 border-emerald-700/40 dark:border-white/40 border-t-emerald-700 dark:border-t-white rounded-full animate-spin mx-auto" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-100">
                Loading ledger…
              </p>
            </div>
          ) : !ledger || ledger.timeline.length === 0 ? (
            <div className="glass glass-card p-6 text-center">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-100">
                No ledger history recorded yet.
              </p>
            </div>
          ) : (
            ledger.timeline.map((entry) => (
              <div
                key={entry.id}
                className="glass glass-card p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-100">
                    {entry.dateLabel} · {entry.kind}
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {entry.description}
                  </p>
                </div>
                {entry.deltaAmount !== undefined ? (
                  <div className="text-right shrink-0">
                    <p
                      className={`text-base font-extrabold tabular-nums ${
                        entry.deltaAmount < 0
                          ? 'text-emerald-700 dark:text-emerald-200'
                          : 'text-rose-700 dark:text-rose-200'
                      }`}
                    >
                      {entry.deltaAmount < 0
                        ? `−₹${Math.abs(entry.deltaAmount).toLocaleString('en-IN')}`
                        : `+₹${entry.deltaAmount.toLocaleString('en-IN')}`}
                    </p>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-100 tabular-nums">
                      Bal ₹{entry.balanceAfter.toLocaleString('en-IN')}
                    </p>
                  </div>
                ) : (
                  <span className="glass rounded-full px-3 py-1 text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                    Bal ₹{entry.balanceAfter.toLocaleString('en-IN')}
                  </span>
                )}
              </div>
            ))
          )}
        </section>
      </div>

      <footer className="text-center pt-1 pb-2">
        <p className="text-xs font-medium text-slate-700 dark:text-slate-100">Test data only</p>
      </footer>
    </div>
  );
}
