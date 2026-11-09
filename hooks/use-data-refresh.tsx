'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

interface DataRefreshValue {
  version: number;
  notifyDataChanged: () => void;
}

const DataRefreshContext = createContext<DataRefreshValue | null>(null);

export function DataRefreshProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const notifyDataChanged = useCallback(() => setVersion((v) => v + 1), []);
  const value = useMemo(() => ({ version, notifyDataChanged }), [version, notifyDataChanged]);
  return <DataRefreshContext.Provider value={value}>{children}</DataRefreshContext.Provider>;
}

export function useDataRefresh(): DataRefreshValue {
  const context = useContext(DataRefreshContext);
  if (!context) {
    throw new Error('useDataRefresh must be used inside DataRefreshProvider');
  }
  return context;
}
