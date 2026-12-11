import type { InvoicePrintPayload, PrinterProfile } from "../../../types/printing";
import { transmitPrintJob } from "../../../services/printingService";
import { printInvoiceInBrowser } from "../utils/invoiceTemplate";
import { isNetworkEscPos, isThermalPrinter } from "./printerIdentity";
import type { PrintEngineExecution, PrintEngineRequest, PrinterAdapter } from "./types";

function normalizeThermalPayload(payload: InvoicePrintPayload, printer: PrinterProfile | null): InvoicePrintPayload {
  const width = printer?.paper_width_mm === 58 ? 58 : 80;
  if (payload.rendering.paper_format === "THERMAL_58" || payload.rendering.paper_format === "THERMAL_80") {
    return payload;
  }
  return {
    ...payload,
    rendering: {
      ...payload.rendering,
      paper_format: width === 58 ? "THERMAL_58" : "THERMAL_80",
      paper_width_mm: width,
    },
  };
}

export const thermalPrinterAdapter: PrinterAdapter = {
  kind: "THERMAL",

  supports(printer, payload) {
    if (!printer) return payload.rendering.paper_format === "THERMAL_58" || payload.rendering.paper_format === "THERMAL_80";
    return isThermalPrinter(printer);
  },

  async execute(request: PrintEngineRequest): Promise<PrintEngineExecution> {
    if (!request.userGesture) {
      return {
        ok: false,
        adapter: "THERMAL",
        transport: "BROWSER_DIALOG",
        result: { ok: false, code: "PRINT_FAILED", message: "Impression bloquée: confirmation utilisateur requise." },
      };
    }

    if (isNetworkEscPos(request.printer)) {
      if (!request.jobId) {
        return {
          ok: false,
          adapter: "THERMAL",
          transport: "NETWORK_ESC_POS",
          result: { ok: false, code: "PRINT_FAILED", message: "Job d'impression requis pour la transmission réseau." },
        };
      }
      try {
        const job = await transmitPrintJob(request.jobId);
        return {
          ok: job.status !== "FAILED",
          adapter: "THERMAL",
          transport: "NETWORK_ESC_POS",
          job,
          result: { ok: true, method: "network" },
          message: `Ticket envoyé en ESC/POS à ${request.printer?.name || "l'imprimante réseau"}.`,
        };
      } catch (error) {
        return {
          ok: false,
          adapter: "THERMAL",
          transport: "NETWORK_ESC_POS",
          result: {
            ok: false,
            code: "PRINT_FAILED",
            message: error instanceof Error ? error.message : "Transmission réseau impossible.",
          },
        };
      }
    }

    const payload = normalizeThermalPayload(request.payload, request.printer);
    const result = await printInvoiceInBrowser(payload);
    return { ok: result.ok, adapter: "THERMAL", transport: "BROWSER_DIALOG", result };
  },
};
