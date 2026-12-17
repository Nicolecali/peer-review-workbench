let pdfjsReady = null;

async function getPdfJs() {
  if (!pdfjsReady) {
    pdfjsReady = import("../vendor/pdf.min.mjs").then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.min.mjs", import.meta.url).href;
      return mod;
    });
  }
  return pdfjsReady;
}

function inferFigureMeta(fileName, pageNum, totalPages, forcedKind = null) {
  const base = fileName.replace(/\.pdf$/i, "");
  const isSuppName = /(?:supp|extended|ed[-_\s]?fig|fig[-_\s]?s\d|si[-_\s])/i.test(base);
  const kind = forcedKind || (isSuppName ? "supplementary" : "main");

  if (totalPages > 1) {
    if (kind === "supplementary") {
      return {
        id: `figs${pageNum}`,
        number: pageNum,
        kind: "supplementary",
        label: `Figure S${pageNum}`,
      };
    }
    return {
      id: `fig${pageNum}`,
      number: pageNum,
      kind: "main",
      label: `Figure ${pageNum}`,
    };
  }

  const sMatch = base.match(/s(\d+)/i);
  const mMatch = base.match(/(\d+)/);
  if (kind === "supplementary" && sMatch) {
    const n = parseInt(sMatch[1], 10);
    return { id: `figs${n}`, number: n, kind: "supplementary", label: `Figure S${n}` };
  }
  if (mMatch) {
    const n = parseInt(mMatch[1], 10);
    return {
      id: kind === "supplementary" ? `figs${n}` : `fig${n}`,
      number: n,
      kind,
      label: kind === "supplementary" ? `Figure S${n}` : `Figure ${n}`,
    };
  }

  return {
    id: `fig_${base.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
    number: 999,
    kind,
    label: base,
  };
}

export async function parseFigurePdfFile(file, forcedKind = null, onProgress = null) {
  const pdfjs = await getPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const pdfUrl = URL.createObjectURL(file);
  const doc = await pdfjs.getDocument({ data }).promise;
  const totalPages = doc.numPages;

  const figures = [];
  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    if (onProgress) onProgress(`Rendering ${file.name} (${pageNum}/${totalPages})`);
    const page = await doc.getPage(pageNum);
    const viewport1x = page.getViewport({ scale: 1 });
    // Target crisp ~2000px width while capping extreme sizes
    const targetScale = Math.min(3.5, Math.max(2.0, 2000 / Math.max(viewport1x.width, 400)));
    const viewport = page.getViewport({ scale: targetScale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    await page.render({ canvasContext: ctx, viewport }).promise;

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const imageUrl = URL.createObjectURL(blob);

    let searchText = "";
    try {
      const tc = await page.getTextContent();
      searchText = tc.items.map((it) => it.str || "").join(" ").replace(/\s+/g, " ").trim();
    } catch {
      searchText = "";
    }

    const meta = inferFigureMeta(file.name, pageNum, totalPages, forcedKind);
    figures.push({
      ...meta,
      fileName: file.name,
      image: imageUrl,
      pdf: pdfUrl,
      pdfPage: pageNum,
      width: canvas.width,
      height: canvas.height,
      searchText,
      objectUrls: [imageUrl],
    });
  }

  return figures;
}

export async function parseManuscriptPdfFile(file) {
  const pdfjs = await getPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const paragraphs = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const lines = [];
    let currentLine = "";
    let lastY = null;
    for (const item of tc.items) {
      const y = item.transform ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = item.str || "";
      } else {
        currentLine += (currentLine && item.str ? " " : "") + (item.str || "");
      }
      lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    const pageHeader = {
      id: `P${paragraphs.length + 1}`,
      kind: "subsection_heading",
      sectionId: "pdf_pages",
      sectionTitle: "PDF Manuscript Pages",
      text: `Page ${p}`,
      runs: [{ text: `Page ${p}`, bold: true, italic: false, sup: false, sub: false }],
    };
    paragraphs.push(pageHeader);

    // Group lines into readable blocks per page
    const chunkText = lines.join(" ").replace(/\s+/g, " ").trim();
    if (chunkText) {
      paragraphs.push({
        id: `P${paragraphs.length + 1}`,
        kind: "body",
        sectionId: "pdf_pages",
        sectionTitle: "PDF Manuscript Pages",
        text: chunkText,
        runs: [{ text: chunkText, bold: false, italic: false, sup: false, sub: false }],
      });
    }
  }

  return {
    fileName: file.name,
    title: file.name.replace(/\.pdf$/i, ""),
    paragraphs,
    legends: {},
    references: [],
    inlineTables: [],
  };
}

export async function parseImageFigureFile(file) {
  const url = URL.createObjectURL(file);
  const base = file.name.replace(/\.(png|jpe?g|webp|svg)$/i, "");
  const isSupp = /(?:supp|extended|fig[-_\s]?s\d)/i.test(base);
  const m = base.match(/(\d+)/);
  const num = m ? parseInt(m[1], 10) : 999;
  const kind = isSupp ? "supplementary" : "main";
  const id = isSupp ? `figs${num}` : `fig${num}`;
  const label = isSupp ? `Figure S${num}` : m ? `Figure ${num}` : base;

  return {
    id,
    number: num,
    kind,
    label,
    fileName: file.name,
    image: url,
    pdf: url,
    pdfPage: 1,
    searchText: "",
    objectUrls: [url],
  };
}
