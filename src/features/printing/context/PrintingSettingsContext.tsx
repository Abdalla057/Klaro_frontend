import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getPrintingSettings } from "../../../services/printingService";
import type { PrintingSettings } from "../../../types/printing";

type Ctx = { settings: PrintingSettings | null; loading: boolean; refresh: () => Promise<void> };
const PrintingSettingsContext = createContext<Ctx | null>(null);

export function PrintingSettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<PrintingSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try { setSettings(await getPrintingSettings()); }
    catch { /* non-blocking */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  const value = useMemo(() => ({ settings, loading, refresh }), [settings, loading, refresh]);
  return <PrintingSettingsContext.Provider value={value}>{children}</PrintingSettingsContext.Provider>;
}

export function usePrintingSettings() {
  const ctx = useContext(PrintingSettingsContext);
  if (!ctx) throw new Error("usePrintingSettings must be used within PrintingSettingsProvider");
  return ctx;
}
