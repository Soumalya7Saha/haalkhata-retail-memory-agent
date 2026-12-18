import { useEffect, useState } from 'react';

interface RemindSheetProps {
  target: { customerId: string; customerName: string; due: number } | null;
  initialLang: 'en' | 'bn';
  onClose: () => void;
}

export function RemindSheet({ target, initialLang, onClose }: RemindSheetProps) {
  const [lang, setLang] = useState<'en' | 'bn'>(initialLang);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadDraft = async (customerId: string, selectedLang: 'en' | 'bn', fallbackName: string, fallbackDue: number) => {
    setLoading(true);
    setCopied(false);
    try {
      const res = await fetch('/api/reminders/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerId, lang: selectedLang }),
      });
      if (!res.ok) throw new Error('Draft request failed');
      const data = (await res.json()) as { text: string };
      setDraft(data.text);
    } catch {
      const first = fallbackName.split(' ')[0];
      const formatted = fallbackDue.toLocaleString('en-IN');
      setDraft(
        selectedLang === 'bn'
          ? `নমস্কার ${first}, Sharma Store থেকে বলছি। আপনার ₹${formatted} বাকি আছে। সুবিধা মতো UPI বা দোকানে দিয়ে দেবেন।`
          : `Hi ${first}, gentle reminder from Sharma Store — ₹${formatted} is pending on your khata. Please pay via UPI or on delivery.`
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (target) {
      setLang(initialLang);
      void loadDraft(target.customerId, initialLang, target.customerName, target.due);
    }
  }, [target, initialLang]);

  if (!target) return null;

  const switchLang = (next: 'en' | 'bn') => {
    setLang(next);
    void loadDraft(target.customerId, next, target.customerName, target.due);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
    }
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(draft)}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="remind-sheet-title"
      onClick={onClose}
    >
      <div
        className="glass glass-sheet w-full max-w-[430px] p-5 pb-8 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-400/60 dark:bg-white/40 mx-auto" />

        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 id="remind-sheet-title" className="text-lg font-bold text-slate-900 dark:text-white">
              Remind {target.customerName}
            </h3>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-100 tabular-nums">
              Due ₹{target.due.toLocaleString('en-IN')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="glass min-h-[40px] rounded-full px-3.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white active:scale-95 transition"
          >
            Close
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => switchLang('en')}
            className={`min-h-[40px] rounded-full px-4 py-1.5 text-xs font-bold transition whitespace-nowrap ${
              lang === 'en'
                ? 'glass-nav-active text-emerald-950 dark:text-white'
                : 'glass text-slate-700 dark:text-slate-100'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => switchLang('bn')}
            className={`min-h-[40px] rounded-full px-4 py-1.5 text-xs font-bold transition whitespace-nowrap ${
              lang === 'bn'
                ? 'glass-nav-active text-emerald-950 dark:text-white'
                : 'glass text-slate-700 dark:text-slate-100'
            }`}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={handleCopy}
            disabled={loading}
            className="glass ml-auto min-h-[40px] rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 active:scale-95 transition whitespace-nowrap"
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        {loading ? (
          <div className="rounded-3xl bg-white/40 dark:bg-black/25 border border-slate-300/60 dark:border-white/25 p-5 text-center space-y-2">
            <div className="w-5 h-5 border-2 border-emerald-700/40 dark:border-white/40 border-t-emerald-700 dark:border-t-white rounded-full animate-spin mx-auto" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-100">
              Writing reminder…
            </p>
          </div>
        ) : (
          <textarea
            rows={4}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="WhatsApp reminder message"
            className="w-full rounded-3xl bg-white/60 dark:bg-black/30 border border-slate-300 dark:border-white/30 p-3.5 text-sm text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-white/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          />
        )}

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            void handleCopy();
            onClose();
          }}
          className="glass-green w-full min-h-[48px] py-3 rounded-full text-sm font-bold flex items-center justify-center active:scale-[0.98] transition"
        >
          Open WhatsApp
        </a>
      </div>
    </div>
  );
}
