import type { InvoicePrintPayload, PrinterFamily, PrinterProfile, PrinterTransport } from "../../../types/printing";

export function printerFamily(printer: PrinterProfile | null): PrinterFamily {
  if (!printer) return "GENERIC";
  const label = `${printer.brand || ""} ${printer.model || ""}`.trim().toLowerCase();
  if (label.includes("xprinter") || label.startsWith("xp-") || label.includes(" xp-")) return "XPRINTER";
  if (label.includes("hp") || label.includes("laserjet")) return "HP";
  if (printer.capability === "ESC_POS") return "XPRINTER";
  return "GENERIC";
}

export function isThermalPrinter(printer: PrinterProfile | null): boolean {
  if (!printer) return false;
  return (
    printer.capability === "ESC_POS" ||
    printer.paper_width_mm === 58 ||
    printer.paper_width_mm === 80 ||
    printerFamily(printer) === "XPRINTER"
  );
}

export function isLaserPrinter(printer: PrinterProfile | null): boolean {
  if (!printer) return false;
  return (
    printerFamily(printer) === "HP" ||
    printer.capability === "PDF" ||
    printer.capability === "HTML" ||
    printer.paper_width_mm === 148 ||
    printer.paper_width_mm === 210
  );
}

export function isNetworkEscPos(printer: PrinterProfile | null): boolean {
  return Boolean(
    printer &&
      printer.connection_type === "NETWORK" &&
      printer.capability === "ESC_POS",
  );
}

export function printerTransport(printer: PrinterProfile | null): PrinterTransport {
  if (!printer) return "BROWSER_DIALOG";
  if (isNetworkEscPos(printer)) return "NETWORK_ESC_POS";
  if (printer.connection_type === "PDF") return "PDF";
  return "BROWSER_DIALOG";
}

export function payloadIsThermal(payload: InvoicePrintPayload): boolean {
  return payload.rendering.paper_format === "THERMAL_58" || payload.rendering.paper_format === "THERMAL_80";
}

export function printerDisplayLabel(printer: PrinterProfile | null): string {
  if (!printer) return "Navigateur / imprimante système";
  return [printer.name, printer.brand, printer.model].filter(Boolean).join(" - ");
}

export function printerTransportLabel(printer: PrinterProfile | null): string {
  const transport = printerTransport(printer);
  if (transport === "NETWORK_ESC_POS") return "Réseau ESC/POS";
  if (transport === "PDF") return "PDF";
  return "Navigateur / pilote système";
}
