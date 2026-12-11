export type PrinterConnectionType = "BROWSER" | "USB" | "BLUETOOTH" | "NETWORK" | "PDF";
export type PrinterCapability = "PDF" | "HTML" | "ESC_POS" | "IMAGE_RASTER";
export type PrinterStatus = "ACTIVE" | "INACTIVE";
export type PrinterFamily = "XPRINTER" | "HP" | "GENERIC";
export type PrinterTransport = "BROWSER_DIALOG" | "NETWORK_ESC_POS" | "PDF";
export type PaperFormat = "A4" | "A5" | "THERMAL_80" | "THERMAL_58";
export type PrintOrientation = "PORTRAIT" | "LANDSCAPE";
export type PrintJobStatus = "PENDING" | "SENDING" | "SENT" | "PRINTED_CONFIRMED" | "FAILED" | "CANCELLED";
export type PrintDocumentType = "INVOICE" | "RECEIPT" | "SALE_SUMMARY";

export interface PrinterProfile {
  id: number;
  name: string;
  brand: string;
  model: string;
  connection_type: PrinterConnectionType;
  capability: PrinterCapability;
  paper_width_mm: number;
  is_default: boolean;
  status: PrinterStatus;
  connection_config: Record<string, unknown>;
  family?: PrinterFamily;
  transport?: PrinterTransport;
  can_test_remotely?: boolean;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PrinterTestConnectionResult {
  ok: boolean;
  supported: boolean;
  transport: PrinterTransport;
  host?: string;
  port?: number;
  latency_ms?: number;
  message: string;
}

export interface PrinterTestPrintResult {
  ok: boolean;
  transport: PrinterTransport;
  host?: string;
  port?: number;
  bytes?: number;
  latency_ms?: number;
  message: string;
}

export interface PrinterProfilePayload {
  name: string;
  brand?: string;
  model?: string;
  connection_type: PrinterConnectionType;
  capability?: PrinterCapability;
  paper_width_mm: number;
  is_default?: boolean;
  status?: PrinterStatus;
  connection_config?: Record<string, unknown>;
}

export interface PrintingSettings {
  id: number;
  default_printer: number | null;
  default_printer_detail: PrinterProfile | null;
  paper_format: PaperFormat;
  orientation: PrintOrientation;
  company_name: string;
  company_address: string;
  company_phone: string;
  company_email: string;
  tax_id: string;
  logo: string | null;
  logo_url: string | null;
  footer_text: string;
  show_logo: boolean;
  show_tax_id: boolean;
  show_footer_message: boolean;
  font_size: number;
  margin_mm: number;
  line_spacing: string | number;
  copies: number;
  auto_print_after_sale: boolean;
  header_color: string;
  accent_color: string;
  updated_at: string;
  created_at: string;
}

export interface PrintJob {
  id: number;
  printer: number | null;
  printer_name: string | null;
  printer_family?: PrinterFamily;
  transport?: PrinterTransport;
  document_type: PrintDocumentType;
  document_id: number;
  document_number: string;
  status: PrintJobStatus;
  copies: number;
  paper_format: PaperFormat | string;
  connection_type: string;
  client_request_id: string;
  payload_snapshot: InvoicePrintPayload;
  error_message: string;
  requested_by: number | null;
  requested_by_name: string | null;
  acknowledged_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PrintHistoryEntry {
  id: number;
  status: PrintJobStatus | string;
  message: string;
  details: Record<string, unknown>;
  actor: number | null;
  actor_name: string | null;
  created_at: string;
}

export interface InvoicePrintLine {
  name: string;
  description: string;
  unit: string;
  quantity: string;
  unit_price: string;
  discount: string;
  total: string;
}

export interface InvoicePrintPayload {
  document_type: "INVOICE";
  document_id: number;
  number: string;
  issued_at: string | null;
  currency: string;
  seller: {
    name: string;
    address: string;
    phone: string;
    email: string;
    tax_id: string;
    logo_url: string | null;
  };
  customer: { name: string; phone: string; address: string };
  lines: InvoicePrintLine[];
  totals: {
    total: string;
    paid: string;
    paid_at_issue: string;
    remaining: string;
    remaining_at_issue: string;
    status: string;
    payment_modes: string[];
  };
  meta: { sale_reference: string; sale_status: string; is_paid: boolean };
  rendering: {
    paper_format: PaperFormat;
    paper_width_mm: number;
    orientation?: PrintOrientation;
    margin_mm: number;
    font_size: number;
    line_spacing: number;
    header_color: string;
    accent_color: string;
    footer_text: string;
    show_footer_message?: boolean;
    show_logo: boolean;
    show_tax_id: boolean;
  };
}

export interface InvoicePrintContext {
  payload: InvoicePrintPayload;
  settings: PrintingSettings;
  printers: PrinterProfile[];
}
