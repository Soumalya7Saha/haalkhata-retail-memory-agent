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
  onOpenMemory: (customerId: string) => void;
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
  onOpenMemory,
}: CustomersScreenProps) {
  const [ledger, setLedger] = useState<CustomerLedgerResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const selected = customers.find((c) => c.id === activeCustomerId) ?? customers[0] ?? null;

  const handleExport = async (format: 'csv' | 'pdf') => {
    if (!selected || exporting) return;
    setExporting(format);
    setExportError(null);
    try {
      const res = await fetch(
        `/api/customers/${encodeURIComponent(selected.id)}/export/${format}`
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Unable to export ${format.toUpperCase()} statement.`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] || `khata-${selected.id}-statement.${format}`;

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: unknown) {
      setExportError(
        err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()}.`
      );
    } finally {
      setExporting(null);
    }
  };

  useEffect(() => {
    if (!selected) {
      setLedger(null);
      return;
    }
    setExportError(null);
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
              {displayCustomer.nickname ? (
                <span className="text-sm font-semibold text-slate-600 dark:text-slate-200 ml-2">
                  ({displayCustomer.nickname})
                </span>
              ) : null}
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
        <div className="lg:col-span-5 space-y-4">
          {displayCustomer.due > 0 ? (
            <section className="glass-coral glass-card p-5 space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-white">Due now</p>
                <p className="text-4xl font-extrabold text-white mt-1 tabular-nums">
                  ₹{displayCustomer.due.toLocaleString('en-IN')}
                </p>
                <p className="text-xs font-semibold text-white/90 mt-1 tabular-nums">
                  Total credit ₹{(displayCustomer.totalCredit ?? 0).toLocaleString('en-IN')} · Paid ₹{(displayCustomer.totalPaid ?? 0).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenRecordPayment(displayCustomer)}
                  className="glass-green flex-1 min-h-[44px] py-2.5 rounded-full text-center text-sm font-bold active:scale-95 transition"
                >
                  Pay / correct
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
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-100 mt-1 tabular-nums">
                  Total credit ₹{(displayCustomer.totalCredit ?? 0).toLocaleString('en-IN')} · Paid ₹{(displayCustomer.totalPaid ?? 0).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onOrderForCustomer(displayCustomer.id)}
                  className="glass-green flex-1 min-h-[44px] py-2.5 rounded-full text-center text-sm font-bold active:scale-95 transition"
                >
                  New order
                </button>
                <button
                  type="button"
                  onClick={() => onOpenRecordPayment(displayCustomer)}
                  className="glass min-h-[44px] px-4 py-2.5 rounded-full text-sm font-bold text-slate-900 dark:text-white active:scale-95 transition"
                >
                  Adjust
                </button>
              </div>
            </section>
          )}

          <button
            type="button"
            onClick={() => onOpenMemory(displayCustomer.id)}
            className="glass w-full min-h-[44px] rounded-full px-4 py-2.5 text-sm font-bold text-slate-900 dark:text-white active:scale-[0.98] transition"
          >
            What does Geniffy remember?
          </button>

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
          <div className="flex items-center justify-between gap-2 flex-wrap px-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Timeline</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleExport('csv')}
                disabled={exporting !== null || loading}
                aria-label="Export ledger as CSV"
                className="glass min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white active:scale-95 transition disabled:opacity-50 whitespace-nowrap"
              >
                {exporting === 'csv' ? 'Exporting…' : 'Export CSV'}
              </button>
              <button
                type="button"
                onClick={() => void handleExport('pdf')}
                disabled={exporting !== null || loading}
                aria-label="Export ledger as PDF"
                className="glass min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white active:scale-95 transition disabled:opacity-50 whitespace-nowrap"
              >
                {exporting === 'pdf' ? 'Exporting…' : 'Export PDF'}
              </button>
            </div>
          </div>

          {exportError && (
            <div className="glass-coral glass-box px-3.5 py-2 text-xs font-semibold text-white">
              {exportError}
            </div>
          )}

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
                    {entry.dateLabel} ·{' '}
                    <span
                      className={
                        entry.kind === 'Correction'
                          ? 'text-amber-700 dark:text-amber-200 font-bold'
                          : ''
                      }
                    >
                      {entry.kind}
                    </span>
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
