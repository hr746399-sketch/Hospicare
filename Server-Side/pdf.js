import { PDFDocument } from "pdf-lib";
export async function readablePdf(buffer) {
  if (
    !buffer ||
    buffer.subarray(0, 5).toString() !== "%PDF-" ||
    !buffer.subarray(-1024).includes(Buffer.from("%%EOF"))
  )
    return false;
  try {
    const p = await PDFDocument.load(buffer, {
      throwOnInvalidObject: true,
      updateMetadata: false,
    });
    return !p.isEncrypted && p.getPageCount() > 0;
  } catch {
    return false;
  }
}
