import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Printer, Send } from "lucide-react";
import { Modal } from "../../../shared/ui/modal";
import { Button } from "../../../shared/ui/button/button";
import { Select } from "../../../shared/ui/select";
import { Alert } from "../../../shared/ui/alert";
import { Badge } from "../../../shared/ui/badge";
import { getApiError } from "../../../services/apiError";
import { ouvrirFacturePdf } from "../../../services/commerceService";
import { getInvoicePrintContext, updatePrinter, updatePrintingSettings } from "../../../services/printingService";
import type { InvoicePrintContext, PrintJob, PrintOrientation, PrinterProfile } from "../../../types/printing";
import { renderInvoiceHtml } from "../utils/invoiceTemplate";
import { executePrint, executeManualPrintWindow, getPrintManagerDeviceInfo } from "../engine/printEngine";
import { enqueueInvoicePrint, markQueuedJob } from "../engine/printQueue";
import { documentOrientationFor, isNetworkEscPos, normalizeOrientation, normalizePayloadForPrinter, printerOrientation, printerTransportLabel } from "../engine/printerIdentity";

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

function ScaledInvoicePreview({
  html,
  pageWidthMm,
  pageHeightMm,
}: {
  html: string;
  pageWidthMm: number;
  pageHeightMm: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [measuredHeightPx, setMeasuredHeightPx] = useState(0);
  const pageWidthPx = (pageWidthMm * 96) / 25.4;
  const pageHeightPx = (pageHeightMm * 96) / 25.4;
  const contentHeightPx = Math.max(pageHeightPx, measuredHeightPx);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setScale(el.clientWidth > 0 ? Math.min(1, el.clientWidth / pageWidthPx) : 1);
    };
    update();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(update);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [pageWidthPx]);

  return (
    <div ref={containerRef} className="w-full overflow-hidden" style={{ height: contentHeightPx * scale }}>
      <iframe
        title="Aperçu facture"
        srcDoc={html}
        onLoad={(event) => {
          const doc = event.currentTarget.contentDocument;
          if (!doc) return;
          setMeasuredHeightPx(doc.documentElement.scrollHeight);
        }}
        style={{
          width: pageWidthPx,
          height: contentHeightPx,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          border: 0,
          background: "#fff",
          display: "block",
        }}
      />
    </div>
  );
}

export function PrintPreviewModal({ open, factureId, onClose, onJobCreated }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [context, setContext] = useState<InvoicePrintContext | null>(null);
  const [printerId, setPrinterId] = useState<string>("");
  const [orientationOverride, setOrientationOverride] = useState<PrintOrientation | null>(null);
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
          setOrientationOverride(null);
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

  const basePayload = useMemo(
    () => (context ? normalizePayloadForPrinter(context.payload, selectedPrinter) : null),
    [context, selectedPrinter],
  );

  const basePaper: "A4" | "A5" = basePayload?.rendering.paper_format === "A5" ? "A5" : "A4";
  const orientation = documentOrientationFor(
    basePaper,
    orientationOverride ?? printerOrientation(selectedPrinter, context?.settings.orientation),
  );

  const effectivePayload = useMemo(() => {
    if (!basePayload) return null;
    if (basePayload.rendering.paper_format === "THERMAL_58" || basePayload.rendering.paper_format === "THERMAL_80") {
      return basePayload;
    }
    return {
      ...basePayload,
      rendering: {
        ...basePayload.rendering,
        orientation,
      },
    };
  }, [basePayload, orientation]);

  const html = useMemo(() => (effectivePayload ? renderInvoiceHtml(effectivePayload) : ""), [effectivePayload]);

  const makeRequestId = () => {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
    return `print-${factureId}-${Date.now()}`;
  };

  const createJob = async (): Promise<PrintJob | null> => {
    if (!factureId || !context) return null;
    try {
      const job = await enqueueInvoicePrint({
        factureId,
        printerId: printerId ? Number(printerId) : null,
        copies: context.settings.copies || 1,
        clientRequestId: makeRequestId(),
      });
      setLastJob(job);
      onJobCreated?.(job);
      return job;
    } catch (e) {
      setError(`Impossible de créer le job d'impression: ${getApiError(e).message}`);
      return null;
    }
  };

  const markJob = async (job: PrintJob, status: "SENT" | "FAILED" | "PRINTED_CONFIRMED", message?: string) => {
    try {
      const updated = await markQueuedJob(job.id, status, message);
      setLastJob(updated);
      onJobCreated?.(updated);
      return updated;
    } catch {
      return null;
    }
  };

  const persistOrientation = async () => {
    if (!context || !effectivePayload) return;
    if (effectivePayload.rendering.paper_format === "THERMAL_58" || effectivePayload.rendering.paper_format === "THERMAL_80") return;
    // Le format A4 est toujours rendu en 297 x 210 mm : aucune préférence à enregistrer.
    if (effectivePayload.rendering.paper_format === "A4") return;
    try {
      if (selectedPrinter) {
        if (normalizeOrientation(selectedPrinter.connection_config?.orientation) === orientation) return;
        await updatePrinter(selectedPrinter.id, {
          connection_config: { ...selectedPrinter.connection_config, orientation },
        });
      } else {
        if (normalizeOrientation(context.settings.orientation) === orientation) return;
        await updatePrintingSettings({ orientation });
      }
    } catch {
      // La préférence ne doit jamais bloquer une impression demandée par l'utilisateur.
    }
  };

  const handleBrowserPrint = async () => {
    if (!context || !factureId || !effectivePayload) return;
    setBusy("print");
    setError(null);
    setNotice(null);
    await persistOrientation();
    const job = await createJob();
    if (!job) {
      setBusy(null);
      return;
    }
    try {
      const exec = await executePrint({
        payload: effectivePayload,
        printer: selectedPrinter,
        userGesture: true,
        jobId: job.id,
      });
      if (exec.job) {
        setLastJob(exec.job);
        onJobCreated?.(exec.job);
      }
      if (!exec.ok) {
        const message = exec.result.ok ? "Impression impossible." : exec.result.message;
        if (!exec.job) await markJob(job, "FAILED", message);
        setError(`Impossible de lancer l'impression: ${message}`);
        return;
      }
      if (exec.transport === "NETWORK_ESC_POS") {
        setNotice(exec.message || "Ticket transmis en ESC/POS. Confirmez l'impression physique une fois le papier sorti.");
        return;
      }
      const method = exec.result.ok ? exec.result.method : "browser";
      await markJob(job, "SENT", `Document envoyé à l'impression (${method}).`);
      setNotice(
        isThermal
          ? "Boîte de dialogue d'impression ouverte. Choisissez l'imprimante thermique, papier 58/80 mm, marges Aucune, échelle 100 %, puis imprimez."
          : "Boîte de dialogue d'impression ouverte. Choisissez l'imprimante HP/system, format A4/A5, échelle 100 %, puis imprimez.",
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : getApiError(e).message;
      await markJob(job, "FAILED", msg);
      setError(`Erreur lors de l'impression: ${msg}`);
    } finally {
      setBusy(null);
    }
  };

  const handleOpenPrintWindow = async () => {
    if (!context || !factureId || !effectivePayload) return;
    setBusy("window");
    setError(null);
    setNotice(null);
    try {
      await persistOrientation();
      const job = await createJob();
      if (!job) return;
      const result = executeManualPrintWindow(effectivePayload);
      if (!result.ok) {
        await markJob(job, "FAILED", result.message);
        setError(`Impossible d'ouvrir la fenêtre d'impression: ${result.message}`);
        return;
      }
      await markJob(job, "SENT", "Document ouvert dans une fenêtre d'impression.");
      setNotice("Fenêtre d'impression ouverte.");
    } finally {
      setBusy(null);
    }
  };

  const handlePdf = async () => {
    if (!factureId) return;
    setBusy("pdf");
    setError(null);
    setNotice(null);
    await persistOrientation();
    const job = await createJob();
    if (!job) {
      setBusy(null);
      return;
    }
    try {
      await ouvrirFacturePdf(factureId, { orientation });
      await markJob(job, "SENT", "PDF ouvert pour impression/téléchargement.");
      setNotice("PDF ouvert.");
    } catch (e) {
      await markJob(job, "FAILED", getApiError(e).message);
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
      const updated = await markQueuedJob(lastJob.id, "PRINTED_CONFIRMED", "Confirmation manuelle par l'utilisateur.");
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
      const updated = await markQueuedJob(lastJob.id, "FAILED", "Marqué en échec par l'utilisateur.");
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
  const networkEscPos = isNetworkEscPos(selectedPrinter);
  const isA4 = fmt === "A4";
  const previewPageWidthMm = isA4 ? 297 : orientation === "LANDSCAPE" ? 210 : 148;
  const previewPageHeightMm = isA4 ? 210 : orientation === "LANDSCAPE" ? 148 : 210;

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
                {!isThermal && <p>Orientation: <span className="text-ink">{orientation === "LANDSCAPE" ? "Paysage" : "Portrait"}</span></p>}
                <p>Copies: <span className="text-ink">{context.settings.copies}</span></p>
                <p>Marge: <span className="text-ink">{context.settings.margin_mm} mm</span></p>
                <p>Transport: <span className="text-ink">{printerTransportLabel(selectedPrinter)}</span></p>
              </div>

              <Alert variant="info" title={networkEscPos ? "Xprinter réseau ESC/POS" : isThermal ? "Xprinter (ticket thermique)" : "HP LaserJet A4/A5"}>
                {networkEscPos
                  ? "Le ticket est généré et envoyé directement en ESC/POS par le serveur (port 9100). L'envoi ne vaut pas confirmation physique : vérifiez le papier puis confirmez."
                  : isThermal
                    ? "Dans la boîte de dialogue: choisissez l'imprimante Xprinter, taille papier 58mm/80mm (Roll Paper), marges Aucune, échelle 100% (désactiver « Ajuster à la page »). N'utilisez pas le PDF A4 pour un ticket thermique."
                    : `Dans la boîte de dialogue: choisissez la HP LaserJet (P1102/P1102w), format ${fmt === "A5" ? "A5" : "A4"}, orientation ${orientation === "LANDSCAPE" ? "paysage" : "portrait"}, échelle 100%. Le pilote Windows/OS doit être installé.`}
              </Alert>

              <div className="rounded-xl border border-border bg-surface p-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted">Profil (optionnel)</p>
                <Select value={printerId} onChange={(e) => { setOrientationOverride(null); setPrinterId(e.target.value); }} className="mt-2">
                  <option value="">Aucun profil</option>
                  {context.printers.map((p) => (
                    <option key={p.id} value={p.id}>{printerLabel(p)}</option>
                  ))}
                </Select>
                <p className="mt-2 text-xs text-muted">
                  {networkEscPos
                    ? "Transmission directe au profil réseau sélectionné."
                    : "Le choix réel de l'imprimante se fait dans la boîte de dialogue système."}
                </p>
              </div>

              {!isThermal && (
                <div className="rounded-xl border border-border bg-surface p-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted">Orientation du document</p>
                  {isA4 ? (
                    <p className="mt-2 text-xs text-muted">
                      A4 documentaire : page de <span className="text-ink">297 × 210 mm</span>. En-tête et pied de page sur l'axe de 210 mm, articles répartis sur toute la longueur de 297 mm (paysage fixe).
                    </p>
                  ) : (
                    <>
                      <Select value={orientation} onChange={(e) => setOrientationOverride(e.target.value as PrintOrientation)} className="mt-2">
                        <option value="PORTRAIT">Portrait (A5 vertical)</option>
                        <option value="LANDSCAPE">Paysage (A5 horizontal)</option>
                      </Select>
                      <p className="mt-2 text-xs text-muted">
                        {selectedPrinter
                          ? "Enregistrée sur le profil de l'imprimante sélectionnée."
                          : "Enregistrée comme préférence générale d'impression."}
                      </p>
                    </>
                  )}
                </div>
              )}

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
                <span>Aperçu (format réel du papier)</span>
                <span>{context.payload.number} · {fmt}{!isThermal ? ` · ${orientation === "LANDSCAPE" ? "paysage" : "portrait"}` : ""}</span>
              </div>
              <div className="bg-slate-100 p-3 overflow-auto max-h-[65vh]">
                {isThermal ? (
                  <iframe title="Aperçu facture" srcDoc={html} className="mx-auto w-full bg-white shadow-sm" style={{ height: "70vh", maxWidth: `${Math.max(220, paperWidthMm * 4)}px` }} />
                ) : (
                  <ScaledInvoicePreview html={html} pageWidthMm={previewPageWidthMm} pageHeightMm={previewPageHeightMm} />
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <p className="text-xs text-muted">Appareil: {deviceId.slice(0, 8)}… Impression via navigateur/OS (aucune installation requise).</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={handleOpenPrintWindow} disabled={busy !== null}>
                <Printer className="h-4 w-4" />{networkEscPos ? "Pilote système" : "Fenêtre d'impression"}
              </Button>
              {!isThermal && (
                <Button type="button" variant="outline" onClick={handlePdf} disabled={busy !== null}>
                  {busy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}PDF A4/A5
                </Button>
              )}
              <Button type="button" onClick={handleBrowserPrint} disabled={busy !== null}>
                {busy === "print" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {networkEscPos ? "Envoyer au réseau" : "Imprimer"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
