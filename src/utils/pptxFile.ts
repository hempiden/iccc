import type pptxgen from 'pptxgenjs';

/** pptxgenjs is large, so it is downloaded only when someone exports a deck. */
export async function newPresentation(): Promise<pptxgen> {
  const { default: PptxGenJS } = await import('pptxgenjs');
  return new PptxGenJS();
}

/**
 * Characters XML 1.0 does not allow. Survey comments copied from Excel often carry
 * them (a vertical tab for a line break inside a cell, stray control codes), and one
 * of them is enough for PowerPoint to refuse the whole file.
 */
// eslint-disable-next-line no-control-regex
const NOT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** Line-break-like codes become spaces; the rest are dropped. */
export function cleanXmlText(text: string): string {
  return text.replace(/[\u000B\u000C]/g, ' ').replace(NOT_XML, '');
}

/** Returns the .pptx with every XML part cleaned of characters PowerPoint can't read. */
export async function cleanPptx(data: ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(data);
  const parts = Object.keys(zip.files).filter(name => /\.(xml|rels)$/.test(name));
  for (const name of parts) {
    const xml = await zip.file(name)!.async('string');
    const clean = cleanXmlText(xml);
    if (clean !== xml) zip.file(name, clean);
  }
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

/** Builds the file, cleans it, and starts the download in the browser. */
export async function savePresentation(pres: pptxgen, fileName: string): Promise<void> {
  const raw = (await pres.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
  const bytes = await cleanPptx(raw);
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.pptx') ? fileName : `${fileName}.pptx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
