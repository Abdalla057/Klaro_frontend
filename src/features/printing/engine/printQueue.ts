import {
  createPrintJob,
  getAllPrintJobs,
  getPrintJobHistory,
  retryPrintJob,
  transmitPrintJob,
  updatePrintJobStatus,
} from "../../../services/printingService";
import type { PrintJob } from "../../../types/printing";

export async function enqueueInvoicePrint(input: {
  factureId: number;
  printerId?: number | null;
  copies?: number;
  clientRequestId: string;
}): Promise<PrintJob> {
  return createPrintJob({
    document_type: "INVOICE",
    document_id: input.factureId,
    printer: input.printerId ?? null,
    copies: input.copies,
    client_request_id: input.clientRequestId,
  });
}

export async function transmitQueuedJob(id: number): Promise<PrintJob> {
  return transmitPrintJob(id);
}

export async function markQueuedJob(
  id: number,
  status: "SENT" | "FAILED" | "PRINTED_CONFIRMED",
  message?: string,
): Promise<PrintJob> {
  return updatePrintJobStatus(id, { status, message });
}

export async function retryQueuedJob(id: number): Promise<PrintJob> {
  return retryPrintJob(id);
}

export async function listQueuedJobs(params: Record<string, string | number | undefined> = {}) {
  return getAllPrintJobs(params);
}

export async function queuedJobHistory(id: number) {
  return getPrintJobHistory(id);
}
