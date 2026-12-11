import { ouvrirFacturePdf } from "../../../services/commerceService";
import { printInvoiceInBrowser } from "../utils/invoiceTemplate";
import { isLaserPrinter, normalizePayloadForPrinter } from "./printerIdentity";
import type { PrintEngineExecution, PrintEngineRequest, PrinterAdapter } from "./types";

export const laserPrinterAdapter: PrinterAdapter = {
  kind: "LASER",

  supports(printer, payload) {
    if (printer) return isLaserPrinter(printer);
    return payload.rendering.paper_format === "A4" || payload.rendering.paper_format === "A5";
  },

  async execute(request: PrintEngineRequest): Promise<PrintEngineExecution> {
    if (!request.userGesture) {
      return {
        ok: false,
        adapter: "LASER",
        transport: "BROWSER_DIALOG",
        result: { ok: false, code: "PRINT_FAILED", message: "Impression bloquée: confirmation utilisateur requise." },
      };
    }

    const payload = normalizePayloadForPrinter(request.payload, request.printer);
    if (request.printer?.connection_type === "PDF") {
      try {
        await ouvrirFacturePdf(payload.document_id, { orientation: payload.rendering.orientation });
        return {
          ok: true,
          adapter: "LASER",
          transport: "PDF",
          result: { ok: true, method: "popup" },
          message: "PDF A4/A5 ouvert.",
        };
      } catch (error) {
        return {
          ok: false,
          adapter: "LASER",
          transport: "PDF",
          result: {
            ok: false,
            code: "PRINT_FAILED",
            message: error instanceof Error ? error.message : "Ouverture du PDF impossible.",
          },
        };
      }
    }

    const result = await printInvoiceInBrowser(payload);
    return { ok: result.ok, adapter: "LASER", transport: "BROWSER_DIALOG", result };
  },
};
