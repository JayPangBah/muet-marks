// Browser-only helpers: turn uploaded photos or PDFs into page images, then into
// base64 JPEG halves small enough to send in one request (Vercel allows about 4.5 MB).

export type Page = { blob: Blob; url: string; name: string };

const MAX_BODY_B64 = 3_900_000;

function canvasOf(w: number, h: number) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const x = cv.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
  return [cv, x] as const;
}
const toBlob = (cv: HTMLCanvasElement, q = 0.86) =>
  new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", q));

let pdfjs: any = null;
async function loadPdf() {
  if (pdfjs) return pdfjs;
  const mod: any = await import("pdfjs-dist");
  mod.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  pdfjs = mod;
  return mod;
}

export const isAccepted = (f: File) => /^image\/(jpeg|png|webp)$/.test(f.type) || f.type === "application/pdf" || /\.pdf$/i.test(f.name);

/** One page image per photo, or per PDF page, at most 2400 px on the long side. */
export async function fileToPages(file: File): Promise<Page[]> {
  const out: Page[] = [];
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    const lib = await loadPdf();
    const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    for (let i = 1; i <= pdf.numPages; i++) {
      const pg = await pdf.getPage(i);
      const v0 = pg.getViewport({ scale: 1 });
      const vp = pg.getViewport({ scale: Math.min(4, 2400 / Math.max(v0.width, v0.height)) });
      const [cv, ctx] = canvasOf(Math.round(vp.width), Math.round(vp.height));
      await pg.render({ canvasContext: ctx, viewport: vp }).promise;
      const blob = await toBlob(cv);
      out.push({ blob, url: URL.createObjectURL(blob), name: `${file.name} · page ${i}` });
    }
  } else {
    const bmp = await createImageBitmap(file);
    const sc = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const [cv, ctx] = canvasOf(Math.round(bmp.width * sc), Math.round(bmp.height * sc));
    ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await toBlob(cv);
    out.push({ blob, url: URL.createObjectURL(blob), name: file.name });
  }
  return out;
}

async function b64(blob: Blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Split each page into overlapping top and bottom halves (easier to read), shrinking until the batch fits. */
export async function pagesToImages(pages: Page[]): Promise<{ images: string[]; split: boolean }> {
  const split = pages.length <= 8;
  const bitmaps = await Promise.all(pages.map((p) => createImageBitmap(p.blob)));
  for (const [longSide, q] of [[1600, 0.8], [1400, 0.7], [1200, 0.62], [1000, 0.55]] as const) {
    const images: string[] = [];
    for (const bmp of bitmaps) {
      const w = bmp.width, h = bmp.height;
      const parts = split ? [[0, Math.round(h * 0.53)], [Math.round(h * 0.47), h]] : [[0, h]];
      for (const [y0, y1] of parts) {
        const ph = y1 - y0, sc = Math.min(1, longSide / Math.max(w, ph));
        const [cv, ctx] = canvasOf(Math.round(w * sc), Math.round(ph * sc));
        ctx.drawImage(bmp, 0, y0, w, ph, 0, 0, cv.width, cv.height);
        images.push(await b64(await toBlob(cv, q)));
      }
    }
    if (images.reduce((a, s) => a + s.length, 0) <= MAX_BODY_B64 && images.every((s) => s.length <= 1_550_000)) return { images, split };
  }
  throw new Error("too_big");
}
