import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Printer, RefreshCw, Save, Star, Trash2, Wifi } from "lucide-react";
import { PageHeader } from "../../../shared/ui/page-header";
import { Alert } from "../../../shared/ui/alert";
import { Button } from "../../../shared/ui/button/button";
import { Input } from "../../../shared/ui/input";
import { Select } from "../../../shared/ui/select";
import { Badge } from "../../../shared/ui/badge";
import { Modal } from "../../../shared/ui/modal";
import { Textarea } from "../../../shared/ui/textarea";
import { EmptyState } from "../../../shared/ui/empty-state";
import { TableSkeleton } from "../../../shared/ui/loading";
import { getApiError } from "../../../services/apiError";
import {
  createPrinter,
  deletePrinter,
  getAllPrintJobs,
  getAllPrinters,
  getPrintingSettings,
  retryPrintJob,
  setDefaultPrinter,
  testPrinterConnection,
  testPrinterPrint,
  updatePrinter,
  updatePrintingSettings,
} from "../../../services/printingService";
import type {
  InvoicePrintPayload,
  PaperFormat,
  PrintJob,
  PrintOrientation,
  PrinterProfile,
  PrinterProfilePayload,
  PrintingSettings,
} from "../../../types/printing";
import { printInvoiceInBrowser } from "../utils/invoiceTemplate";
import { printerOrientation } from "../engine/printerIdentity";

const PAPER_OPTIONS: { value: PaperFormat; label: string; width: number }[] = [
  { value: "THERMAL_80", label: "Ticket thermique 80 mm", width: 80 },
  { value: "THERMAL_58", label: "Ticket thermique 58 mm", width: 58 },
  { value: "A4", label: "A4 (210 x 297 mm)", width: 210 },
  { value: "A5", label: "A5 (148 x 210 mm)", width: 148 },
];

type PrinterPreset = {
  key: string;
  label: string;
  brand: string;
  model: string;
  capability: PrinterProfilePayload["capability"];
  paper_width_mm: number;
  connections: PrinterProfilePayload["connection_type"][];
  note: string;
};

const PRINTER_PRESETS: PrinterPreset[] = [
  {
    key: "xp-80",
    label: "Xprinter XP-80 (80 mm)",
    brand: "Xprinter",
    model: "XP-80",
    capability: "ESC_POS",
    paper_width_mm: 80,
    connections: ["USB", "BLUETOOTH", "NETWORK", "BROWSER"],
    note: "ESC/POS 80 mm. USB/Bluetooth via pilote système ; Ethernet/Wi-Fi via port 9100.",
  },
  {
    key: "xp-58",
    label: "Xprinter XP-58 (58 mm)",
    brand: "Xprinter",
    model: "XP-58",
    capability: "ESC_POS",
    paper_width_mm: 58,
    connections: ["USB", "BLUETOOTH", "NETWORK", "BROWSER"],
    note: "ESC/POS 58 mm, 32 colonnes. Idéal pour tickets courts.",
  },
  {
    key: "xp-p300",
    label: "Xprinter XP-P300 portable (58 mm)",
    brand: "Xprinter",
    model: "XP-P300",
    capability: "ESC_POS",
    paper_width_mm: 58,
    connections: ["USB", "BLUETOOTH", "BROWSER"],
    note: "Portable USB/Bluetooth. Le navigateur imprime via le pilote/virtual COM du poste.",
  },
  {
    key: "hp-p1102",
    label: "HP LaserJet P1102 (USB, A4/A5)",
    brand: "HP",
    model: "LaserJet P1102",
    capability: "HTML",
    paper_width_mm: 210,
    connections: ["USB", "BROWSER"],
    note: "P1102 : USB 2.0 uniquement, pas de Wi-Fi ni Bluetooth. A4/A5 via pilote Windows.",
  },
  {
    key: "hp-p1102w",
    label: "HP LaserJet P1102w (USB/Wi-Fi, A4/A5)",
    brand: "HP",
    model: "LaserJet P1102w",
    capability: "HTML",
    paper_width_mm: 210,
    connections: ["USB", "NETWORK", "BROWSER"],
    note: "P1102w : USB 2.0 + Wi-Fi 802.11b/g. Le pilote système reste obligatoire.",
  },
  {
    key: "generic-browser",
    label: "Imprimante système générique",
    brand: "",
    model: "",
    capability: "HTML",
    paper_width_mm: 210,
    connections: ["BROWSER", "USB", "NETWORK", "PDF"],
    note: "Utilise le pilote installé et la boîte de dialogue du navigateur.",
  },
];

function defaultPrinterForm(): PrinterProfilePayload {
  return { name: "", brand: "Xprinter", model: "XP-80", connection_type: "USB", capability: "ESC_POS", paper_width_mm: 80, is_default: false, status: "ACTIVE", connection_config: {} };
}

function printerFamilyFromForm(form: PrinterProfilePayload): "XPRINTER" | "HP" | "GENERIC" {
  const label = `${form.brand || ""} ${form.model || ""}`.trim().toLowerCase();
  if (label.includes("xprinter") || label.startsWith("xp-") || label.includes(" xp-")) return "XPRINTER";
  if (label.includes("hp") || label.includes("laserjet")) return "HP";
  return "GENERIC";
}

function buildTestPayload(settings: PrintingSettings, paperWidth: number, paperFormat: PaperFormat, orientation: PrintOrientation): InvoicePrintPayload {
  const now = new Date().toISOString();
  return {
    document_type: "INVOICE",
    document_id: 0,
    number: "TEST-PRINT-001",
    issued_at: now,
    currency: "XOF",
    seller: {
      name: settings.company_name || "Mon commerce",
      address: settings.company_address,
      phone: settings.company_phone,
      email: settings.company_email,
      tax_id: settings.tax_id,
      logo_url: settings.logo_url,
    },
    customer: { name: "Aïssata Traoré", phone: "000000000", address: "Adresse test" },
    lines: [
      {
        name: "Produit avec un nom très long pour vérifier le retour à la ligne automatique",
        description: "Ligne de test",
        unit: "pcs",
        quantity: "1",
        unit_price: "15000000",
        discount: "0",
        total: "15000000",
      },
      {
        name: "Sac de riz 50 kg",
        description: "Montant élevé",
        unit: "pcs",
        quantity: "2",
        unit_price: "1250000",
        discount: "0",
        total: "2500000",
      },
    ],
    totals: {
      total: "17500000",
      paid: "5000000",
      paid_at_issue: "5000000",
      remaining: "12500000",
      remaining_at_issue: "12500000",
      status: "Partiellement payée",
      payment_modes: ["ESPECES", "WAVE"],
    },
    meta: { sale_reference: "TEST", sale_status: "VALIDEE", is_paid: false },
    rendering: {
      paper_format: paperFormat,
      paper_width_mm: paperWidth,
      orientation,
      margin_mm: settings.margin_mm,
      font_size: settings.font_size,
      line_spacing: Number(settings.line_spacing || 1.3),
      header_color: settings.header_color,
      accent_color: settings.accent_color,
      footer_text: settings.footer_text,
      show_footer_message: settings.show_footer_message,
      show_logo: settings.show_logo,
      show_tax_id: settings.show_tax_id,
    },
  };
}

function fmtDate(v: string | null | undefined) {
  if (!v) return "-";
  const d = new Date(v); return Number.isNaN(d.getTime()) ? v : d.toLocaleString("fr-FR");
}

export function PrintingSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [settings, setSettings] = useState<PrintingSettings | null>(null);
  const [printers, setPrinters] = useState<PrinterProfile[]>([]);
  const [jobs, setJobs] = useState<PrintJob[]>([]);

  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [editing, setEditing] = useState<PrinterProfile | null>(null);
  const [form, setForm] = useState<PrinterProfilePayload>(defaultPrinterForm());
  const [configText, setConfigText] = useState("{}");
  const [savingPrinter, setSavingPrinter] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [testingPrinterId, setTestingPrinterId] = useState<number | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, p, j] = await Promise.all([getPrintingSettings(), getAllPrinters(), getAllPrintJobs()]);
      setSettings(s);
      setPrinters(p.items);
      setJobs(j.items.slice(0, 20));
    } catch (e) {
      setError(getApiError(e).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);


  const openCreate = () => { setEditing(null); setForm(defaultPrinterForm()); setConfigText("{}"); setPrinterModalOpen(true); };
  const openEdit = (p: PrinterProfile) => {
    setEditing(p);
    setForm({ name: p.name, brand: p.brand, model: p.model, connection_type: p.connection_type, capability: p.capability, paper_width_mm: p.paper_width_mm, is_default: p.is_default, status: p.status, connection_config: p.connection_config || {} });
    setConfigText(JSON.stringify(p.connection_config || {}, null, 2));
    setPrinterModalOpen(true);
  };

  const connectionConfig = useMemo<Record<string, unknown>>(() => {
    if (!configText.trim()) return {};
    try {
      const parsed: unknown = JSON.parse(configText);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }, [configText]);

  const setConfigValue = (key: string, value: unknown) => {
    const next = { ...connectionConfig };
    if (value === "" || value === null || value === undefined) delete next[key];
    else next[key] = value;
    setConfigText(JSON.stringify(next, null, 2));
  };

  const family = printerFamilyFromForm(form);
  const modelLabel = `${form.model || ""}`.toLowerCase();
  const isP1102WithoutWifi = family === "HP" && modelLabel.includes("p1102") && !modelLabel.includes("p1102w");
  const availableConnections: PrinterProfilePayload["connection_type"][] = family === "HP"
    ? (isP1102WithoutWifi ? ["USB", "BROWSER"] : ["USB", "NETWORK", "BROWSER"])
    : family === "XPRINTER"
      ? ["USB", "BLUETOOTH", "NETWORK", "BROWSER"]
      : ["USB", "BLUETOOTH", "NETWORK", "BROWSER", "PDF"];
  const availableWidths = family === "HP" ? [210, 148] : family === "XPRINTER" ? [58, 80] : [58, 80, 148, 210];
  const availableCapabilities: PrinterProfilePayload["capability"][] = family === "HP"
    ? ["HTML", "PDF"]
    : family === "XPRINTER"
      ? ["ESC_POS", "IMAGE_RASTER", "HTML"]
      : ["ESC_POS", "HTML", "PDF", "IMAGE_RASTER"];
  const presetNote = PRINTER_PRESETS.find((p) => p.brand === form.brand && p.model === form.model)?.note;

  const applyPreset = (key: string) => {
    const preset = PRINTER_PRESETS.find((p) => p.key === key);
    if (!preset) return;
    const connection_type = preset.connections.includes(form.connection_type) ? form.connection_type : preset.connections[0];
    setForm((prev) => ({
      ...prev,
      brand: preset.brand,
      model: preset.model,
      capability: preset.capability,
      paper_width_mm: preset.paper_width_mm,
      connection_type,
    }));
    if (connection_type === "NETWORK" && !connectionConfig.host) {
      const next = { ...connectionConfig, port: Number(connectionConfig.port) || 9100 };
      setConfigText(JSON.stringify(next, null, 2));
    }
  };

  const testFormatForWidth = (width: number): PaperFormat =>
    width === 58 ? "THERMAL_58" : width === 80 ? "THERMAL_80" : width === 148 ? "A5" : "A4";

  const runClientTestPrint = async (printer: PrinterProfile | null) => {
    if (!settings) return;
    const fallbackWidth = PAPER_OPTIONS.find((x) => x.value === settings.paper_format)?.width ?? 80;
    const width = printer?.paper_width_mm && [58, 80, 148, 210].includes(printer.paper_width_mm) ? printer.paper_width_mm : fallbackWidth;
    const result = await printInvoiceInBrowser(buildTestPayload(settings, width, testFormatForWidth(width), printerOrientation(printer, settings.orientation)));
    if (result.ok) setNotice("Test ticket envoyé au pilote navigateur. Confirmez le résultat physique sur l'imprimante.");
    else if (result.code === "POPUP_BLOCKED") setError("La fenêtre d'impression a été bloquée par le navigateur. Autorisez les pop-ups ou réessayez.");
    else setError(`Impossible de lancer l'impression : ${result.message}`);
  };

  const onTestPrinterPrint = async (p: PrinterProfile | null) => {
    if (!settings) return;
    setError(null);
    setNotice(null);
    setTestingPrinterId(p?.id ?? -1);
    try {
      if (p?.can_test_remotely) {
        try {
          const res = await testPrinterPrint(p.id);
          if (res.ok) setNotice(`${res.message}${res.bytes ? ` (${res.bytes} octets)` : ""}`);
          else setError(res.message);
          await load();
        } catch (e) { setError(getApiError(e).message); }
        return;
      }
      await runClientTestPrint(p);
    } finally {
      setTestingPrinterId(null);
    }
  };

  const onTestConnection = async (p: PrinterProfile) => {
    setError(null);
    setNotice(null);
    if (!p.can_test_remotely) {
      setNotice(`Le profil "${p.name}" (${p.transport || p.connection_type}) ne peut pas être vérifié à distance. Utilisez « Test ticket » depuis le poste où le pilote est installé.`);
      return;
    }
    try {
      const res = await testPrinterConnection(p.id);
      if (res.ok) setNotice(`${res.message}${res.latency_ms ? ` (${res.latency_ms} ms)` : ""}`);
      else setError(res.message);
      await load();
    } catch (e) { setError(getApiError(e).message); }
  };

  const savePrinter = async () => {
    setSavingPrinter(true); setError(null); setNotice(null);
    try {
      let connection_config: Record<string, unknown> = {};
      try { connection_config = configText.trim() ? JSON.parse(configText) : {}; } catch { setError("Configuration connexion: JSON invalide."); return; }
      const payload = { ...form, connection_config };
      if (editing) await updatePrinter(editing.id, payload); else await createPrinter(payload);
      setPrinterModalOpen(false);
      setNotice(editing ? "Imprimante mise à jour." : "Imprimante ajoutée.");
      await load();
    } catch (e) { setError(getApiError(e).message); } finally { setSavingPrinter(false); }
  };

  const onDeletePrinter = async (p: PrinterProfile) => {
    if (!window.confirm(`Supprimer l'imprimante "${p.name}" ?`)) return;
    try { await deletePrinter(p.id); setNotice("Imprimante supprimée."); await load(); } catch (e) { setError(getApiError(e).message); }
  };

  const onSetDefault = async (p: PrinterProfile) => {
    try { await setDefaultPrinter(p.id); setNotice(`"${p.name}" définie comme imprimante par défaut.`); await load(); } catch (e) { setError(getApiError(e).message); }
  };

  const onTestPrint = async () => {
    if (!settings) return;
    const defaultPrinter = printers.find((p) => p.id === settings.default_printer) || printers.find((p) => p.is_default) || printers[0] || null;
    await onTestPrinterPrint(defaultPrinter);
  };

  const saveSettings = async () => {
    if (!settings) return;
    setSavingSettings(true); setError(null); setNotice(null);
    try {
      let payload: Partial<PrintingSettings> | FormData;
      if (logoFile) {
        const fd = new FormData();
        const entries: Record<string, unknown> = {
          paper_format: settings.paper_format,
          orientation: settings.orientation,
          company_name: settings.company_name,
          company_address: settings.company_address,
          company_phone: settings.company_phone,
          company_email: settings.company_email,
          tax_id: settings.tax_id,
          footer_text: settings.footer_text,
          show_logo: settings.show_logo,
          show_tax_id: settings.show_tax_id,
          show_footer_message: settings.show_footer_message,
          font_size: settings.font_size,
          margin_mm: settings.margin_mm,
          line_spacing: settings.line_spacing,
          copies: settings.copies,
          auto_print_after_sale: settings.auto_print_after_sale,
          header_color: settings.header_color,
          accent_color: settings.accent_color,
        };
        Object.entries(entries).forEach(([k, v]) => fd.append(k, String(v)));
        if (settings.default_printer) fd.append("default_printer", String(settings.default_printer));
        fd.append("logo", logoFile);
        payload = fd;
      } else {
        const payloadData = { ...settings } as Partial<PrintingSettings>;
        delete payloadData.id;
        delete payloadData.created_at;
        delete payloadData.updated_at;
        delete payloadData.default_printer_detail;
        delete payloadData.logo_url;
        delete payloadData.logo;
        payload = payloadData;
      }
      const saved = await updatePrintingSettings(payload);
      setSettings(saved);
      setLogoFile(null);
      setNotice("Paramètres d'impression enregistrés.");
    } catch (e) { setError(getApiError(e).message); } finally { setSavingSettings(false); }
  };

  const onRetryJob = async (job: PrintJob) => {
    try { await retryPrintJob(job.id); setNotice(`Job #${job.id} remis en attente.`); await load(); } catch (e) { setError(getApiError(e).message); }
  };

  if (loading) return <div className="space-y-6"><PageHeader title="Impression & imprimantes" description="Configuration du moteur d'impression." /><div className="rounded-2xl border border-border bg-white p-4"><TableSkeleton rows={6} columns={4} /></div></div>;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Impression & imprimantes"
        description="Gérez les imprimantes, le format des factures et l'historique des impressions."
        actions={<div className="flex gap-2"><Button type="button" variant="outline" onClick={() => void load()}><RefreshCw className="h-4 w-4" />Actualiser</Button><Button type="button" onClick={() => void onTestPrint()} disabled={!settings || testingPrinterId !== null}><Printer className="h-4 w-4" />Test d'impression</Button></div>}
      />
      {error && <Alert variant="error">{error}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-2xl border border-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 className="text-base font-semibold text-ink">Imprimantes enregistrées</h2>
              <p className="mt-1 text-sm text-muted">Profils du fournisseur. USB/Bluetooth passent par le pilote du poste ; le réseau ESC/POS est envoyé par le serveur.</p>
            </div>
            <Button type="button" onClick={openCreate}><Plus className="h-4 w-4" />Ajouter</Button>
          </div>
          {printers.length === 0 ? (
            <div className="pt-4"><EmptyState title="Aucune imprimante" description="Ajoutez une imprimante (Xprinter USB/Bluetooth/Réseau) ou utilisez l'impression navigateur." icon={<Printer className="h-5 w-5" />} action={<Button type="button" onClick={openCreate}><Plus className="h-4 w-4" />Ajouter une imprimante</Button>} /></div>
          ) : (
            <div className="mt-4 space-y-3">
              {printers.map((p) => (
                <div key={p.id} className="rounded-xl border border-border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-ink">{p.name}</p>
                        {p.is_default && <Badge tone="success">Par défaut</Badge>}
                        <Badge tone={p.status === "ACTIVE" ? "success" : "neutral"}>{p.status}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted">{[p.brand, p.model].filter(Boolean).join(" ") || "Modèle non précisé"}</p>
                      <p className="mt-1 text-xs text-muted">
                        {p.family || "GENERIC"} · {p.transport || p.connection_type} · {p.capability} · {p.paper_width_mm}mm
                        {p.can_test_remotely ? " · test réseau disponible" : " · test local requis"}
                        {p.last_seen_at ? ` · vu ${fmtDate(p.last_seen_at)}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!p.is_default && <Button type="button" size="sm" variant="outline" onClick={() => void onSetDefault(p)}><Star className="h-3.5 w-3.5" />Défaut</Button>}
                      {p.can_test_remotely && <Button type="button" size="sm" variant="outline" onClick={() => void onTestConnection(p)}><Wifi className="h-3.5 w-3.5" />Vérifier</Button>}
                      <Button type="button" size="sm" variant="outline" onClick={() => void onTestPrinterPrint(p)} disabled={testingPrinterId === p.id}><Printer className="h-3.5 w-3.5" />{testingPrinterId === p.id ? "Test..." : "Test ticket"}</Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => openEdit(p)}>Modifier</Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => void onDeletePrinter(p)}><Trash2 className="h-3.5 w-3.5 text-red-500" /></Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-white p-5 shadow-sm">
          <div className="border-b border-border pb-4">
            <h2 className="text-base font-semibold text-ink">Paramètres du document</h2>
            <p className="mt-1 text-sm text-muted">Appliqués aux aperçus et impressions navigateur/PDF. Indépendants de la facturation.</p>
          </div>
          {settings && (
            <div className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm"><span className="mb-1 block font-medium text-ink">Imprimante par défaut</span>
                  <Select value={settings.default_printer ? String(settings.default_printer) : ""} onChange={(e) => setSettings({ ...settings, default_printer: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">Aucune (navigateur)</option>
                    {printers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </Select>
                </label>
                <label className="text-sm"><span className="mb-1 block font-medium text-ink">Format papier</span>
                  <Select value={settings.paper_format} onChange={(e) => {
                    const next = e.target.value as PaperFormat;
                    const isThermal = next === "THERMAL_58" || next === "THERMAL_80";
                    setSettings({ ...settings, paper_format: next, margin_mm: isThermal ? Math.min(settings.margin_mm, 3) : settings.margin_mm, font_size: isThermal ? Math.min(Math.max(settings.font_size, 9), 10) : settings.font_size });
                  }}>
                    {PAPER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </Select>
                  {(settings.paper_format === "THERMAL_58" || settings.paper_format === "THERMAL_80") && <span className="mt-1 block text-xs text-muted">Pour Xprinter : échelle 100 %, marges aucune, papier rouleau {settings.paper_format === "THERMAL_58" ? "58 mm" : "80 mm"}.</span>}
                </label>
                <label className="text-sm"><span className="mb-1 block font-medium text-ink">Orientation papier</span>
                  <Select
                    value={settings.paper_format === "A4" ? "LANDSCAPE" : (settings.orientation || "PORTRAIT")}
                    disabled={settings.paper_format === "THERMAL_58" || settings.paper_format === "THERMAL_80" || settings.paper_format === "A4"}
                    onChange={(e) => setSettings({ ...settings, orientation: e.target.value as PrintOrientation })}
                  >
                    <option value="PORTRAIT">Portrait</option>
                    <option value="LANDSCAPE">Paysage</option>
                  </Select>
                  {(settings.paper_format === "THERMAL_58" || settings.paper_format === "THERMAL_80")
                    ? <span className="mt-1 block text-xs text-muted">Non applicable aux tickets thermiques.</span>
                    : settings.paper_format === "A4"
                      ? <span className="mt-1 block text-xs text-muted">A4 fixe en 297 × 210 mm : en-tête et pied de page sur l'axe 210 mm, articles sur 297 mm.</span>
                      : <span className="mt-1 block text-xs text-muted">A5 paysage produit une page réellement horizontale.</span>}
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm"><span className="mb-1 block font-medium text-ink">Nom commercial</span><Input value={settings.company_name} onChange={(e)=>setSettings({...settings, company_name:e.target.value})} /></label>
                <label className="text-sm"><span className="mb-1 block font-medium text-ink">Téléphone</span><Input value={settings.company_phone} onChange={(e)=>setSettings({...settings, company_phone:e.target.value})} /></label>
              </div>
              <label className="text-sm block"><span className="mb-1 block font-medium text-ink">Adresse</span><Input value={settings.company_address} onChange={(e)=>setSettings({...settings, company_address:e.target.value})} /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm"><span className="mb-1 block font-medium text-ink">Email</span><Input value={settings.company_email} onChange={(e)=>setSettings({...settings, company_email:e.target.value})} /></label>
                <label className="text-sm"><span className="mb-1 block font-medium text-ink">Identifiant fiscal</span><Input value={settings.tax_id} onChange={(e)=>setSettings({...settings, tax_id:e.target.value})} /></label>
              </div>
              <label className="text-sm block"><span className="mb-1 block font-medium text-ink">Pied de page</span><Input value={settings.footer_text} onChange={(e)=>setSettings({...settings, footer_text:e.target.value})} /></label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm"><span className="mb-1 block font-medium text-ink">Taille police</span><Input type="number" min={8} max={18} value={settings.font_size} onChange={(e)=>setSettings({...settings, font_size:Number(e.target.value)})} /></label>
                <label className="text-sm"><span className="mb-1 block font-medium text-ink">Marge (mm)</span><Input type="number" min={0} max={30} value={settings.margin_mm} onChange={(e)=>setSettings({...settings, margin_mm:Number(e.target.value)})} /><span className="mt-1 block text-xs text-muted">Thermique : 0 à 2 mm recommandé (limité automatiquement).</span></label>
                <label className="text-sm"><span className="mb-1 block font-medium text-ink">Copies</span><Input type="number" min={1} max={10} value={settings.copies} onChange={(e)=>setSettings({...settings, copies:Number(e.target.value)})} /></label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm block"><span className="mb-1 block font-medium text-ink">Logo (optionnel)</span><Input type="file" accept="image/*" onChange={(e)=>setLogoFile(e.target.files?.[0] ?? null)} /></label>
                <div className="text-xs text-muted self-end">{settings.logo_url ? <span>Logo actuel configuré.</span> : <span>Aucun logo.</span>} {logoFile ? <span className="text-ink"> Nouveau: {logoFile.name}</span> : null}</div>
              </div>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" checked={settings.show_logo} onChange={(e)=>setSettings({...settings, show_logo:e.target.checked})} />Afficher logo</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={settings.show_tax_id} onChange={(e)=>setSettings({...settings, show_tax_id:e.target.checked})} />Afficher ID fiscal</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={settings.show_footer_message} onChange={(e)=>setSettings({...settings, show_footer_message:e.target.checked})} />Afficher pied de page</label>
              </div>
              <div className="flex justify-end pt-2"><Button type="button" onClick={() => void saveSettings()} disabled={savingSettings}><Save className="h-4 w-4" />{savingSettings ? "Enregistrement..." : "Enregistrer"}</Button></div>
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-border bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
          <div><h2 className="text-base font-semibold text-ink">Historique des impressions</h2><p className="mt-1 text-sm text-muted">Suivi local des jobs (création, envoi navigateur/PDF, confirmation/échec).</p></div>
        </div>
        {jobs.length === 0 ? <p className="pt-4 text-sm text-muted">Aucun job d'impression pour le moment.</p> : (
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted"><tr><th className="px-3 py-2">Job</th><th className="px-3 py-2">Document</th><th className="px-3 py-2">Imprimante</th><th className="px-3 py-2">Statut</th><th className="px-3 py-2">Date</th><th className="px-3 py-2 text-right">Action</th></tr></thead>
              <tbody className="divide-y divide-border">
                {jobs.map((job) => (
                  <tr key={job.id}>
                    <td className="px-3 py-2 text-muted">#{job.id}</td>
                    <td className="px-3 py-2"><div className="font-medium text-ink">{job.document_number || `#${job.document_id}`}</div><div className="text-xs text-muted">{job.document_type}</div></td>
                    <td className="px-3 py-2 text-muted">{job.printer_name || job.connection_type || "Navigateur"}</td>
                    <td className="px-3 py-2"><Badge tone={job.status === "PRINTED_CONFIRMED" ? "success" : job.status === "FAILED" ? "danger" : job.status === "SENT" ? "warning" : "neutral"}>{job.status}</Badge>{job.error_message ? <div className="mt-1 max-w-xs text-xs text-red-600">{job.error_message}</div> : null}</td>
                    <td className="px-3 py-2 text-muted">{fmtDate(job.created_at)}</td>
                    <td className="px-3 py-2 text-right">{job.status === "FAILED" && <Button type="button" size="sm" variant="outline" onClick={() => void onRetryJob(job)}><RefreshCw className="h-3.5 w-3.5" />Relancer</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={printerModalOpen} onClose={() => setPrinterModalOpen(false)} title={editing ? "Modifier l'imprimante" : "Ajouter une imprimante"} description="Choisissez un modèle. Le navigateur utilise le pilote installé ; seul le réseau Xprinter ESC/POS est transmis directement par le serveur." size="lg">
        <div className="space-y-3">
          <div className="rounded-xl border border-border bg-surface p-3">
            <label className="text-sm block"><span className="mb-1 block font-medium text-ink">Modèle prédéfini</span>
              <Select value="" onChange={(e) => applyPreset(e.target.value)}>
                <option value="">Choisir un modèle...</option>
                {PRINTER_PRESETS.map((preset) => <option key={preset.key} value={preset.key}>{preset.label}</option>)}
              </Select>
            </label>
            {presetNote && <p className="mt-2 text-xs text-muted">{presetNote}</p>}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block font-medium text-ink">Nom affiché *</span><Input value={form.name} onChange={(e)=>setForm({...form, name:e.target.value})} placeholder="Ex: Caisse Xprinter 80mm" /></label>
            <label className="text-sm"><span className="mb-1 block font-medium text-ink">Marque</span><Input value={form.brand || ""} onChange={(e)=>setForm({...form, brand:e.target.value})} placeholder="Xprinter / HP" /></label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block font-medium text-ink">Modèle</span><Input value={form.model || ""} onChange={(e)=>setForm({...form, model:e.target.value})} placeholder="XP-80, P1102, P1102w..." /></label>
            <label className="text-sm"><span className="mb-1 block font-medium text-ink">Largeur papier (mm)</span>
              <Select value={String(form.paper_width_mm)} onChange={(e)=>setForm({...form, paper_width_mm:Number(e.target.value)})}>
                {!availableWidths.includes(form.paper_width_mm) && <option value={form.paper_width_mm}>{form.paper_width_mm} mm (incompatible)</option>}
                {availableWidths.map((width) => <option key={width} value={width}>{width} mm{PAPER_OPTIONS.find((o) => o.width === width)?.value === "A5" ? " (A5)" : PAPER_OPTIONS.find((o) => o.width === width)?.value === "A4" ? " (A4)" : ""}</option>)}
              </Select>
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block font-medium text-ink">Connexion</span>
              <Select value={form.connection_type} onChange={(e)=>{
                const next = e.target.value as PrinterProfilePayload["connection_type"];
                setForm({...form, connection_type:next});
                if (next === "NETWORK" && !connectionConfig.port) setConfigValue("port", 9100);
              }}>
                {!availableConnections.includes(form.connection_type) && <option value={form.connection_type}>{form.connection_type} (incompatible)</option>}
                {availableConnections.includes("USB") && <option value="USB">USB (pilote système)</option>}
                {availableConnections.includes("BLUETOOTH") && <option value="BLUETOOTH">Bluetooth (pilote système)</option>}
                {availableConnections.includes("NETWORK") && <option value="NETWORK">Réseau (IP)</option>}
                {availableConnections.includes("BROWSER") && <option value="BROWSER">Imprimante système (navigateur)</option>}
                {availableConnections.includes("PDF") && <option value="PDF">PDF</option>}
              </Select>
            </label>
            <label className="text-sm"><span className="mb-1 block font-medium text-ink">Capacité</span>
              <Select value={form.capability} onChange={(e)=>setForm({...form, capability:e.target.value as PrinterProfilePayload["capability"]})}>
                {!availableCapabilities.includes(form.capability) && <option value={form.capability}>{form.capability} (incompatible)</option>}
                {availableCapabilities.includes("ESC_POS") && <option value="ESC_POS">ESC/POS (ticket thermique)</option>}
                {availableCapabilities.includes("HTML") && <option value="HTML">HTML / pilote système</option>}
                {availableCapabilities.includes("PDF") && <option value="PDF">PDF</option>}
                {availableCapabilities.includes("IMAGE_RASTER") && <option value="IMAGE_RASTER">Raster image</option>}
              </Select>
            </label>
          </div>

          {family !== "XPRINTER" && (form.paper_width_mm === 210 || form.paper_width_mm === 148) && (
            <div className="rounded-xl border border-border p-3 space-y-2">
              <p className="text-sm font-medium text-ink">Orientation préférée</p>
              <Select
                value={String(connectionConfig.orientation ?? settings?.orientation ?? "PORTRAIT")}
                onChange={(e) => setConfigValue("orientation", e.target.value)}
              >
                <option value="PORTRAIT">Portrait</option>
                <option value="LANDSCAPE">Paysage</option>
              </Select>
              <p className="text-xs text-muted">Cette préférence est enregistrée sur ce profil et utilisée par défaut dans l'aperçu.</p>
            </div>
          )}

          {form.connection_type === "NETWORK" && (
            <div className="rounded-xl border border-border p-3 space-y-2">
              <p className="text-sm font-medium text-ink">Connexion réseau</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm"><span className="mb-1 block font-medium text-ink">Adresse IP locale</span>
                  <Input value={String(connectionConfig.host ?? connectionConfig.ip ?? "")} onChange={(e)=>setConfigValue("host", e.target.value)} placeholder="192.168.1.50" />
                </label>
                <label className="text-sm"><span className="mb-1 block font-medium text-ink">Port</span>
                  <Input type="number" min={1} max={65535} value={Number(connectionConfig.port ?? 9100)} onChange={(e)=>setConfigValue("port", Number(e.target.value))} />
                </label>
              </div>
              {family === "XPRINTER" && (
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={connectionConfig.cut !== false} onChange={(e)=>setConfigValue("cut", e.target.checked)} />Couper automatiquement le ticket</label>
              )}
              <p className="text-xs text-muted">IP privée uniquement. Xprinter : ESC/POS port 9100. HP P1102w : le pilote système reste obligatoire.</p>
            </div>
          )}

          {!(form.connection_type === "NETWORK" && family === "XPRINTER") && form.connection_type !== "PDF" && (
            <div className="rounded-xl border border-border p-3 space-y-2">
              <label className="text-sm block"><span className="mb-1 block font-medium text-ink">Nom exact du pilote système</span>
                <Input value={String(connectionConfig.system_printer_name ?? "")} onChange={(e)=>setConfigValue("system_printer_name", e.target.value)} placeholder="Xprinter XP-80C / HP LaserJet P1102" />
              </label>
              {form.connection_type === "BLUETOOTH" && (
                <label className="text-sm block"><span className="mb-1 block font-medium text-ink">Adresse Bluetooth (référence)</span>
                  <Input value={String(connectionConfig.bluetooth_address ?? "")} onChange={(e)=>setConfigValue("bluetooth_address", e.target.value)} placeholder="XX:XX:XX:XX:XX:XX" />
                </label>
              )}
              <p className="text-xs text-muted">Le navigateur ne peut pas envoyer de raw USB/Bluetooth : l'impression passe par le pilote Windows/OS. Le nom sert de référence, pas de sélection automatique.</p>
            </div>
          )}

          <label className="text-sm block"><span className="mb-1 block font-medium text-ink">Configuration technique (JSON avancé, sans secret)</span>
            <Textarea value={configText} onChange={(e)=>setConfigText(e.target.value)} rows={5} placeholder='{"host":"192.168.1.50","port":9100,"cut":true}' />
            <span className="mt-1 block text-xs text-muted">Aucun mot de passe/token. Les champs ci-dessus mettent à jour ce JSON.</span>
          </label>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(form.is_default)} onChange={(e)=>setForm({...form, is_default:e.target.checked})} />Définir par défaut</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={(form.status ?? "ACTIVE") === "ACTIVE"} onChange={(e)=>setForm({...form, status:e.target.checked ? "ACTIVE" : "INACTIVE"})} />Active</label>
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={() => setPrinterModalOpen(false)}>Annuler</Button>
            <Button type="button" onClick={() => void savePrinter()} disabled={savingPrinter || !form.name.trim()}>{savingPrinter ? "Enregistrement..." : "Enregistrer"}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default PrintingSettingsPage;
