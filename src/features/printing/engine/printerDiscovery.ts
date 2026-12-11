import { testPrinterConnection, testPrinterPrint } from "../../../services/printingService";

export const SYSTEM_DISCOVERY_SUPPORTED = false;

export const SYSTEM_DISCOVERY_MESSAGE =
  "Le navigateur ne permet pas d'énumérer les imprimantes installées. La sélection réelle se fait dans la boîte de dialogue système.";

export function discoverSystemPrinters() {
  return {
    supported: SYSTEM_DISCOVERY_SUPPORTED,
    printers: [] as string[],
    message: SYSTEM_DISCOVERY_MESSAGE,
  };
}

export async function probePrinter(id: number) {
  return testPrinterConnection(id);
}

export async function requestTestTicket(id: number) {
  return testPrinterPrint(id);
}
