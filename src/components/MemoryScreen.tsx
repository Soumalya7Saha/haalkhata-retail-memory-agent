import { useEffect, useState } from 'react';
import { CustomerSummary, MemoryContextResponse } from '../types';

interface MemoryScreenProps {
  customers: CustomerSummary[];
  activeCustomerId: string;
  isDark: boolean;
  seeding: boolean;
  onSelectCustomer: (customerId: string) => void;
  onToggleTheme: () => void;
  onForgetCustomer: (customerId: string) => Promise<void>;
  onLoadDemoData: () => void;
}

export function MemoryScreen({
  customers,
  activeCustomerId,
  isDark,
  seeding,
  onSelectCustomer,
  onToggleTheme,
  onForgetCustomer,
  onLoadDemoData,
}: MemoryScreenProps) {
  const customer = customers.find((c) => c.id === activeCustomerId) ?? customers[0] ?? null;

  const [memData, setMemData] = useState<MemoryContextResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showForgetDialog, setShowForgetDialog] = useState(false);
  const [forgetting, setForgetting] = useState(false);

  const [newNote, setNewNote] = useState('');
  const [newSource, setNewSource] = useState('Shop visit note');
  const [savingNote, setSavingNote] = useState(false);

  const loadMemory = async (customerId: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/memory/${encodeURIComponent(customerId)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not load memory.');
      }
      setMemData(data as MemoryContextResponse);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Geniffy memory.');
      setMemData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (customer) {
      void loadMemory(customer.id);
    } else {
      setMemData(null);
    }
  }, [customer?.id]);

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || !newNote.trim() || savingNote) return;
    setSavingNote(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/memory/${encodeURIComponent(customer.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: newNote.trim(), source: newSource.trim() || 'Owner note' }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Could not save note.');
      }
      setNewNote('');
      await loadMemory(customer.id);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save memory note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleConfirmErase = async () => {
    if (!customer || forgetting) return;
    setForgetting(true);
    try {
      await onForgetCustomer(customer.id);
      setShowForgetDialog(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to forget customer.');
    } finally {
      setForgetting(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-100">
            Geniffy Space
          </p>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            What do you remember?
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

      {customers.length === 0 ? (
        <div className="glass glass-card p-8 text-center space-y-3">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            No customer spaces yet
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-100">
            Load demo data to create isolated customer memory spaces.
          </p>
          <button
            type="button"
            onClick={onLoadDemoData}
            disabled={seeding}
            className="glass-green min-h-[44px] rounded-full px-5 py-2 text-xs font-bold active:scale-95 transition disabled:opacity-50"
          >
            {seeding ? 'Loading demo data…' : 'Load demo data'}
          </button>
        </div>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {customers.map((c) => {
              const active = c.id === customer?.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectCustomer(c.id)}
                  className={`min-h-[40px] rounded-full px-4 py-2 text-xs whitespace-nowrap transition active:scale-95 ${
                    active
                      ? 'glass-nav-active font-bold text-emerald-950 dark:text-white'
                      : 'glass font-semibold text-slate-700 dark:text-slate-100'
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
          </div>

          {errorMsg && (
            <div className="glass-coral glass-box px-4 py-3 text-xs font-semibold text-white">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section className="lg:col-span-7 space-y-3">
              {loading ? (
                <div className="glass glass-card p-8 text-center space-y-2">
                  <div className="w-6 h-6 border-2 border-emerald-700/40 dark:border-white/40 border-t-emerald-700 dark:border-t-white rounded-full animate-spin mx-auto" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-100">
                    Reading Geniffy space…
                  </p>
                </div>
              ) : !memData || memData.memories.length === 0 ? (
                <div className="glass glass-card p-6 space-y-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {memData?.contextText || `Nothing stored for ${customer?.name} yet.`}
                  </p>
                  {memData?.spaceId && (
                    <p className="text-xs text-slate-700 dark:text-slate-100">
                      Space: {memData.spaceId}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div className="glass glass-card p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-100">
                      <span>Geniffy context()</span>
                      <span>{memData.spaceId}</span>
                    </div>
                    <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line">
                      {memData.contextText}
                    </p>
                  </div>

                  {memData.memories.map((mem) => (
                    <div key={mem.id} className="glass glass-card p-4 space-y-1.5">
                      <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {mem.text}
                      </p>
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-100 pt-1">
                        <span>Source: {mem.sourceTitle}</span>
                        <span>{mem.date}</span>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </section>

            <div className="lg:col-span-5 space-y-4">
              {customer && (
                <>
                  <form onSubmit={handleSaveNote} className="glass glass-card p-4 space-y-3">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Add note for {customer.name.split(' ')[0]}
                    </h2>
                    <textarea
                      rows={2}
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      placeholder="e.g. Prefers morning delivery before 10 AM"
                      className="w-full rounded-2xl bg-white/60 dark:bg-black/25 border border-slate-300/80 dark:border-white/25 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-white/65 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newSource}
                        onChange={(e) => setNewSource(e.target.value)}
                        aria-label="Note source"
                        placeholder="Source"
                        className="glass flex-1 min-h-[40px] rounded-full px-3.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-white/65 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!newNote.trim() || savingNote}
                        className="glass-green min-h-[40px] rounded-full px-4 py-1.5 text-xs font-bold active:scale-95 transition disabled:opacity-50"
                      >
                        {savingNote ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                  </form>

                  <button
                    type="button"
                    onClick={() => setShowForgetDialog(true)}
                    className="glass-coral-outline w-full min-h-[48px] py-3 rounded-full text-sm font-bold active:scale-[0.98] transition"
                  >
                    Forget me ({customer.name.split(' ')[0]})
                  </button>
                </>
              )}
            </div>
          </div>
        </>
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

      {showForgetDialog && customer && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forget-dialog-title"
          onClick={() => setShowForgetDialog(false)}
        >
          <div
            className="glass glass-card max-w-[340px] w-full p-6 space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="forget-dialog-title"
              className="text-lg font-extrabold text-slate-900 dark:text-white"
            >
              Forget {customer.name}?
            </h2>
            <p className="text-xs text-slate-700 dark:text-slate-100 leading-relaxed">
              This erases {customer.name.split(' ')[0]}’s isolated Geniffy memory space and deletes
              all her ledger orders, payments, and promises. It cannot be undone.
            </p>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowForgetDialog(false)}
                className="glass flex-1 min-h-[44px] py-2.5 rounded-full text-sm font-bold text-slate-900 dark:text-white active:scale-95 transition"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={handleConfirmErase}
                disabled={forgetting}
                className="glass-coral-outline flex-1 min-h-[44px] py-2.5 rounded-full text-sm font-bold active:scale-95 transition disabled:opacity-50"
              >
                {forgetting ? 'Erasing…' : 'Erase'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
