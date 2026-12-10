import type { InvoicePrintPayload, PrinterProfile } from "../../../types/printing";
import { printInvoiceInBrowser, openInvoicePrintWindow, type PrintResult } from "./invoiceTemplate";
import { loadLocalPrintPrefs } from "./devicePrefs";

export type PrintTransportKind = "BROWSER_DIALOG";

export type PrintExecution = {
  transport: PrintTransportKind;
  result: PrintResult;
};

export type PrintManagerInput = {
  payload: InvoicePrintPayload;
  printer?: PrinterProfile | null;
  userGesture: boolean;
  copies?: number;
};

/**
 * Browser/OS print transport (cross-platform, no local agent required).
 * The system print dialog lets the user pick Xprinter/A4 and paper settings.
 */
export async function executePrint(input: PrintManagerInput): Promise<PrintExecution> {
  if (!input.userGesture) {
    return {
      transport: "BROWSER_DIALOG",
      result: { ok: false, code: "PRINT_FAILED", message: "Impression bloquée: confirmation utilisateur requise." },
    };
  }
  const result = await printInvoiceInBrowser(input.payload);
  return { transport: "BROWSER_DIALOG", result };
}

export function executeManualPrintWindow(payload: InvoicePrintPayload) {
  return openInvoicePrintWindow(payload);
}

export function getPrintManagerDeviceInfo() {
  return loadLocalPrintPrefs();
}

