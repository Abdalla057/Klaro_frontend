import type { InvoicePrintPayload, PaperFormat, PrintOrientation, PrinterFamily, PrinterProfile, PrinterTransport } from "../../../types/printing";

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

export function normalizeOrientation(value: unknown): PrintOrientation {
  return String(value).toUpperCase() === "LANDSCAPE" ? "LANDSCAPE" : "PORTRAIT";
}

export function printerOrientation(printer: PrinterProfile | null, fallback: unknown = "PORTRAIT"): PrintOrientation {
  const configured = printer?.connection_config?.orientation;
  return normalizeOrientation(configured ?? fallback);
}

/**
 * Orientation logique du document.
 *
 * Le modèle A4 de KLARO réserve l'axe de 210 mm à l'en-tête et au pied de page
 * et utilise la longueur de 297 mm pour les articles. La page doit donc toujours
 * être générée en 297 x 210 mm (paysage), même si la feuille est alimentée par
 * son côté long. A5 conserve le choix explicite de l'utilisateur.
 */
export function documentOrientationFor(
  paper: "A4" | "A5",
  requested: unknown = "PORTRAIT",
): PrintOrientation {
  if (paper === "A4") return "LANDSCAPE";
  return normalizeOrientation(requested);
}

export function documentPaper(printer: PrinterProfile | null, payload: InvoicePrintPayload): { format: Extract<PaperFormat, "A4" | "A5">; width: 210 | 148 } {
  const width = Number(printer?.paper_width_mm);
  if (width === 148) return { format: "A5", width: 148 };
  if (width === 210) return { format: "A4", width: 210 };
  if (payload.rendering.paper_format === "A5") return { format: "A5", width: 148 };
  return { format: "A4", width: 210 };
}

export function normalizePayloadForPrinter(payload: InvoicePrintPayload, printer: PrinterProfile | null): InvoicePrintPayload {
  if (isThermalPrinter(printer) || (!printer && payloadIsThermal(payload))) {
    const width = printer?.paper_width_mm === 58 || (!printer && payload.rendering.paper_width_mm === 58) ? 58 : 80;
    return {
      ...payload,
      rendering: {
        ...payload.rendering,
        paper_format: width === 58 ? "THERMAL_58" : "THERMAL_80",
        paper_width_mm: width,
      },
    };
  }

  const paper = documentPaper(printer, payload);
  return {
    ...payload,
    rendering: {
      ...payload.rendering,
      paper_format: paper.format,
      paper_width_mm: paper.width,
      orientation: documentOrientationFor(
        paper.format,
        printerOrientation(printer, payload.rendering.orientation),
      ),
    },
  };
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
