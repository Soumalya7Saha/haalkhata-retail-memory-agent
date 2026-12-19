import { useEffect, useState } from 'react';
import { CustomerSummary } from '../types';

interface RecordPaymentSheetProps {
  customer: CustomerSummary | null;
  onClose: () => void;
  onSavePayment: (
    customerId: string,
    amount: number,
    note: string,
    kind: 'payment' | 'correction'
  ) => Promise<void>;
}

export function RecordPaymentSheet({
  customer,
  onClose,
  onSavePayment,
}: RecordPaymentSheetProps) {
  const [kind, setKind] = useState<'payment' | 'correction'>('payment');
  const [amountInput, setAmountInput] = useState('0');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (customer) {
      setKind('payment');
      setAmountInput(String(customer.due > 0 ? customer.due : 100));
      setNote('');
      setErrorMsg(null);
      setSavedNotice(null);
    }
  }, [customer]);

  if (!customer) return null;

  const rawParsed = Number.parseInt(amountInput || '0', 10);
  const parsedAmount = Number.isFinite(rawParsed) ? rawParsed : 0;
  const isValidAmount = kind === 'payment' ? parsedAmount > 0 : parsedAmount !== 0;
  const remainingDue = Math.max(0, customer.due - parsedAmount);
  const halfDue = Math.round(customer.due / 2);

  const handleSave = async () => {
    if (!isValidAmount || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const defaultNote =
        kind === 'correction' ? 'Manual ledger balance correction' : 'Paid via UPI / GPay';
      await onSavePayment(customer.id, parsedAmount, note.trim() || defaultNote, kind);
      setSavedNotice(
        kind === 'correction'
          ? `Correction saved · Due ₹${remainingDue.toLocaleString('en-IN')}`
          : `Payment saved · Due ₹${remainingDue.toLocaleString('en-IN')}`
      );
      setTimeout(() => {
        onClose();
      }, 550);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-payment-title"
      onClick={onClose}
    >
      <section
        className="w-full max-w-[430px] glass glass-sheet p-6 pb-8 space-y-4 mt-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-11 h-1.5 rounded-full bg-slate-400/60 dark:bg-white/40 mx-auto" />

        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="record-payment-title"
              className="text-xl font-extrabold text-slate-900 dark:text-white"
            >
              {kind === 'payment' ? 'Record payment' : 'Balance correction'}
            </h2>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-100 tabular-nums">
              {customer.name} · Current due ₹{customer.due.toLocaleString('en-IN')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="glass min-h-[40px] rounded-full px-3.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white active:scale-95 transition"
          >
            Cancel
          </button>
        </div>

        {/* Mode toggle: Payment vs Correction */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setKind('payment');
              setAmountInput(String(customer.due > 0 ? customer.due : 100));
            }}
            className={`min-h-[40px] rounded-full text-xs font-bold transition ${
              kind === 'payment'
                ? 'glass-nav-active text-emerald-950 dark:text-white'
                : 'glass text-slate-700 dark:text-slate-100'
            }`}
          >
            Payment received
          </button>
          <button
            type="button"
            onClick={() => {
              setKind('correction');
              setAmountInput('-50');
            }}
            className={`min-h-[40px] rounded-full text-xs font-bold transition ${
              kind === 'correction'
                ? 'glass-nav-active text-emerald-950 dark:text-white'
                : 'glass text-slate-700 dark:text-slate-100'
            }`}
          >
            Balance correction
          </button>
        </div>

        <div className="glass glass-box p-4 text-center space-y-1">
          <label
            htmlFor="pay-amount"
            className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-100"
          >
            {kind === 'payment'
              ? 'Amount received (₹)'
              : 'Adjustment ₹ (+ reduces due, − adds due)'}
          </label>
          <input
            id="pay-amount"
            type="number"
            inputMode={kind === 'payment' ? 'numeric' : 'text'}
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="w-full bg-transparent text-center text-4xl font-extrabold text-slate-900 dark:text-white tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-xl"
          />
        </div>

        {kind === 'payment' && customer.due > 0 ? (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setAmountInput(String(customer.due))}
              className="glass flex-1 min-h-[44px] py-2 rounded-full text-sm font-bold text-slate-900 dark:text-white tabular-nums active:scale-95 transition whitespace-nowrap"
            >
              Full due (₹{customer.due.toLocaleString('en-IN')})
            </button>
            <button
              type="button"
              onClick={() => setAmountInput(String(halfDue))}
              className="glass flex-1 min-h-[44px] py-2 rounded-full text-sm font-bold text-slate-900 dark:text-white tabular-nums active:scale-95 transition whitespace-nowrap"
            >
              Half (₹{halfDue.toLocaleString('en-IN')})
            </button>
          </div>
        ) : kind === 'correction' ? (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setAmountInput('50')}
              className="glass flex-1 min-h-[40px] py-2 rounded-full text-xs font-bold text-emerald-800 dark:text-emerald-200 active:scale-95 transition"
            >
              Reduce due by ₹50
            </button>
            <button
              type="button"
              onClick={() => setAmountInput('-50')}
              className="glass flex-1 min-h-[40px] py-2 rounded-full text-xs font-bold text-rose-800 dark:text-rose-200 active:scale-95 transition"
            >
              Add ₹50 due
            </button>
          </div>
        ) : null}

        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={
            kind === 'correction'
              ? 'Reason (e.g. Missed oil bottle from bill)'
              : 'Optional note (e.g. GPay)'
          }
          aria-label="Entry note"
          className="w-full glass rounded-full px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-white/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        />

        <div className="glass glass-box px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-100">
            Updated due after saving
          </span>
          <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-200 tabular-nums">
            ₹{remainingDue.toLocaleString('en-IN')}
          </span>
        </div>

        {errorMsg && (
          <p className="text-xs font-semibold text-rose-700 dark:text-rose-200 text-center">
            {errorMsg}
          </p>
        )}

        <button
          type="button"
          onClick={handleSave}
          disabled={!isValidAmount || saving}
          className="glass-green w-full min-h-[48px] py-3.5 rounded-full text-base font-bold active:scale-[0.98] transition disabled:opacity-50"
        >
          {saving
            ? 'Saving…'
            : savedNotice
              ? `✓ ${savedNotice}`
              : kind === 'correction'
                ? 'Save correction'
                : 'Save payment'}
        </button>

        <footer className="text-center pt-1">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-100">Test data only</p>
        </footer>
      </section>
    </div>
  );
}
