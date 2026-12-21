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

// Reconstruct readable lines preserving printed Y-order
function buildPageLines(textItems) {
  const buckets = [];
  for (const item of textItems) {
    const str = (item.str || "").trim();
    if (!str) continue;
    const x = item.transform ? item.transform[4] : 0;
    const y = item.transform ? Math.round(item.transform[5]) : 0;
    let bucket = buckets.find((b) => Math.abs(b.y - y) <= 4);
    if (!bucket) {
      bucket = { y, parts: [] };
      buckets.push(bucket);
    }
    bucket.parts.push({ x, str });
  }
  buckets.sort((a, b) => b.y - a.y);
  return buckets.map((b) => {
    b.parts.sort((p, q) => p.x - q.x);
    return b.parts.map((p) => p.str).join(" ").replace(/\s+/g, " ").trim();
  });
}

function stripLeadingLineNumber(line) {
  // Matches printed Cell Press line numbers like "38 Effective immune..."
  const m = line.match(/^(\d{1,5})\s+(.+)$/);
  if (m) {
    const num = parseInt(m[1], 10);
    if (num >= 1 && num <= 9999) {
      return { lineNum: num, text: m[2] };
    }
  }
  return { lineNum: null, text: line };
}

function isPureHeading(text) {
  const t = text.trim();
  const exact = [
    "Highlights",
    "Summary",
    "Abstract",
    "Introduction",
    "Results",
    "Discussion",
    "Conclusion",
    "Conclusions",
    "STAR Methods",
    "STAR★METHODS",
    "STAR*METHODS",
    "Key Resources Table",
    "KEY RESOURCES TABLE",
    "Method Details",
    "METHOD DETAILS",
    "Quantification and Statistical Analysis",
    "QUANTIFICATION AND STATISTICAL ANALYSIS",
    "Resource Availability",
    "RESOURCE AVAILABILITY",
    "Acknowledgments",
    "ACKNOWLEDGMENTS",
    "Acknowledgements",
    "Author Contributions",
    "AUTHOR CONTRIBUTIONS",
    "Declaration of Interests",
    "DECLARATION OF INTERESTS",
    "Reference",
    "REFERENCE",
    "References",
    "REFERENCES",
    "Additional Resources",
    "ADDITIONAL RESOURCES",
    "Figure Legends",
    "Figure legends",
    "Supplemental Figure Legends",
  ];
  return exact.some((h) => h.toLowerCase() === t.toLowerCase());
}

export async function isCombinedManuscriptPdf(file) {
  try {
    const pdfjs = await getPdfJs();
    const data = new Uint8Array(await file.arrayBuffer());
    const doc = await pdfjs.getDocument({ data }).promise;
    if (doc.numPages < 8) return false;

    const samplePages = [1, Math.min(2, doc.numPages), Math.min(4, doc.numPages), Math.min(6, doc.numPages)];
    let score = 0;
    for (const pNum of samplePages) {
      const page = await doc.getPage(pNum);
      const tc = await page.getTextContent();
      const txt = tc.items.map((it) => it.str || "").join(" ");
      if (/--Manuscript Draft--/i.test(txt)) score += 3;
      if (/Cell Press|Cancer Cell|Molecular Cell|Immunity|Neuron|Cell Host/i.test(txt)) score += 2;
      if (/Response to reviewers|Point-by-point/i.test(txt)) score += 2;
      if (/Editorial Manager/i.test(txt)) score += 2;
    }
    if (score >= 2) return true;

    // Also scan for standalone "Figure1"/"Supplemental Figure" pages in the back half
    const checkStart = Math.max(1, Math.floor(doc.numPages * 0.55));
    let figHits = 0;
    for (let p = checkStart; p <= doc.numPages && figHits < 2; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const flat = tc.items.map((it) => it.str || "").join(" ").replace(/\s+/g, " ").trim();
      if (/^(?:Figure|Supplemental\s+Figure|Supplementary\s+Figure)\s*\d+$/i.test(flat)) {
        figHits++;
      }
    }
    return figHits >= 2;
  } catch {
    return false;
  }
}

export async function renderCellPdfPage(doc, pageNum, targetWidth = 1800) {
  const page = await doc.getPage(pageNum);
  const vp1 = page.getViewport({ scale: 1 });
  const scale = Math.min(3.2, Math.max(1.8, targetWidth / Math.max(vp1.width, 400)));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext("2d");
  await page.render({ canvasContext: ctx, viewport }).promise;
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  return {
    url: URL.createObjectURL(blob),
    width: canvas.width,
    height: canvas.height,
  };
}

export async function parseCellCombinedPdf(file, onProgress = null) {
  const pdfjs = await getPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const pdfUrl = URL.createObjectURL(file);
  const doc = await pdfjs.getDocument({ data }).promise;
  const numPages = doc.numPages;

  // Pass 1: Extract text lines & classify every page quickly
  const pages = [];
  for (let p = 1; p <= numPages; p++) {
    if (onProgress && (p === 1 || p % 5 === 0 || p === numPages)) {
      onProgress(`Scanning ${file.name} (page ${p}/${numPages})...`);
    }
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const lines = buildPageLines(tc.items);
    const flat = lines.join(" ").trim();
    const compact = flat.replace(/\s+/g, " ");

    let role = "unknown";
    let figNum = null;
    let tableLabel = null;
    let tableLink = null;

    if (p === 1 && /--Manuscript Draft--|Manuscript Number/i.test(compact)) {
      role = "cover";
    } else if (/^Table\s*S(\d+)\b.*access\/download/i.test(compact) || /Click here to access\/download.*(?:Table|Spreadsheet).*\.xlsx/i.test(compact)) {
      role = "table_link";
      const tm = compact.match(/Table\s*S?(\d+)/i);
      tableLabel = tm ? `Table S${tm[1]}` : `Supplemental Table (p.${p})`;
      try {
        const annots = await page.getAnnotations();
        const link = annots.find((a) => a.url);
        if (link) tableLink = link.url;
      } catch {
        // ignore
      }
    } else if (/^(?:Supplemental|Supplementary)\s+Figure\s*(\d+)$/i.test(compact)) {
      role = "figure_supp";
      figNum = parseInt(compact.match(/(\d+)$/)[1], 10);
    } else if (/^(?:Figure|Fig\.?)\s*(\d+)$/i.test(compact)) {
      role = "figure_main";
      figNum = parseInt(compact.match(/(\d+)$/)[1], 10);
    } else if (/CELL PRESS DECLARATION OF INTERESTS/i.test(compact) || /^Advisory\/management and consulting positions/i.test(compact)) {
      role = "declaration";
    } else if (/Response to reviewers['’]?\s*comments|Point-by-point response/i.test(compact.slice(0, 220))) {
      role = "rebuttal";
    } else if (/^Dear\s+[A-Z][a-z]+[,:]/i.test(compact.slice(0, 80)) && p <= 8) {
      role = "cover_letter";
    }

    pages.push({ pageNum: p, lines, compact, role, figNum, tableLabel, tableLink });
  }

  // Pass 2: Infer continuous zones (cover, cover_letter, rebuttal, manuscript, figure pages sandwiched between labeled figures)
  let firstMainFigIdx = pages.findIndex((x) => x.role === "figure_main");
  let firstSuppFigIdx = pages.findIndex((x) => x.role === "figure_supp");
  let firstTableIdx = pages.findIndex((x) => x.role === "table_link");
  let firstDeclIdx = pages.findIndex((x) => x.role === "declaration");
  const backStart = [firstMainFigIdx, firstSuppFigIdx, firstTableIdx, firstDeclIdx]
    .filter((i) => i >= 0)
    .reduce((min, v) => Math.min(min, v), numPages);

  // Detect any vector-only Supplemental Figure 1 sitting between last main figure and Supplemental Figure 2
  if (firstSuppFigIdx > 0) {
    const prev = pages[firstSuppFigIdx - 1];
    if (prev.role === "unknown" && prev.compact.length < 1500) {
      const s2Num = pages[firstSuppFigIdx].figNum;
      if (s2Num === 2) {
        prev.role = "figure_supp";
        prev.figNum = 1;
        firstSuppFigIdx = firstSuppFigIdx - 1;
      }
    }
  }

  // Propagate cover -> cover_letter -> rebuttal -> manuscript before backmatter
  let activeZone = "cover";
  for (let i = 0; i < backStart; i++) {
    const pg = pages[i];
    if (pg.role === "cover_letter") {
      activeZone = "cover_letter";
    } else if (pg.role === "rebuttal") {
      activeZone = "rebuttal";
    } else if (pg.role === "unknown" && activeZone !== "manuscript" && pg.pageNum > 3) {
      const hasLinkedRefsBanner = /Click here to view linked References/i.test(pg.compact);
      const hasSeqLines123 =
        pg.lines.some((ln) => /^1\s+\S{3,}/.test(ln)) &&
        pg.lines.some((ln) => /^2\s+\S+/.test(ln)) &&
        pg.lines.some((ln) => /^3\s+\S+/.test(ln));
      const looksLikeRefsOnly =
        pg.lines.some((ln) => /^\d+\.\s+[A-Z][a-z]+,\s+[A-Z]\./.test(ln)) &&
        !hasLinkedRefsBanner;
      const hasMainHeading = pg.lines.some((ln) =>
        /^(?:\d+\s+)?(?:Highlights|Summary|Introduction)\b/i.test(ln)
      );
      if (hasLinkedRefsBanner || (hasSeqLines123 && !looksLikeRefsOnly) || (hasMainHeading && pg.pageNum > 6)) {
        activeZone = "manuscript";
      }
    }

    if (pg.role === "unknown") pg.role = activeZone;
  }

  // Build structured paragraphs for main manuscript, rebuttal, and cover letter
  const paragraphs = [];
  const suppParagraphs = [];
  const legends = {};
  const suppLegends = {};
  const references = [];
  const tableLinks = [];
  const figures = [];

  let detectedTitle = file.name.replace(/\.pdf$/i, "");
  // Try grabbing title from page 1 "--Manuscript Draft--" block
  if (pages[0]?.compact) {
    const tm = pages[0].compact.match(/(?:Cancer Cell|Cell|Molecular Cell|Immunity|Neuron|Cell Reports|Cell Metabolism)\s+(.+?)\s+--Manuscript Draft--/i);
    if (tm && tm[1].length > 10) detectedTitle = tm[1].trim();
  }

  let currentSecId = "frontmatter";
  let currentSecTitle = "Manuscript Info";
  let activeLegendBucket = null;
  let activeLegendIsSupp = false;
  let inReferences = false;

  const pushPara = (targetArr, text, kind, secId, secTitle, gutterId) => {
    const clean = text.trim();
    if (!clean) return;
    targetArr.push({
      id: gutterId || `P${targetArr.length + 1}`,
      kind,
      sectionId: secId,
      sectionTitle: secTitle,
      text: clean,
      runs: [{ text: clean, bold: kind.includes("heading"), italic: false, sup: false, sub: false }],
    });
  };

  // Add Cover / Response to Reviewers into Supplementary side panel AND keep quick jump in main reader
  let addedRebuttalHeading = false;
  let addedCoverHeading = false;
  let addedTitle = false;

  for (const pg of pages) {
    if (pg.role === "cover") {
      if (!addedCoverHeading) {
        pushPara(suppParagraphs, "Editorial Manager Cover & Metadata", "section_heading", "cover_info", "Cover & Metadata", `p${pg.pageNum}`);
        addedCoverHeading = true;
      }
      pushPara(suppParagraphs, `[Page ${pg.pageNum}] ${pg.compact}`, "body", "cover_info", "Cover & Metadata", `p${pg.pageNum}`);
      continue;
    }

    if (pg.role === "cover_letter") {
      if (pg.pageNum === pages.find((x) => x.role === "cover_letter")?.pageNum) {
        pushPara(suppParagraphs, "Cover Letter", "section_heading", "cover_letter", "Cover Letter", `p${pg.pageNum}`);
      }
      pushPara(suppParagraphs, `[Page ${pg.pageNum}] ${pg.compact}`, "body", "cover_letter", "Cover Letter", `p${pg.pageNum}`);
      continue;
    }

    if (pg.role === "rebuttal") {
      if (!addedRebuttalHeading) {
        pushPara(suppParagraphs, "Response to Reviewers", "section_heading", "rebuttal", "Response to Reviewers", `p${pg.pageNum}`);
        addedRebuttalHeading = true;
      }
      pushPara(suppParagraphs, `[Page ${pg.pageNum}] ${pg.compact}`, "body", "rebuttal", "Response to Reviewers", `p${pg.pageNum}`);
      continue;
    }

    if (pg.role === "table_link") {
      tableLinks.push({
        label: pg.tableLabel,
        pageNum: pg.pageNum,
        url: pg.tableLink,
        text: pg.compact,
      });
      continue;
    }

    if (pg.role === "figure_main" || pg.role === "figure_supp") {
      const isSupp = pg.role === "figure_supp";
      const n = pg.figNum || (figures.filter((f) => f.kind === (isSupp ? "supplementary" : "main")).length + 1);
      figures.push({
        id: isSupp ? `figs${n}` : `fig${n}`,
        number: n,
        kind: isSupp ? "supplementary" : "main",
        label: isSupp ? `Figure S${n}` : `Figure ${n}`,
        fileName: `${file.name} (p.${pg.pageNum})`,
        image: "", // rendered lazily when opened!
        pdf: pdfUrl,
        pdfPage: pg.pageNum,
        searchText: pg.compact,
        legendParagraphs: [],
        _lazyDoc: doc,
      });
      continue;
    }

    if (pg.role === "declaration") {
      continue;
    }

    // Main manuscript lines -> preserve line numbers & detect headings/legends/references
    if (!addedTitle) {
      pushPara(paragraphs, detectedTitle, "title", "frontmatter", "Title", `p${pg.pageNum}`);
      addedTitle = true;
    }

    let blockText = "";
    let blockStartLine = null;
    let blockPage = pg.pageNum;
    let currentRefNum = null;

    const flushBlock = () => {
      if (!blockText.trim()) return;
      const txt = blockText.trim();
      const gid = blockStartLine ? `L${blockStartLine}` : `p${blockPage}`;

      // Legend detection (handle both "Figure 1." and "Figure S1." even with inline line numbers)
      const legMain = txt.match(/^(?:Figure|Fig\.?)\s+(\d+)\.\s+/i);
      const legSupp = txt.match(/^(?:Figure|Fig\.?|Supplemental\s+Figure|Supplementary\s+Figure)\s+S?(\d+)\.\s+/i);
      const isExplicitSupp = /^(?:Figure|Fig\.?)\s+S\d+\./i.test(txt) || /^(?:Supplemental|Supplementary)\s+Figure/i.test(txt);

      if (inReferences) {
        const refMatch = txt.match(/^(\d{1,3})\.\s+(.+)$/);
        if (refMatch) {
          const rNum = parseInt(refMatch[1], 10);
          references.push({ num: rNum, text: refMatch[2].trim(), raw: txt });
        } else if (currentRefNum !== null) {
          references.push({ num: currentRefNum, text: txt, raw: `${currentRefNum}. ${txt}` });
        }
        pushPara(paragraphs, txt, "reference", "references", "References", gid);
        currentRefNum = null;
      } else if (isExplicitSupp && legSupp) {
        activeLegendIsSupp = true;
        activeLegendBucket = `figs${legSupp[1]}`;
        if (!suppLegends[activeLegendBucket]) {
          suppLegends[activeLegendBucket] = { id: activeLegendBucket, label: `Figure S${legSupp[1]}`, paragraphs: [] };
        }
        suppLegends[activeLegendBucket].paragraphs.push({
          runs: [{ text: txt, bold: false, italic: false, sup: false, sub: false }],
        });
        pushPara(paragraphs, txt, "figure_legend", "figure_legends", "Figure legends", gid);
      } else if (legMain) {
        activeLegendIsSupp = false;
        activeLegendBucket = `fig${legMain[1]}`;
        if (!legends[activeLegendBucket]) {
          legends[activeLegendBucket] = { id: activeLegendBucket, label: `Figure ${legMain[1]}`, paragraphs: [] };
        }
        legends[activeLegendBucket].paragraphs.push({
          runs: [{ text: txt, bold: false, italic: false, sup: false, sub: false }],
        });
        pushPara(paragraphs, txt, "figure_legend", "figure_legends", "Figure legends", gid);
      } else {
        if (activeLegendBucket && currentSecId === "figure_legends") {
          const targetMap = activeLegendIsSupp ? suppLegends : legends;
          if (targetMap[activeLegendBucket]) {
            targetMap[activeLegendBucket].paragraphs.push({
              runs: [{ text: txt, bold: false, italic: false, sup: false, sub: false }],
            });
          }
        }
        pushPara(paragraphs, txt, "body", currentSecId, currentSecTitle, gid);
      }
      blockText = "";
      blockStartLine = null;
    };

    for (const rawLine of pg.lines) {
      const { lineNum, text } = stripLeadingLineNumber(rawLine);
      if (!text) continue;

      if (isPureHeading(text)) {
        flushBlock();
        const lower = text.toLowerCase();
        inReferences = lower === "references" || lower === "reference";
        if (lower.includes("figure legend")) {
          currentSecId = "figure_legends";
          currentSecTitle = "Figure legends";
        } else if (lower.includes("star") && lower.includes("method")) {
          currentSecId = "methods";
          currentSecTitle = "STAR Methods";
          activeLegendBucket = null;
        } else if (lower.includes("key resources")) {
          currentSecId = "key_resources";
          currentSecTitle = "Key Resources Table";
          activeLegendBucket = null;
        } else if (inReferences) {
          currentSecId = "references";
          currentSecTitle = "References";
          activeLegendBucket = null;
        } else {
          currentSecId = lower.replace(/[^a-z0-9]+/g, "_");
          currentSecTitle = text;
          activeLegendBucket = null;
        }
        pushPara(paragraphs, text, "section_heading", currentSecId, currentSecTitle, lineNum ? `L${lineNum}` : `p${pg.pageNum}`);
        continue;
      }

      if (inReferences) {
        const startRef = text.match(/^(\d{1,3})\.\s+(\S.*)$/);
        if (startRef) {
          flushBlock();
          currentRefNum = parseInt(startRef[1], 10);
          blockStartLine = lineNum;
          blockText = text;
          continue;
        }
        blockText += (blockText ? " " : "") + text;
        continue;
      }

      if (/^(?:Figure|Fig\.?|Supplemental\s+Figure|Supplementary\s+Figure)\s+S?\d+\./i.test(text)) {
        flushBlock();
        currentSecId = "figure_legends";
        currentSecTitle = "Figure legends";
      }

      if (blockStartLine === null && lineNum !== null) blockStartLine = lineNum;
      blockText += (blockText ? " " : "") + text;

      if (!activeLegendBucket && blockText.length > 520 && /[.!?]$/.test(text)) {
        flushBlock();
      }
    }
    flushBlock();
  }

  // Sort figures cleanly
  figures.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "main" ? -1 : 1;
    return a.number - b.number || a.pdfPage - b.pdfPage;
  });

  // Pair extracted legends directly onto figures
  for (const fig of figures) {
    const legObj = fig.kind === "main" ? legends[fig.id] : suppLegends[fig.id];
    if (legObj?.paragraphs?.length) fig.legendParagraphs = legObj.paragraphs;
  }

  // Pre-render the first figure immediately so the light-table is crisp on load
  if (figures[0]) {
    if (onProgress) onProgress(`Rendering ${figures[0].label}...`);
    const rendered = await renderCellPdfPage(doc, figures[0].pdfPage);
    figures[0].image = rendered.url;
    figures[0].width = rendered.width;
    figures[0].height = rendered.height;
    figures[0].objectUrls = [rendered.url];
  }

  // Build synthetic Table index from extracted Supplemental Table link pages
  const tables = [];
  if (tableLinks.length) {
    tables.push({
      id: "Cell_Supplemental_Tables_Index",
      fileName: file.name,
      title: `Supplemental table links found in ${file.name}`,
      headers: ["Table", "PDF Page", "Download Link / Notice"],
      rows: tableLinks.map((t) => [t.label, `Page ${t.pageNum}`, t.url || t.text]),
      rowCount: tableLinks.length,
      notes: [
        "Cell Press combined PDFs embed Excel tables as download placeholder pages. Download the .xlsx files from the links above and drop them into this workbench to explore them interactively.",
      ],
    });
  }

  return {
    manuscript: {
      fileName: file.name,
      title: detectedTitle,
      paragraphs,
      legends,
      references,
      isCellCombined: true,
    },
    supplementary: {
      fileName: `${file.name} (Cover & Rebuttal)`,
      paragraphs: suppParagraphs.length
        ? suppParagraphs
        : [
            {
              id: "P1",
              kind: "body",
              sectionId: "overview",
              sectionTitle: "Overview",
              text: "No separate Cover Letter or Response to Reviewers section was detected in this combined PDF.",
              runs: [{ text: "No separate Cover Letter or Response to Reviewers section was detected in this combined PDF.", bold: false, italic: false, sup: false, sub: false }],
            },
          ],
      legends: suppLegends,
    },
    tables,
    figures,
    pdfUrl,
    isDemo: false,
    isCellCombined: true,
    pageCount: numPages,
  };
}
