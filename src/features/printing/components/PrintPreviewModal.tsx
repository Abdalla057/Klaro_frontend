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
import { renderInvoiceHtml } from "../utils/invoiceTemplate";
import { executePrint, executeManualPrintWindow, getPrintManagerDeviceInfo } from "../utils/printManager";

type Props = {
  open: boolean;
  factureId: number | null;
  onClose: () => void;
  onJobCreated?: (job: PrintJob) => void;
};

function printerLabel(p: PrinterProfile) {
  const bits = [p.name, p.brand, p.model].filter(Boolean);
  return `${bits.join(" - ")} (${p.paper_width_mm ? `${p.paper_width_mm}mm` : "format"})`;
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
    const timer = window.setTimeout(() => {
      if (cancelled) return;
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
    }, 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [open, factureId]);

  const selectedPrinter = useMemo(
    () => context?.printers.find((p) => String(p.id) === printerId) ?? null,
    [context, printerId],
  );

  const effectivePayload = useMemo(() => {
    if (!context) return null;
    const payload = { ...context.payload, rendering: { ...context.payload.rendering } };
    const printerWidth = Number(selectedPrinter?.paper_width_mm) || 0;
    if (printerWidth === 58 || printerWidth === 80) {
      payload.rendering.paper_format = printerWidth === 58 ? "THERMAL_58" : "THERMAL_80";
      payload.rendering.paper_width_mm = printerWidth;
    }
    return payload;
  }, [context, selectedPrinter]);

  const html = useMemo(() => (effectivePayload ? renderInvoiceHtml(effectivePayload) : ""), [effectivePayload]);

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
      return null;
    }
  };

  const handleBrowserPrint = async () => {
    if (!context || !factureId || !effectivePayload) return;
    setBusy("print");
    setError(null);
    setNotice(null);
    try {
      const exec = await executePrint({ payload: effectivePayload, printer: selectedPrinter, userGesture: true });
      const result = exec.result;
      if (!result.ok) {
        void recordJob("FAILED", result.message);
        setError(`Impossible de lancer l'impression: ${result.message}`);
        return;
      }
      void recordJob("SENT", `Document envoyé à l'impression (${result.method}).`);
      setNotice("Boîte de dialogue d'impression ouverte. Choisissez Xprinter/A4, vérifiez le format papier, puis imprimez.");
    } catch (e) {
      const msg = e instanceof Error ? e.message : getApiError(e).message;
      void recordJob("FAILED", msg);
      setError(`Erreur lors de l'impression: ${msg}`);
    } finally {
      setBusy(null);
    }
  };

  const handleOpenPrintWindow = () => {
    if (!context || !factureId || !effectivePayload) return;
    setError(null);
    setNotice(null);
    const result = executeManualPrintWindow(effectivePayload);
    if (!result.ok) {
      void recordJob("FAILED", result.message);
      setError(`Impossible d'ouvrir la fenêtre d'impression: ${result.message}`);
      return;
    }
    void recordJob("SENT", "Document ouvert dans une fenêtre d'impression.");
    setNotice("Fenêtre d'impression ouverte.");
  };

  const handlePdf = async () => {
    if (!factureId) return;
    setBusy("pdf");
    setError(null);
    setNotice(null);
    try {
      await ouvrirFacturePdf(factureId);
      void recordJob("SENT", "PDF ouvert pour impression/téléchargement.");
      setNotice("PDF ouvert.");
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
      setNotice("Impression confirmée.");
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

  const deviceId = getPrintManagerDeviceInfo().deviceId;
  const fmt = effectivePayload?.rendering.paper_format ?? context?.settings.paper_format;
  const isThermal = fmt === "THERMAL_58" || fmt === "THERMAL_80";
  const paperWidthMm = effectivePayload?.rendering.paper_width_mm || 80;

  return (
    <Modal open={open} onClose={onClose} title="Imprimer la facture" description={context?.payload.number ? `Facture ${context.payload.number}` : "Aperçu avant impression"} size="xl">
      {loading && <div className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" />Chargement du document...</div>}
      {error && <Alert variant="error">{error}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}

      {!loading && context && (
        <div className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-[320px_1fr]">
            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-surface p-3 text-xs text-muted space-y-1">
                <p className="font-medium text-ink">Avant impression (confirmation)</p>
                <p>Document: <span className="text-ink">{context.payload.number}</span></p>
                <p>Format: <span className="text-ink">{fmt}{fmt?.includes("THERMAL") ? ` (${paperWidthMm}mm)` : ""}</span></p>
                <p>Copies: <span className="text-ink">{context.settings.copies}</span></p>
                <p>Marge: <span className="text-ink">{context.settings.margin_mm} mm</span></p>
              </div>

              <Alert variant="info" title={isThermal ? "Xprinter (ticket thermique)" : "Impression A4/A5"}>
                {isThermal
                  ? "Dans la boîte de dialogue: choisissez l'imprimante Xprinter, taille papier 58mm/80mm (Roll Paper), marges Aucune, échelle 100% (désactiver « Ajuster à la page »). N'utilisez pas le PDF A4 pour un ticket thermique."
                  : "Dans la boîte de dialogue: choisissez l'imprimante, format A4/A5, échelle 100%."}
              </Alert>

              <div className="rounded-xl border border-border bg-surface p-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted">Profil (optionnel)</p>
                <Select value={printerId} onChange={(e) => setPrinterId(e.target.value)} className="mt-2">
                  <option value="">Aucun profil</option>
                  {context.printers.map((p) => (
                    <option key={p.id} value={p.id}>{printerLabel(p)}</option>
                  ))}
                </Select>
                <p className="mt-2 text-xs text-muted">Le choix réel de l'imprimante se fait dans la boîte de dialogue système.</p>
              </div>

              {lastJob && (
                <div className="rounded-xl border border-border p-3 text-xs">
                  <p className="font-medium text-ink">Dernier job</p>
                  <p className="mt-1 text-muted">#{lastJob.id} - {lastJob.document_number}</p>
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
                <span>Aperçu (rendu imprimable)</span>
                <span>{context.payload.number} · {fmt}</span>
              </div>
              <div className="bg-slate-100 p-3 overflow-auto max-h-[65vh]">
                <iframe title="Aperçu facture" srcDoc={html} className="mx-auto w-full bg-white shadow-sm" style={{ height: isThermal ? "70vh" : "75vh", maxWidth: isThermal ? `${Math.max(220, paperWidthMm * 4)}px` : "100%" }} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <p className="text-xs text-muted">Appareil: {deviceId.slice(0, 8)}… Impression via navigateur/OS (aucune installation requise).</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={handleOpenPrintWindow} disabled={busy !== null}>
                <Printer className="h-4 w-4" />Fenêtre d'impression
              </Button>
              {!isThermal && (
                <Button type="button" variant="outline" onClick={handlePdf} disabled={busy !== null}>
                  {busy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}PDF A4/A5
                </Button>
              )}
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
