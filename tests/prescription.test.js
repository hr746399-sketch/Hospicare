import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { renderPrescription } from "../Server-Side/prescription-pdf.js";
test("A4 prescription handles missing earlier details and multiple medicine pages", async () => {
  const rx = {
    _id: "DEMO-0001",
    legacy: true,
    createdAt: new Date(),
    header: {},
    medicines: [{ name: "Example", dosage: "Example", duration: "Example" }],
  };
  const first = await PDFDocument.load(await renderPrescription(rx));
  assert.equal(first.getPageCount(), 1);
  assert.equal(Math.round(first.getPage(0).getWidth()), 595);
  rx.header.hospital = "Sample Hospital";
  rx.medicines = Array.from({ length: 30 }, (_, i) => ({
    ...rx.medicines[0],
    name: "Test " + i,
    instructions: "नमूना ".repeat(10),
  }));
  const long = await PDFDocument.load(await renderPrescription(rx));
  assert.ok(long.getPageCount() > 1);
});
