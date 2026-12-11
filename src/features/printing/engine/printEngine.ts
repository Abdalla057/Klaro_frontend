import type { InvoicePrintPayload, PrinterProfile } from "../../../types/printing";
import { openInvoicePrintWindow } from "../utils/invoiceTemplate";
import { loadLocalPrintPrefs } from "../utils/devicePrefs";
import { laserPrinterAdapter } from "./laserPrinterAdapter";
import { isThermalPrinter, payloadIsThermal } from "./printerIdentity";
import { thermalPrinterAdapter } from "./thermalPrinterAdapter";
import type { PrintEngineExecution, PrintEngineRequest, PrinterAdapter } from "./types";

export function choosePrinterAdapter(printer: PrinterProfile | null, payload: InvoicePrintPayload): PrinterAdapter {
  if (isThermalPrinter(printer) || (!printer && payloadIsThermal(payload))) {
    return thermalPrinterAdapter;
  }
  return laserPrinterAdapter;
}

export async function executePrint(request: PrintEngineRequest): Promise<PrintEngineExecution> {
  const adapter = choosePrinterAdapter(request.printer, request.payload);
  return adapter.execute(request);
}

export function executeManualPrintWindow(payload: InvoicePrintPayload) {
  return openInvoicePrintWindow(payload);
}

export function getPrintManagerDeviceInfo() {
  return loadLocalPrintPrefs();
}

export type { PrintEngineExecution, PrintEngineRequest } from "./types";
