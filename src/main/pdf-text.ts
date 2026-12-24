// pdf.js creates a DOMMatrix when it loads, but only drawing uses it. The real
// one comes from @napi-rs/canvas, a native package the app doesn't ship.
class DOMMatrixStub {}

export async function readPdfText(data: Buffer): Promise<string> {
  (globalThis as any).DOMMatrix ??= DOMMatrixStub;
  // Sets globalThis.pdfjsWorker, so pdf.js doesn't look for the worker file.
  // @ts-expect-error pdfjs-dist has no types for its worker
  await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  const { PDFParse } = await import("pdf-parse");

  // Without pageJoiner "", a scanned PDF would "contain" its page numbers.
  const result = await new PDFParse({ data }).getText({ pageJoiner: "" });
  return result.text;
}
