const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function getAttr(el, localName) {
  if (!el) return "";
  return el.getAttributeNS(W_NS, localName) || el.getAttribute(`w:${localName}`) || "";
}

function getChildrenByTag(parent, localName) {
  const out = [];
  for (const child of parent.children) {
    if (child.localName === localName) out.push(child);
  }
  return out;
}

function parseStyleMap(stylesXml) {
  const map = new Map();
  if (!stylesXml) return map;
  const doc = new DOMParser().parseFromString(stylesXml, "application/xml");
  const styles = doc.getElementsByTagNameNS(W_NS, "style");
  for (const st of styles) {
    const id = getAttr(st, "styleId");
    const nameEl = getChildrenByTag(st, "name")[0];
    const name = nameEl ? getAttr(nameEl, "val") : id;
    if (id) map.set(id, name);
  }
  return map;
}

function extractRuns(pEl) {
  const runs = [];

  const pushRun = (text, fmt) => {
    if (!text) return;
    const last = runs[runs.length - 1];
    if (
      last &&
      last.bold === fmt.bold &&
      last.italic === fmt.italic &&
      last.sup === fmt.sup &&
      last.sub === fmt.sub
    ) {
      last.text += text;
    } else {
      runs.push({ text, ...fmt });
    }
  };

  const processRunEl = (rEl) => {
    const rPr = getChildrenByTag(rEl, "rPr")[0];
    const fmt = { bold: false, italic: false, sup: false, sub: false };
    if (rPr) {
      const b = getChildrenByTag(rPr, "b")[0];
      if (b && getAttr(b, "val") !== "0" && getAttr(b, "val") !== "false") fmt.bold = true;
      const i = getChildrenByTag(rPr, "i")[0];
      if (i && getAttr(i, "val") !== "0" && getAttr(i, "val") !== "false") fmt.italic = true;
      const va = getChildrenByTag(rPr, "vertAlign")[0];
      if (va) {
        const val = getAttr(va, "val");
        if (val === "superscript") fmt.sup = true;
        else if (val === "subscript") fmt.sub = true;
      }
    }
    let txt = "";
    for (const ch of rEl.children) {
      if (ch.localName === "t") txt += ch.textContent || "";
      else if (ch.localName === "tab") txt += "\t";
      else if (ch.localName === "br") txt += "\n";
    }
    pushRun(txt, fmt);
  };

  for (const child of pEl.children) {
    if (child.localName === "r") {
      processRunEl(child);
    } else if (child.localName === "hyperlink") {
      for (const hr of getChildrenByTag(child, "r")) {
        processRunEl(hr);
      }
    }
  }
  return runs;
}

function parseDocxTable(tblEl) {
  const rows = [];
  for (const tr of getChildrenByTag(tblEl, "tr")) {
    const row = [];
    for (const tc of getChildrenByTag(tr, "tc")) {
      const paras = getChildrenByTag(tc, "p");
      const text = paras
        .map((p) => extractRuns(p).map((r) => r.text).join(""))
        .join(" ")
        .trim();
      row.push(text);
    }
    if (row.some((c) => c !== "")) rows.push(row);
  }
  return rows;
}

const MAIN_SECTION_PATTERNS = [
  [/^abstract$/i, "abstract", "Abstract"],
  [/^(background|introduction)$/i, "background", "Background / Introduction"],
  [/^results?$/i, "results", "Results"],
  [/^discussion$/i, "discussion", "Discussion"],
  [/^conclusions?$/i, "conclusions", "Conclusions"],
  [/^(methods?|materials?\s+and\s+methods?|online\s+methods?)$/i, "methods", "Methods"],
  [/^declarations?$/i, "declarations", "Declarations"],
  [/^abbreviations?$/i, "abbreviations", "Abbreviations"],
  [/^(figure\s+legends?|extended\s+data\s+figure\s+legends?)$/i, "figure_legends", "Figure legends"],
  [/^references?$/i, "references", "References"],
];

const SUPP_SECTION_PATTERNS = [
  [/^supplementary\s+tables?$/i, "supp_tables", "Supplementary tables"],
  [/^supplementary\s+methods?$/i, "supp_methods", "Supplementary methods"],
  [/^supplementary\s+(figure\s+legends?|figures?)$/i, "supp_legends", "Supplementary figure legends"],
  [/^supplementary\s+notes?$/i, "supp_notes", "Supplementary notes"],
];

function detectLegendId(text) {
  let m = text.match(/^(?:Figure|Fig\.?)\s+(\d+)\b[.:]?\s*/i);
  if (m) return { id: `fig${m[1]}`, label: `Figure ${m[1]}` };
  m = text.match(/^(?:Supplementary\s+Figure|Figure|Fig\.?)\s+(S\d+)\b[.:]?\s*/i);
  if (m) return { id: `fig${m[1].toLowerCase()}`, label: `Figure ${m[1].toUpperCase()}` };
  m = text.match(/^Extended\s+Data\s+(?:Figure|Fig\.?)\s+(\d+)\b[.:]?\s*/i);
  if (m) return { id: `edfig${m[1]}`, label: `Extended Data Fig. ${m[1]}` };
  return null;
}

export async function parseDocxFile(file, role = "manuscript") {
  if (!window.JSZip) throw new Error("JSZip library not loaded.");
  const buf = await file.arrayBuffer();
  const zip = await window.JSZip.loadAsync(buf);

  const docEntry = zip.file("word/document.xml");
  if (!docEntry) throw new Error(`Invalid DOCX file: ${file.name}`);

  const docXml = await docEntry.async("string");
  const stylesEntry = zip.file("word/styles.xml");
  const stylesXml = stylesEntry ? await stylesEntry.async("string") : "";
  const styleMap = parseStyleMap(stylesXml);

  const doc = new DOMParser().parseFromString(docXml, "application/xml");
  const body = doc.getElementsByTagNameNS(W_NS, "body")[0];
  if (!body) throw new Error(`Empty DOCX body: ${file.name}`);

  const paragraphs = [];
  const inlineTables = [];
  const legends = {};
  const references = [];

  let currentSecId = role === "supplementary" ? "overview" : "frontmatter";
  let currentSecTitle = role === "supplementary" ? "Supplementary overview" : "Title & Authors";
  let currentSubTitle = null;
  let activeLegendId = null;

  const patterns = role === "supplementary" ? SUPP_SECTION_PATTERNS : MAIN_SECTION_PATTERNS;

  for (const node of body.children) {
    if (node.localName === "tbl") {
      const rows = parseDocxTable(node);
      if (rows.length > 0) {
        const tblIndex = inlineTables.length + 1;
        inlineTables.push({
          id: `${role === "supplementary" ? "SuppDocTable" : "DocTable"}_${tblIndex}`,
          title: `${file.name}: Embedded table ${tblIndex}`,
          headers: rows[0],
          rows: rows.slice(1),
          rowCount: Math.max(0, rows.length - 1),
          notes: [`Extracted from ${file.name}`],
        });
      }
      continue;
    }

    if (node.localName !== "p") continue;
    const runs = extractRuns(node);
    const fullText = runs.map((r) => r.text).join("").trim();
    if (!fullText) continue;

    const pPr = getChildrenByTag(node, "pPr")[0];
    const pStyleEl = pPr ? getChildrenByTag(pPr, "pStyle")[0] : null;
    const styleId = pStyleEl ? getAttr(pStyleEl, "val") : "";
    const styleName = (styleMap.get(styleId) || styleId || "").toLowerCase();

    const pObj = {
      id: `P${paragraphs.length + 1}`,
      style: styleName,
      text: fullText,
      runs,
      kind: "body",
      sectionId: currentSecId,
      sectionTitle: currentSecTitle,
      subsectionTitle: currentSubTitle,
    };

    // Match explicit top-level section headings
    const secMatch = patterns.find(([re]) => re.test(fullText));
    if (secMatch && fullText.length < 70) {
      currentSecId = secMatch[1];
      currentSecTitle = secMatch[2];
      currentSubTitle = null;
      activeLegendId = null;
      pObj.kind = "section_heading";
      pObj.sectionId = currentSecId;
      pObj.sectionTitle = currentSecTitle;
      paragraphs.push(pObj);
      continue;
    }

    const isTitleStyle =
      paragraphs.length === 0 &&
      (styleName.includes("title") || styleId === "1" || fullText.length < 220);

    const isHeading1 = styleName === "heading 1" || styleId === "Heading1";
    const isHeading2 = styleName === "heading 2" || styleId === "Heading2" || styleId === "2";
    const isHeading3 = styleName === "heading 3" || styleId === "Heading3" || styleId === "3";
    const isHeading4 = styleName === "heading 4" || styleId === "Heading4";

    if (role === "manuscript" && isTitleStyle && currentSecId === "frontmatter") {
      pObj.kind = "title";
    } else if (role === "supplementary" && isHeading1) {
      currentSecId = "overview";
      currentSecTitle = fullText;
      pObj.kind = "section_heading";
    } else if (role === "supplementary" && isHeading2) {
      currentSecTitle = fullText;
      currentSubTitle = null;
      activeLegendId = null;
      pObj.kind = "section_heading";
    } else if (currentSecId === "frontmatter") {
      pObj.kind = "frontmatter_meta";
    } else if (currentSecId === "references") {
      const refM = fullText.match(/^(\d+)[.\s]+(.+)$/);
      if (refM) {
        references.push({ num: parseInt(refM[1], 10), text: refM[2].trim(), raw: fullText });
      }
      pObj.kind = "reference";
    } else if (currentSecId === "figure_legends" || currentSecId === "supp_legends") {
      const leg = detectLegendId(fullText);
      if (leg) {
        activeLegendId = leg.id;
        legends[leg.id] = {
          id: leg.id,
          label: leg.label,
          paragraphs: [pObj],
        };
        pObj.kind = isHeading3 ? "subsection_heading" : "figure_legend";
      } else if (activeLegendId && legends[activeLegendId]) {
        legends[activeLegendId].paragraphs.push(pObj);
        pObj.kind = "figure_legend";
      }
    } else if (isHeading3 || (currentSecId === "declarations" && isHeading2)) {
      currentSubTitle = fullText;
      pObj.kind = "subsection_heading";
    } else if (isHeading4) {
      pObj.kind = "subsubsection_heading";
    }

    pObj.sectionId = currentSecId;
    pObj.sectionTitle = currentSecTitle;
    pObj.subsectionTitle = currentSubTitle;
    paragraphs.push(pObj);
  }

  const titlePara = paragraphs.find((p) => p.kind === "title") || paragraphs[0];

  return {
    fileName: file.name,
    title: titlePara ? titlePara.text : file.name,
    paragraphs,
    legends,
    references,
    inlineTables,
  };
}
