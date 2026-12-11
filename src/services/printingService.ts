import api from "./api";
import { fetchAllPages, type AllPagesResult } from "./pagination";
import type {
  InvoicePrintContext,
  PrintHistoryEntry,
  PrintJob,
  PrinterProfile,
  PrinterProfilePayload,
  PrinterTestConnectionResult,
  PrinterTestPrintResult,
  PrintingSettings,
} from "../types/printing";

const BASE = "/api/printing";

export async function getPrintingSettings(): Promise<PrintingSettings> {
  const res = await api.get<PrintingSettings>(`${BASE}/settings/`);
  return res.data;
}

export async function updatePrintingSettings(payload: Partial<PrintingSettings> | FormData): Promise<PrintingSettings> {
  const res = await api.patch<PrintingSettings>(`${BASE}/settings/`, payload);
  return res.data;
}

export function getAllPrinters(): Promise<AllPagesResult<PrinterProfile>> {
  return fetchAllPages<PrinterProfile>(`${BASE}/printers/`);
}

export async function createPrinter(payload: PrinterProfilePayload): Promise<PrinterProfile> {
  const res = await api.post<PrinterProfile>(`${BASE}/printers/`, payload);
  return res.data;
}

export async function updatePrinter(id: number, payload: Partial<PrinterProfilePayload>): Promise<PrinterProfile> {
  const res = await api.patch<PrinterProfile>(`${BASE}/printers/${id}/`, payload);
  return res.data;
}

export async function deletePrinter(id: number): Promise<void> {
  await api.delete(`${BASE}/printers/${id}/`);
}

export async function setDefaultPrinter(id: number): Promise<PrinterProfile> {
  const res = await api.post<PrinterProfile>(`${BASE}/printers/${id}/set-default/`);
  return res.data;
}

export async function touchPrinter(id: number): Promise<PrinterProfile> {
  const res = await api.post<PrinterProfile>(`${BASE}/printers/${id}/touch/`);
  return res.data;
}

export async function testPrinterConnection(id: number): Promise<PrinterTestConnectionResult> {
  const res = await api.post<PrinterTestConnectionResult>(`${BASE}/printers/${id}/test-connection/`);
  return res.data;
}

export async function testPrinterPrint(id: number): Promise<PrinterTestPrintResult> {
  const res = await api.post<PrinterTestPrintResult>(`${BASE}/printers/${id}/test-print/`);
  return res.data;
}

export async function transmitPrintJob(id: number): Promise<PrintJob> {
  const res = await api.post<PrintJob>(`${BASE}/jobs/${id}/transmit/`);
  return res.data;
}

export async function getInvoicePrintContext(factureId: number): Promise<InvoicePrintContext> {
  const res = await api.get<InvoicePrintContext>(`${BASE}/invoices/${factureId}/payload/`);
  return res.data;
}

export interface CreatePrintJobPayload {
  document_type: "INVOICE";
  document_id: number;
  printer?: number | null;
  copies?: number;
  client_request_id?: string;
}

export async function createPrintJob(payload: CreatePrintJobPayload): Promise<PrintJob> {
  const res = await api.post<PrintJob>(`${BASE}/jobs/`, payload);
  return res.data;
}

export async function updatePrintJobStatus(id: number, payload: { status: string; message?: string; details?: Record<string, unknown> }): Promise<PrintJob> {
  const res = await api.post<PrintJob>(`${BASE}/jobs/${id}/status/`, payload);
  return res.data;
}

export async function retryPrintJob(id: number): Promise<PrintJob> {
  const res = await api.post<PrintJob>(`${BASE}/jobs/${id}/retry/`);
  return res.data;
}

export function getAllPrintJobs(params: Record<string, string | number | undefined> = {}): Promise<AllPagesResult<PrintJob>> {
  return fetchAllPages<PrintJob>(`${BASE}/jobs/`, 50, params);
}

export async function getPrintJobHistory(id: number): Promise<PrintHistoryEntry[]> {
  const res = await api.get<PrintHistoryEntry[]>(`${BASE}/jobs/${id}/history/`);
  return res.data;
}
