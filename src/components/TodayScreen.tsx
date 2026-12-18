import { useState } from 'react';
import { CollectionItem, DeliveryOrder } from '../types';

interface TodayScreenProps {
  storeName: string;
  dateLabel: string;
  deliveries: DeliveryOrder[];
  collections: CollectionItem[];
  pendingDeliveriesCount: number;
  totalToCollect: number;
  isDark: boolean;
  seeding: boolean;
  onToggleTheme: () => void;
  onToggleDelivered: (orderId: string) => void;
  onOpenRemind: (target: { customerId: string; customerName: string; due: number }, lang: 'en' | 'bn') => void;
  onOpenCustomer: (customerId: string) => void;
  onLoadDemoData: () => void;
}

export function TodayScreen({
  storeName,
  dateLabel,
  deliveries,
  collections,
  pendingDeliveriesCount,
  totalToCollect,
  isDark,
  seeding,
  onToggleTheme,
  onToggleDelivered,
  onOpenRemind,
  onOpenCustomer,
  onLoadDemoData,
}: TodayScreenProps) {
  const [forceEmptyView, setForceEmptyView] = useState(false);

  const isActuallyEmpty = pendingDeliveriesCount === 0 && collections.length === 0;
  const showEmpty = forceEmptyView || isActuallyEmpty;

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-100">
            {dateLabel}
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-0.5">
            {storeName}
          </h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setForceEmptyView((v) => !v)}
            className="glass min-h-[44px] rounded-full px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap active:scale-95 transition"
          >
            {forceEmptyView ? 'Active view' : 'Empty view'}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="glass rounded-full w-11 h-11 flex items-center justify-center text-sm font-bold text-slate-900 dark:text-white active:scale-95 transition"
          >
            {isDark ? '☀' : '☾'}
          </button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <div className="glass glass-chip-box px-4 py-3.5">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-100">Deliveries</p>
          <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
            {showEmpty ? '0 deliveries' : `${pendingDeliveriesCount} ${pendingDeliveriesCount === 1 ? 'delivery' : 'deliveries'}`}
          </p>
        </div>
        <div className="glass-coral glass-chip-box px-4 py-3.5">
          <p className="text-xs font-semibold text-white">To collect</p>
          <p className="text-xl font-extrabold text-white mt-0.5 tabular-nums">
            ₹{showEmpty ? '0' : totalToCollect.toLocaleString('en-IN')} to collect
          </p>
        </div>
      </div>

      {showEmpty ? (
        <div className="glass glass-card p-8 text-center space-y-3">
          <p className="text-2xl text-emerald-700 dark:text-emerald-200">✓</p>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">All caught up.</h2>
          <p className="text-sm text-slate-700 dark:text-slate-100">
            No deliveries or dues today.
          </p>
          {isActuallyEmpty && (
            <button
              type="button"
              onClick={onLoadDemoData}
              disabled={seeding}
              className="glass mt-2 min-h-[44px] rounded-full px-5 py-2 text-xs font-bold text-slate-900 dark:text-white active:scale-95 transition disabled:opacity-50"
            >
              {seeding ? 'Loading demo data…' : 'Load demo data'}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Deliveries Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Deliveries</h2>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-100 tabular-nums">
                {pendingDeliveriesCount} pending
              </span>
            </div>

            {deliveries.length === 0 ? (
              <div className="glass glass-card p-6 text-center space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-white">No deliveries due today</p>
                <p className="text-xs text-slate-700 dark:text-slate-100">
                  Draft a new order from the Orders tab.
                </p>
              </div>
            ) : (
              deliveries.map((del) => (
                <div key={del.id} className="glass glass-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <button
                        type="button"
                        onClick={() => onOpenCustomer(del.customerId)}
                        className="text-base font-bold text-slate-900 dark:text-white hover:underline text-left"
                      >
                        {del.customerName}
                      </button>
                      <p className="text-sm text-slate-700 dark:text-slate-100 mt-0.5">
                        {del.itemsSummary}
                      </p>
                    </div>
                    <span className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                      ₹{del.total.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleDelivered(del.id)}
                    className={`glass-green w-full min-h-[44px] py-2.5 rounded-full text-sm font-bold active:scale-[0.98] transition ${
                      del.delivered ? 'opacity-80' : ''
                    }`}
                  >
                    {del.delivered ? '✓ Marked delivered' : 'Delivered'}
                  </button>
                </div>
              ))
            )}
          </section>

          {/* Collect Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Collect</h2>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-100">
                Overdue first
              </span>
            </div>

            {collections.length === 0 ? (
              <div className="glass glass-card p-6 text-center space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-white">No pending dues</p>
                <p className="text-xs text-slate-700 dark:text-slate-100">
                  All customer khatas are settled.
                </p>
              </div>
            ) : (
              collections.map((item) => (
                <div key={item.customerId} className="glass glass-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onOpenCustomer(item.customerId)}
                          className="text-base font-bold text-slate-900 dark:text-white hover:underline text-left"
                        >
                          {item.customerName}
                        </button>
                        {item.overdueDays > 0 && (
                          <span className="glass-coral rounded-full px-2.5 py-0.5 text-xs font-bold text-white">
                            Overdue {item.overdueDays} {item.overdueDays === 1 ? 'day' : 'days'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-100 mt-1">
                        {item.subtitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenCustomer(item.customerId)}
                      className="glass-coral rounded-2xl px-3 py-1.5 text-right shrink-0 active:scale-95 transition"
                      aria-label={`View ${item.customerName} ledger`}
                    >
                      <span className="text-lg font-extrabold text-white tabular-nums">
                        ₹{item.due.toLocaleString('en-IN')}
                      </span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenRemind(
                          {
                            customerId: item.customerId,
                            customerName: item.customerName,
                            due: item.due,
                          },
                          'en'
                        )
                      }
                      className="glass flex-1 min-h-[44px] py-2 rounded-full text-sm font-bold text-slate-900 dark:text-white active:scale-95 transition"
                    >
                      Remind
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenRemind(
                          {
                            customerId: item.customerId,
                            customerName: item.customerName,
                            due: item.due,
                          },
                          'bn'
                        )
                      }
                      className="glass min-h-[44px] px-4 py-2 rounded-full text-sm font-bold text-slate-900 dark:text-white active:scale-95 transition"
                    >
                      বাংলা
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      <footer className="flex items-center justify-center gap-3 pt-1 pb-2">
        <p className="text-xs font-medium text-slate-700 dark:text-slate-100">Test data only</p>
        <span aria-hidden="true" className="text-xs text-slate-500 dark:text-white/50">
          ·
        </span>
        <button
          type="button"
          onClick={onLoadDemoData}
          disabled={seeding}
          className="text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:underline disabled:opacity-50"
        >
          {seeding ? 'Loading demo data…' : 'Load demo data'}
        </button>
      </footer>
    </div>
  );
}
