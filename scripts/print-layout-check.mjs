import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({
  appType: "custom",
  logLevel: "error",
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true },
});

const payload = {
  document_type: "INVOICE",
  document_id: 1,
  number: "FAC-TEST-001",
  issued_at: "2026-01-01T10:00:00Z",
  currency: "XOF",
  seller: {
    name: "Klaro Test",
    address: "Adresse test",
    phone: "000000000",
    email: "test@example.com",
    tax_id: "TAX-1",
    logo_url: null,
  },
  customer: { name: "Client test", phone: "000000000", address: "Adresse client" },
  lines: [
    {
      name: "Produit test",
      description: "Description",
      unit: "pcs",
      quantity: "1",
      unit_price: "1000",
      discount: "0",
      total: "1000",
    },
  ],
  totals: {
    total: "1000",
    paid: "1000",
    paid_at_issue: "1000",
    remaining: "0",
    remaining_at_issue: "0",
    status: "Payée",
    payment_modes: ["ESPECES"],
  },
  meta: { sale_reference: "TEST", sale_status: "VALIDEE", is_paid: true },
  rendering: {
    paper_format: "A4",
    paper_width_mm: 210,
    orientation: "PORTRAIT",
    margin_mm: 12,
    font_size: 11,
    line_spacing: 1.3,
    header_color: "#0F172A",
    accent_color: "#16A34A",
    footer_text: "Merci",
    show_footer_message: true,
    show_logo: true,
    show_tax_id: true,
  },
};

const printer = (overrides) => ({
  id: 1,
  name: "Test",
  brand: "",
  model: "",
  connection_type: "USB",
  capability: "HTML",
  paper_width_mm: 210,
  is_default: false,
  status: "ACTIVE",
  connection_config: {},
  last_seen_at: null,
  created_at: "",
  updated_at: "",
  ...overrides,
});

try {
  const { renderInvoiceHtml } = await server.ssrLoadModule(
    "/src/features/printing/utils/invoiceTemplate.ts",
  );
  const { normalizePayloadForPrinter } = await server.ssrLoadModule(
    "/src/features/printing/engine/printerIdentity.ts",
  );

  const hpPortrait = {
    ...payload,
    rendering: { ...payload.rendering, paper_format: "A4", paper_width_mm: 210, orientation: "PORTRAIT" },
  };
  const portraitHtml = renderInvoiceHtml(hpPortrait);
  assert.match(portraitHtml, /size: A4 portrait/);
  assert.match(portraitHtml, /class="document-a4"/);
  assert.match(portraitHtml, /width: 186mm/);
  assert.match(portraitHtml, /min-height: 273mm/);
  assert.doesNotMatch(portraitHtml, /size: 80mm/);

  const landscapeHtml = renderInvoiceHtml({
    ...hpPortrait,
    rendering: { ...hpPortrait.rendering, orientation: "LANDSCAPE" },
  });
  assert.match(landscapeHtml, /size: A4 landscape/);
  assert.match(landscapeHtml, /width: 273mm/);
  assert.match(landscapeHtml, /min-height: 186mm/);

  const thermal58Html = renderInvoiceHtml({
    ...hpPortrait,
    rendering: { ...hpPortrait.rendering, paper_format: "THERMAL_58", paper_width_mm: 58, orientation: "PORTRAIT" },
  });
  assert.match(thermal58Html, /size: 58mm \d+mm/);
  assert.doesNotMatch(thermal58Html, /document-a4/);
  assert.doesNotMatch(thermal58Html, /size: A4/);

  const thermal80Html = renderInvoiceHtml({
    ...hpPortrait,
    rendering: { ...hpPortrait.rendering, paper_format: "THERMAL_80", paper_width_mm: 80, orientation: "PORTRAIT" },
  });
  assert.match(thermal80Html, /size: 80mm \d+mm/);
  assert.doesNotMatch(thermal80Html, /document-a4/);

  const hpLandscapePrinter = printer({
    paper_width_mm: 210,
    connection_config: { orientation: "LANDSCAPE" },
  });
  const hpFromPortrait = normalizePayloadForPrinter(hpPortrait, hpLandscapePrinter);
  assert.equal(hpFromPortrait.rendering.paper_format, "A4");
  assert.equal(hpFromPortrait.rendering.orientation, "LANDSCAPE");
  assert.match(renderInvoiceHtml(hpFromPortrait), /size: A4 landscape/);
  assert.doesNotMatch(renderInvoiceHtml(hpFromPortrait), /THERMAL|size: 80mm/);

  const xp80Printer = printer({ paper_width_mm: 80, capability: "ESC_POS" });
  const xpFromA4 = normalizePayloadForPrinter(hpPortrait, xp80Printer);
  assert.equal(xpFromA4.rendering.paper_format, "THERMAL_80");
  assert.equal(xpFromA4.rendering.paper_width_mm, 80);
  assert.match(renderInvoiceHtml(xpFromA4), /size: 80mm \d+mm/);
  assert.doesNotMatch(renderInvoiceHtml(xpFromA4), /document-a4|size: A4/);

  const hpFromThermal = normalizePayloadForPrinter(
    { ...hpPortrait, rendering: { ...hpPortrait.rendering, paper_format: "THERMAL_80", paper_width_mm: 80 } },
    hpLandscapePrinter,
  );
  assert.equal(hpFromThermal.rendering.paper_format, "A4");
  assert.equal(hpFromThermal.rendering.orientation, "LANDSCAPE");
  assert.match(renderInvoiceHtml(hpFromThermal), /size: A4 landscape/);
  assert.doesNotMatch(renderInvoiceHtml(hpFromThermal), /size: 80mm/);

  console.log("print-layout-check: 7 tests OK");
} finally {
  await server.close();
}
