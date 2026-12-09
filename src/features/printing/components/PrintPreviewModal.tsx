import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Printer, Send } from "lucide-react";
import { Modal } from "../../../shared/ui/modal";
import { Button } from "../../../shared/ui/button/button";
import { Select } from "../../../shared/ui/select";
import { Alert } from "../../../shared/ui/alert";
import { Badge } from "../../../shared/ui/badge";
import { getApiError } from "../../../services/apiError";
import { ouvrirFacturePdf } from "../../../services/commerceService";
import {
  createPrintJob,
  getInvoicePrintContext,
  updatePrintJobStatus,
} from "../../../services/printingService";
import type { InvoicePrintContext, PrintJob, PrinterProfile } from "../../../types/printing";
import { openInvoicePrintWindow, printInvoiceInBrowser, renderInvoiceHtml } from "../utils/invoiceTemplate";

type Props = {
  open: boolean;
  factureId: number | null;
  onClose: () => void;
  onJobCreated?: (job: PrintJob) => void;
};

function printerLabel(p: PrinterProfile) {
  const bits = [p.name, p.brand, p.model].filter(Boolean);
  return `${bits.join(" - ")} (${p.connection_type}${p.paper_width_mm ? ` ${p.paper_width_mm}mm` : ""})`;
}

export function PrintPreviewModal({ open, factureId, onClose, onJobCreated }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [context, setContext] = useState<InvoicePrintContext | null>(null);
  const [printerId, setPrinterId] = useState<string>("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastJob, setLastJob] = useState<PrintJob | null>(null);

  useEffect(() => {
    if (!open || !factureId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setNotice(null);
    setLastJob(null);
    getInvoicePrintContext(factureId)
      .then((data) => {
        if (cancelled) return;
        setContext(data);
        const def = data.settings.default_printer || data.printers.find((p) => p.is_default)?.id || data.printers[0]?.id || null;
        setPrinterId(def ? String(def) : "");
      })
      .catch((e) => { if (!cancelled) setError(getApiError(e).message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, factureId]);

  const selectedPrinter = useMemo(
    () => context?.printers.find((p) => String(p.id) === printerId) ?? null,
    [context, printerId],
  );

  const html = useMemo(() => (context ? renderInvoiceHtml(context.payload) : ""), [context]);

  const makeRequestId = () => {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
    return `print-${factureId}-${Date.now()}`;
  };

  const recordJob = async (statusAfter?: "SENT" | "FAILED" | "PRINTED_CONFIRMED", message?: string) => {
    if (!factureId || !context) return null;
    try {
      const job = await createPrintJob({
        document_type: "INVOICE",
        document_id: factureId,
        printer: printerId ? Number(printerId) : null,
        copies: context.settings.copies || 1,
        client_request_id: makeRequestId(),
      });
      let finalJob = job;
      if (statusAfter) {
        finalJob = await updatePrintJobStatus(job.id, { status: statusAfter, message });
      }
      setLastJob(finalJob);
      onJobCreated?.(finalJob);
      return finalJob;
    } catch {
      // Job tracking is best-effort (e.g. client role has no job permissions).
      return null;
    }
  };

  const handleBrowserPrint = async () => {
    if (!context || !factureId) return;
    setBusy("print");
    setError(null);
    setNotice(null);
    try {
      // printInvoiceInBrowser opens the window synchronously on first line (user gesture safe).
      const result = await printInvoiceInBrowser(context.payload);
      if (!result.ok) {
        void recordJob("FAILED", result.message);
        if (result.code === "POPUP_BLOCKED") {
          setError("La fenêtre d'impression a été bloquée par le navigateur (pop-up). Autorisez les pop-ups pour ce site, ou utilisez le bouton PDF.");
        } else {
          setError(`Impossible de lancer l'impression: ${result.message}. Vous pouvez utiliser le bouton PDF.`);
        }
        return;
      }
      void recordJob("SENT", `Document envoyé à l'impression (${result.method}).`);
      setNotice("La boîte de dialogue d'impression a été ouverte. Choisissez l'imprimante (Xprinter 80mm/58mm/A4) puis confirmez.");
    } catch (e) {
      const msg = e instanceof Error ? e.message : getApiError(e).message;
      void recordJob("FAILED", msg);
      setError(`Erreur interne lors de l'impression: ${msg}`);
    } finally {
      setBusy(null);
    }
  };

  const handleOpenPrintWindow = () => {
    if (!context || !factureId) return;
    setError(null);
    setNotice(null);
    // Synchronous on click: preserves user gesture for popup permission.
    const result = openInvoicePrintWindow(context.payload);
    if (!result.ok) {
      void recordJob("FAILED", result.message);
      if (result.code === "POPUP_BLOCKED") {
        setError("La fenêtre d'impression a été bloquée par le navigateur. Autorisez les pop-ups pour ce site, puis réessayez.");
      } else {
        setError(`Impossible d'ouvrir la fenêtre d'impression: ${result.message}`);
      }
      return;
    }
    void recordJob("SENT", "Document ouvert dans une fenêtre d'impression.");
    setNotice("Fenêtre d'impression ouverte. Lancez l'impression depuis cette fenêtre.");
  };

  const handlePdf = async () => {
    if (!factureId) return;
    setBusy("pdf");
    setError(null);
    setNotice(null);
    try {
      await ouvrirFacturePdf(factureId);
      await recordJob("SENT", "PDF ouvert pour impression/téléchargement.");
      setNotice("PDF ouvert. Utilisez la boîte de dialogue système pour imprimer ou enregistrer.");
    } catch (e) {
      setError(getApiError(e).message);
    } finally {
      setBusy(null);
    }
  };

  const handleConfirmPrinted = async () => {
    if (!lastJob) return;
    setBusy("confirm");
    setError(null);
    try {
      const updated = await updatePrintJobStatus(lastJob.id, { status: "PRINTED_CONFIRMED", message: "Confirmation manuelle par l'utilisateur." });
      setLastJob(updated);
      onJobCreated?.(updated);
      setNotice("Impression confirmée manuellement.");
    } catch (e) {
      setError(getApiError(e).message);
    } finally {
      setBusy(null);
    }
  };

  const handleMarkFailed = async () => {
    if (!lastJob) return;
    setBusy("fail");
    setError(null);
    try {
      const updated = await updatePrintJobStatus(lastJob.id, { status: "FAILED", message: "Marqué en échec par l'utilisateur." });
      setLastJob(updated);
      onJobCreated?.(updated);
      setNotice("Job marqué en échec.");
    } catch (e) {
      setError(getApiError(e).message);
    } finally {
      setBusy(null);
    }
  };

  const directSupported = !selectedPrinter || ["BROWSER", "PDF"].includes(selectedPrinter.connection_type);

  return (
    <Modal open={open} onClose={onClose} title="Imprimer le document" description={context?.payload.number ? `Facture ${context.payload.number}` : "Aperçu avant impression"} size="xl">
      {loading && <div className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" />Chargement du document...</div>}
      {error && <Alert variant="error">{error}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}

      {!loading && context && (
        <div className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-[280px_1fr]">
            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-surface p-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted">Imprimante</p>
                <Select value={printerId} onChange={(e) => setPrinterId(e.target.value)} className="mt-2">
                  <option value="">Impression navigateur (sans profil)</option>
                  {context.printers.map((p) => (
                    <option key={p.id} value={p.id}>{printerLabel(p)}</option>
                  ))}
                </Select>
                {selectedPrinter ? (
                  <div className="mt-2 space-y-1 text-xs text-muted">
                    <p>Connexion: <span className="font-medium text-ink">{selectedPrinter.connection_type}</span></p>
                    <p>Capacité: <span className="font-medium text-ink">{selectedPrinter.capability}</span></p>
                    <p>Largeur: <span className="font-medium text-ink">{selectedPrinter.paper_width_mm} mm</span></p>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-muted">Utilise la boîte de dialogue d'impression du navigateur / système.</p>
                )}
              </div>

              <div className="rounded-xl border border-border bg-surface p-3 text-xs text-muted space-y-1">
                <p className="font-medium text-ink">Format appliqué</p>
                <p>Format: <span className="text-ink">{context.settings.paper_format}</span></p>
                <p>Copies: <span className="text-ink">{context.settings.copies}</span></p>
                <p>Marge: <span className="text-ink">{context.settings.margin_mm} mm</span></p>
              </div>

              {!directSupported && selectedPrinter && (
                <Alert variant="warning" title="Connexion directe non disponible (MVP)">
                  Les profils USB/Bluetooth/Réseau sont enregistrés, mais l'envoi ESC/POS direct dépend du matériel/navigateur. Utilisez "Imprimer (navigateur)" ou "PDF" pour ce modèle, ou configurez un agent local/driver système.
                </Alert>
              )}

              {lastJob && (
                <div className="rounded-xl border border-border p-3 text-xs">
                  <p className="font-medium text-ink">Dernier job</p>
                  <p className="mt-1 text-muted">#{lastJob.id} — {lastJob.document_number}</p>
                  <div className="mt-2"><Badge tone={lastJob.status === "PRINTED_CONFIRMED" ? "success" : lastJob.status === "FAILED" ? "danger" : "warning"}>{lastJob.status}</Badge></div>
                  {lastJob.status === "SENT" && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={handleConfirmPrinted} disabled={busy !== null}><CheckCircle2 className="h-3.5 w-3.5" />Confirmer imprimé</Button>
                      <Button type="button" size="sm" variant="ghost" onClick={handleMarkFailed} disabled={busy !== null}><AlertTriangle className="h-3.5 w-3.5" />Échec</Button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-white overflow-hidden">
              <div className="border-b border-border px-3 py-2 text-xs text-muted flex items-center justify-between">
                <span>Aperçu (rendu HTML du document)</span>
                <span>{context.payload.number}</span>
              </div>
              <iframe title="Aperçu facture" srcDoc={html} className="h-[65vh] w-full bg-white" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <p className="text-xs text-muted">Mode recommandé: impression navigateur (sans pop-up). PDF/fenêtre = secours.</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={handleOpenPrintWindow} disabled={busy !== null}>
                <Printer className="h-4 w-4" />Fenêtre d'impression
              </Button>
              <Button type="button" variant="outline" onClick={handlePdf} disabled={busy !== null}>
                {busy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}PDF
              </Button>
              <Button type="button" onClick={handleBrowserPrint} disabled={busy !== null}>
                {busy === "print" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Imprimer
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
