import { AppTab } from '../types';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const TABS: { id: AppTab; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'orders', label: 'Orders' },
  { id: 'customers', label: 'Customers' },
  { id: 'memory', label: 'Memory' },
];

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-4 inset-x-4 max-w-[390px] mx-auto z-30 glass-nav rounded-full p-1.5 grid grid-cols-4 gap-1"
    >
      {TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectTab(tab.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`min-h-[44px] rounded-full py-2 px-2 text-center text-xs transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 active:scale-95 ${
              isActive
                ? 'glass-nav-active font-bold text-emerald-950 dark:text-white shadow-sm'
                : 'font-semibold text-slate-700 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-200'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
