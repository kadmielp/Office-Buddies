import assert from "node:assert/strict";
import { test } from "node:test";

import { readPdfText } from "./pdf-text";

function makePdf(content: string): Buffer {
  return Buffer.from(`%PDF-1.4
1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj
2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj
3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>> endobj
4 0 obj <</Length ${content.length}>> stream
${content}
endstream endobj
5 0 obj <</Type/Font/Subtype/Type1/BaseFont/Helvetica>> endobj
trailer <</Root 1 0 R>>
%%EOF`);
}

// The test bundle can't load @napi-rs/canvas either, like the packaged app.
test("PDF text is read without the native canvas package", async () => {
  const pdf = makePdf("BT /F1 24 Tf 50 200 Td (Hello Clippy) Tj ET");
  assert.equal((await readPdfText(pdf)).trim(), "Hello Clippy");
});

test("A PDF without text gives no text, not page numbers", async () => {
  const pdf = makePdf("50 50 100 100 re f");
  assert.equal((await readPdfText(pdf)).trim(), "");
});
