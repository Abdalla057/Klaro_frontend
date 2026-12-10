export type LocalPrintPrefs = {
  deviceId: string;
  defaultPrinterId?: number | null;
  defaultPaperFormat?: string;
  confirmBeforePrint: boolean;
};

const DEVICE_ID_KEY = "klaro_print_device_id";
const PREFS_KEY = "klaro_print_prefs";

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `dev-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const id = randomId();
    window.localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return randomId();
  }
}

export function loadLocalPrintPrefs(): LocalPrintPrefs {
  const deviceId = getOrCreateDeviceId();
  const base: LocalPrintPrefs = { deviceId, confirmBeforePrint: true };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<LocalPrintPrefs>;
    return { ...base, ...parsed, deviceId };
  } catch {
    return base;
  }
}

export function saveLocalPrintPrefs(patch: Partial<LocalPrintPrefs>): LocalPrintPrefs {
  const current = loadLocalPrintPrefs();
  const next = { ...current, ...patch, deviceId: current.deviceId };
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage failures (private mode / quota)
  }
  return next;
}
