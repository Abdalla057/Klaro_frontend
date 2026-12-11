import type { InvoicePrintPayload, PrintJob, PrinterProfile, PrinterTransport } from "../../../types/printing";
import type { PrintResult } from "../utils/invoiceTemplate";

export type PrintAdapterKind = "THERMAL" | "LASER";

export type PrintEngineRequest = {
  payload: InvoicePrintPayload;
  printer: PrinterProfile | null;
  userGesture: boolean;
  jobId?: number | null;
};

export type PrintEngineExecution = {
  ok: boolean;
  adapter: PrintAdapterKind;
  transport: PrinterTransport;
  result: PrintResult;
  job?: PrintJob | null;
  message?: string;
};

export type PrinterAdapter = {
  kind: PrintAdapterKind;
  supports(printer: PrinterProfile | null, payload: InvoicePrintPayload): boolean;
  execute(request: PrintEngineRequest): Promise<PrintEngineExecution>;
};
