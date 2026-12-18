export interface TableColorTheme {
  iconText: string;
  activeBg: string;
  activeBorder: string;
  titleText: string;
  accentDot: string;
}

const THEMES: Record<string, TableColorTheme> = {
  customers: {
    iconText: 'text-indigo-600 dark:text-indigo-400',
    activeBg: 'bg-indigo-50/90 dark:bg-indigo-950/60',
    activeBorder: 'border-indigo-500 dark:border-indigo-400',
    titleText: 'text-indigo-950 dark:text-indigo-100',
    accentDot: 'bg-indigo-500',
  },
  subscriptions: {
    iconText: 'text-emerald-600 dark:text-emerald-400',
    activeBg: 'bg-emerald-50/90 dark:bg-emerald-950/50',
    activeBorder: 'border-emerald-500 dark:border-emerald-400',
    titleText: 'text-emerald-950 dark:text-emerald-100',
    accentDot: 'bg-emerald-500',
  },
  orders: {
    iconText: 'text-amber-600 dark:text-amber-400',
    activeBg: 'bg-amber-50/90 dark:bg-amber-950/50',
    activeBorder: 'border-amber-500 dark:border-amber-400',
    titleText: 'text-amber-950 dark:text-amber-100',
    accentDot: 'bg-amber-500',
  },
  support_tickets: {
    iconText: 'text-rose-600 dark:text-rose-400',
    activeBg: 'bg-rose-50/90 dark:bg-rose-950/50',
    activeBorder: 'border-rose-500 dark:border-rose-400',
    titleText: 'text-rose-950 dark:text-rose-100',
    accentDot: 'bg-rose-500',
  },
};

const CUSTOM_THEMES: TableColorTheme[] = [
  {
    iconText: 'text-cyan-600 dark:text-cyan-400',
    activeBg: 'bg-cyan-50/90 dark:bg-cyan-950/50',
    activeBorder: 'border-cyan-500 dark:border-cyan-400',
    titleText: 'text-cyan-950 dark:text-cyan-100',
    accentDot: 'bg-cyan-500',
  },
  {
    iconText: 'text-violet-600 dark:text-violet-400',
    activeBg: 'bg-violet-50/90 dark:bg-violet-950/50',
    activeBorder: 'border-violet-500 dark:border-violet-400',
    titleText: 'text-violet-950 dark:text-violet-100',
    accentDot: 'bg-violet-500',
  },
];

export function getTableColorTheme(tableName: string, index = 0): TableColorTheme {
  return THEMES[tableName] || CUSTOM_THEMES[index % CUSTOM_THEMES.length];
}
