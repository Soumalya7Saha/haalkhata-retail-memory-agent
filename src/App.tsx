import { useCallback, useEffect, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { CustomersScreen } from './components/CustomersScreen';
import { MemoryScreen } from './components/MemoryScreen';
import { OrdersScreen } from './components/OrdersScreen';
import { RecordPaymentSheet } from './components/RecordPaymentSheet';
import { RemindSheet } from './components/RemindSheet';
import { TodayScreen } from './components/TodayScreen';
import { AppTab, CustomerSummary, DashboardResponse } from './types';

const THEME_KEY = 'digital_khata_theme_v1';

export default function App() {
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [activeCustomerId, setActiveCustomerId] = useState<string>('ramesh_das');
  const [refreshTick, setRefreshTick] = useState(0);
  const [seeding, setSeeding] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  const [remindTarget, setRemindTarget] = useState<{
    target: { customerId: string; customerName: string; due: number };
    lang: 'en' | 'bn';
  } | null>(null);
  const [paymentModalCustomer, setPaymentModalCustomer] = useState<CustomerSummary | null>(null);

  const fetchDashboard = useCallback(async () => {
    try {
      setDashboardError(null);
      const res = await fetch('/api/dashboard');
      if (!res.ok) throw new Error('Unable to load khata ledger.');
      const data = (await res.json()) as DashboardResponse;
      setDashboard(data);
      setActiveCustomerId((prev) => {
        if (data.customers.some((c) => c.id === prev)) return prev;
        return data.customers[0]?.id ?? '';
      });
      setRefreshTick((t) => t + 1);
    } catch (err: unknown) {
      setDashboardError(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const handleToggleDelivered = async (orderId: string) => {
    const res = await fetch(`/api/deliveries/${encodeURIComponent(orderId)}/toggle`, {
      method: 'POST',
    });
    if (res.ok) {
      await fetchDashboard();
    }
  };

  const handleOrderConfirmed = async (customerId: string) => {
    setActiveCustomerId(customerId);
    await fetchDashboard();
  };

  const handleSavePayment = async (
    customerId: string,
    amount: number,
    note: string,
    kind: 'payment' | 'correction'
  ) => {
    const res = await fetch('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerId, amount, note, kind }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to save entry.');
    }
    await fetchDashboard();
  };

  const handleForgetCustomer = async (customerId: string) => {
    const res = await fetch(`/api/customers/${encodeURIComponent(customerId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to erase customer.');
    }
    await fetchDashboard();
  };

  const handleLoadDemoData = async () => {
    setSeeding(true);
    try {
      const res = await fetch('/api/demo/seed', { method: 'POST' });
      if (res.ok) {
        setActiveCustomerId('ramesh_das');
        await fetchDashboard();
      }
    } finally {
      setSeeding(false);
    }
  };

  const handleOpenCustomer = (customerId: string) => {
    setActiveCustomerId(customerId);
    setActiveTab('customers');
  };

  const handleOrderForCustomer = (customerId: string) => {
    setActiveCustomerId(customerId);
    setActiveTab('orders');
  };

  const handleOpenMemory = (customerId: string) => {
    setActiveCustomerId(customerId);
    setActiveTab('memory');
  };

  return (
    <div className="mesh-bg min-h-screen text-slate-900 dark:text-white relative pb-32 transition-colors duration-200">
      <div className="orb w-48 h-48 bg-amber-400/20 -top-10 -left-10" />
      <div className="orb w-56 h-56 bg-teal-300/15 top-64 -right-16" />
      <div className="orb w-44 h-44 bg-orange-500/20 bottom-20 left-6" />

      <main className="relative z-10 max-w-[430px] lg:max-w-5xl mx-auto px-4 lg:px-8 pt-5 lg:pt-8">
        {loadingDashboard ? (
          <div className="glass glass-card p-10 text-center space-y-3 mt-8">
            <div className="w-7 h-7 border-2 border-emerald-700/40 dark:border-white/40 border-t-emerald-700 dark:border-t-white rounded-full animate-spin mx-auto" />
            <p className="text-sm font-bold text-slate-900 dark:text-white">Loading Sharma Store…</p>
          </div>
        ) : dashboardError || !dashboard ? (
          <div className="glass glass-card p-8 text-center space-y-3 mt-8">
            <p className="text-sm font-bold text-rose-700 dark:text-rose-200">
              {dashboardError || 'Could not load Digital Khata.'}
            </p>
            <button
              type="button"
              onClick={() => void fetchDashboard()}
              className="glass-green min-h-[44px] rounded-full px-5 py-2 text-xs font-bold"
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'today' && (
              <TodayScreen
                storeName={dashboard.shopName}
                dateLabel={dashboard.dateLabel}
                deliveries={dashboard.deliveries}
                collections={dashboard.collections}
                pendingDeliveriesCount={dashboard.pendingDeliveriesCount}
                totalToCollect={dashboard.totalToCollect}
                isDark={isDark}
                seeding={seeding}
                onToggleTheme={() => setIsDark((d) => !d)}
                onToggleDelivered={handleToggleDelivered}
                onOpenRemind={(target, lang) => setRemindTarget({ target, lang })}
                onOpenCustomer={handleOpenCustomer}
                onLoadDemoData={handleLoadDemoData}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersScreen
                customers={dashboard.customers}
                activeCustomerId={activeCustomerId}
                todayIso={dashboard.todayIso}
                isDark={isDark}
                onSelectCustomer={setActiveCustomerId}
                onToggleTheme={() => setIsDark((d) => !d)}
                onOrderConfirmed={handleOrderConfirmed}
              />
            )}

            {activeTab === 'customers' && (
              <CustomersScreen
                customers={dashboard.customers}
                activeCustomerId={activeCustomerId}
                refreshTick={refreshTick}
                isDark={isDark}
                onSelectCustomer={setActiveCustomerId}
                onToggleTheme={() => setIsDark((d) => !d)}
                onOpenRecordPayment={(customer) => setPaymentModalCustomer(customer)}
                onOpenRemind={(target, lang) => setRemindTarget({ target, lang })}
                onOrderForCustomer={handleOrderForCustomer}
                onOpenMemory={handleOpenMemory}
              />
            )}

            {activeTab === 'memory' && (
              <MemoryScreen
                customers={dashboard.customers}
                activeCustomerId={activeCustomerId}
                isDark={isDark}
                seeding={seeding}
                onSelectCustomer={setActiveCustomerId}
                onToggleTheme={() => setIsDark((d) => !d)}
                onForgetCustomer={handleForgetCustomer}
                onLoadDemoData={handleLoadDemoData}
              />
            )}
          </>
        )}
      </main>

      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />

      <RemindSheet
        target={remindTarget?.target ?? null}
        initialLang={remindTarget?.lang ?? 'en'}
        onClose={() => setRemindTarget(null)}
      />

      <RecordPaymentSheet
        customer={paymentModalCustomer}
        onClose={() => setPaymentModalCustomer(null)}
        onSavePayment={handleSavePayment}
      />
    </div>
  );
}
