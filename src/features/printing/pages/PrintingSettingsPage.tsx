import { useCallback, useEffect, useState } from "react";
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
  touchPrinter,
  updatePrinter,
  updatePrintingSettings,
} from "../../../services/printingService";
import type { PaperFormat, PrintJob, PrinterProfile, PrinterProfilePayload, PrintingSettings } from "../../../types/printing";
import { printInvoiceInBrowser } from "../utils/invoiceTemplate";

const PAPER_OPTIONS: { value: PaperFormat; label: string; width: number }[] = [
  { value: "THERMAL_80", label: "Ticket thermique 80 mm", width: 80 },
  { value: "THERMAL_58", label: "Ticket thermique 58 mm", width: 58 },
  { value: "A4", label: "A4 (210 x 297 mm)", width: 210 },
  { value: "A5", label: "A5 (148 x 210 mm)", width: 148 },
];

function defaultPrinterForm(): PrinterProfilePayload {
  return { name: "", brand: "Xprinter", model: "", connection_type: "USB", capability: "ESC_POS", paper_width_mm: 80, is_default: false, status: "ACTIVE", connection_config: {} };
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

  const onTestConnection = async (p: PrinterProfile) => {
    try {
      await touchPrinter(p.id);
      setNotice(`Profil "${p.name}" vérifié. Pour USB/Bluetooth/Réseau, le test d'impression réel dépend du canal supporté par le poste.`);
      await load();
    } catch (e) { setError(getApiError(e).message); }
  };

  const onTestPrint = async () => {
    if (!settings) return;
    setError(null);
    setNotice(null);
    const now = new Date().toISOString();
    const defaultPrinter = printers.find((p) => p.id === settings.default_printer) || printers.find((p) => p.is_default) || printers[0] || null;
    const profileWidth = defaultPrinter?.paper_width_mm;
    const testPaperWidth = profileWidth === 58 || profileWidth === 80
      ? profileWidth
      : (PAPER_OPTIONS.find((x) => x.value === settings.paper_format)?.width ?? 80);
    const testPaperFormat: PaperFormat = testPaperWidth === 58 ? "THERMAL_58" : testPaperWidth === 80 ? "THERMAL_80" : settings.paper_format;
    const payload = {
      document_type: "INVOICE" as const,
      document_id: 0,
      number: "TEST-PRINT-001",
      issued_at: now,
      currency: "XOF",
      seller: { name: settings.company_name || "Mon commerce", address: settings.company_address, phone: settings.company_phone, email: settings.company_email, tax_id: settings.tax_id, logo_url: settings.logo_url },
      customer: { name: "Aïssata Traoré", phone: "000000000", address: "Adresse test" },
      lines: [
        { name: "Produit avec un nom très long pour vérifier le retour à la ligne automatique", description: "Ligne de test", unit: "pcs", quantity: "1", unit_price: "15000000", discount: "0", total: "15000000" },
        { name: "Sac de riz 50 kg", description: "Montant élevé", unit: "pcs", quantity: "2", unit_price: "1250000", discount: "0", total: "2500000" },
      ],
      totals: { total: "17500000", paid: "5000000", paid_at_issue: "5000000", remaining: "12500000", remaining_at_issue: "12500000", status: "Partiellement payée", payment_modes: ["ESPECES", "WAVE"] },
      meta: { sale_reference: "TEST", sale_status: "VALIDEE", is_paid: false },
      rendering: { paper_format: testPaperFormat, paper_width_mm: testPaperWidth, margin_mm: settings.margin_mm, font_size: settings.font_size, line_spacing: Number(settings.line_spacing || 1.3), header_color: settings.header_color, accent_color: settings.accent_color, footer_text: settings.footer_text, show_footer_message: settings.show_footer_message, show_logo: settings.show_logo, show_tax_id: settings.show_tax_id },
    };
    const result = await printInvoiceInBrowser(payload);
    if (result.ok) setNotice("Page de test envoyée à la boîte de dialogue d'impression.");
    else if (result.code === "POPUP_BLOCKED") setError("La fenêtre d'impression a été bloquée par le navigateur. Autorisez les pop-ups ou réessayez.");
    else setError(`Impossible de lancer l'impression : ${result.message}`);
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
        actions={<div className="flex gap-2"><Button type="button" variant="outline" onClick={() => void load()}><RefreshCw className="h-4 w-4" />Actualiser</Button><Button type="button" onClick={onTestPrint} disabled={!settings}><Printer className="h-4 w-4" />Test d'impression</Button></div>}
      />
      {error && <Alert variant="error">{error}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-2xl border border-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 className="text-base font-semibold text-ink">Imprimantes enregistrées</h2>
              <p className="mt-1 text-sm text-muted">Profils par boutique/utilisateur. Le canal réel dépend du poste et du navigateur.</p>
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
                      <p className="mt-1 text-xs text-muted">{p.connection_type} · {p.capability} · {p.paper_width_mm}mm {p.last_seen_at ? `· vu ${fmtDate(p.last_seen_at)}` : ""}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!p.is_default && <Button type="button" size="sm" variant="outline" onClick={() => void onSetDefault(p)}><Star className="h-3.5 w-3.5" />Défaut</Button>}
                      <Button type="button" size="sm" variant="outline" onClick={() => void onTestConnection(p)}><Wifi className="h-3.5 w-3.5" />Vérifier</Button>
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
              <div className="grid gap-3 sm:grid-cols-2">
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

      <Modal open={printerModalOpen} onClose={() => setPrinterModalOpen(false)} title={editing ? "Modifier l'imprimante" : "Ajouter une imprimante"} description="Enregistrez le profil d'impression. L'envoi direct USB/Bluetooth ESC/POS dépend du matériel/navigateur." size="lg">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block font-medium text-ink">Nom affiché *</span><Input value={form.name} onChange={(e)=>setForm({...form, name:e.target.value})} placeholder="Ex: Caisse Xprinter 80mm" /></label>
            <label className="text-sm"><span className="mb-1 block font-medium text-ink">Marque</span><Input value={form.brand || ""} onChange={(e)=>setForm({...form, brand:e.target.value})} placeholder="Xprinter" /></label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block font-medium text-ink">Modèle</span><Input value={form.model || ""} onChange={(e)=>setForm({...form, model:e.target.value})} placeholder="XP-80 / XP-58..." /></label>
            <label className="text-sm"><span className="mb-1 block font-medium text-ink">Largeur papier (mm)</span>
              <Select value={String(form.paper_width_mm)} onChange={(e)=>setForm({...form, paper_width_mm:Number(e.target.value)})}>
                <option value="58">58 mm</option><option value="80">80 mm</option><option value="148">148 mm (A5)</option><option value="210">210 mm (A4)</option>
              </Select>
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="mb-1 block font-medium text-ink">Connexion</span>
              <Select value={form.connection_type} onChange={(e)=>setForm({...form, connection_type:e.target.value as PrinterProfilePayload["connection_type"]})}>
                <option value="USB">USB</option>
                <option value="BLUETOOTH">Bluetooth</option>
                <option value="NETWORK">Réseau (IP)</option>
                <option value="BROWSER">Imprimante système (navigateur)</option>
                <option value="PDF">PDF</option>
              </Select>
            </label>
            <label className="text-sm"><span className="mb-1 block font-medium text-ink">Capacité</span>
              <Select value={form.capability} onChange={(e)=>setForm({...form, capability:e.target.value as PrinterProfilePayload["capability"]})}>
                <option value="ESC_POS">ESC/POS (ticket thermique)</option>
                <option value="HTML">HTML</option>
                <option value="PDF">PDF</option>
                <option value="IMAGE_RASTER">Raster image</option>
              </Select>
            </label>
          </div>
          <label className="text-sm block"><span className="mb-1 block font-medium text-ink">Configuration technique (JSON, sans secret)</span>
            <Textarea value={configText} onChange={(e)=>setConfigText(e.target.value)} rows={5} placeholder='{"ip":"192.168.1.50","port":9100}' />
            <span className="mt-1 block text-xs text-muted">Exemples: IP/port réseau, nom système, notes. Ne pas mettre de mot de passe/token.</span>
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
