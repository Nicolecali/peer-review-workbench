import { createSyntheticDemoBundle } from "./demo/syntheticDemo.js";
import { parseDocxFile } from "./parsers/docxParser.js";
import { parseSpreadsheetFile } from "./parsers/xlsxParser.js";
import {
  parseFigurePdfFile,
  parseManuscriptPdfFile,
  parseImageFigureFile,
} from "./parsers/pdfParser.js";
import {
  isCombinedManuscriptPdf,
  parseCellCombinedPdf,
  renderCellPdfPage,
} from "./parsers/cellPdfParser.js";
import {
  collectFilesFromDataTransfer,
  classifySubmissionFiles,
} from "./parsers/fileClassifier.js";

const DEFAULT_CHECKLIST = [
  {
    id: "chk_claims",
    label: "Main claims are directly supported by the presented primary data and figures.",
    checked: false,
  },
  {
    id: "chk_stats",
    label: "Statistical tests, multiple-testing corrections, sample sizes, and model assumptions are appropriate and reported.",
    checked: false,
  },
  {
    id: "chk_controls",
    label: "Positive/negative controls, sensitivity analyses, and potential confounders are adequately addressed.",
    checked: false,
  },
  {
    id: "chk_consistency",
    label: "Counts, figure panels, legends, supplementary tables, and main text statements are mutually consistent.",
    checked: false,
  },
  {
    id: "chk_repro",
    label: "Data availability, dataset accessions, and analysis code availability meet journal reproducibility standards.",
    checked: false,
  },
  {
    id: "chk_ethics",
    label: "Ethics approvals, participant consent, and competing-interest disclosures are complete.",
    checked: false,
  },
];

const state = {
  manuscript: null,
  supplementary: null,
  tables: [],
  figures: [],
  isDemo: true,
  classifiedFiles: [], // [{ file, role }]
  activeObjectUrls: [],

  layout: "split",
  activeDoc: "manuscript",
  activeStage: "figures",
  activeFigureId: "fig1",
  compareMode: false,
  compareFigureId: "figs1",
  figureZoom: "fit",
  legendCollapsed: false,

  activeTableId: "",
  tableFilter: "",
  tableQuickFilter: "all",
  tableSortCol: -1,
  tableSortAsc: true,
  tablePage: 1,
  tablePageSize: 100,

  showLineNumbers: true,
  enableSmartLinks: true,
  searchQuery: "",
  railCollapsed: false,

  review: {
    recommendation: "undecided",
    summary: "",
    confidential: "",
    notes: [],
    checklist: DEFAULT_CHECKLIST.map((c) => ({ ...c })),
  },

  pendingAnchor: null,
  pendingCat: "major",
};

const els = {};
const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function getStorageKey() {
  const title = state.manuscript?.title || "demo";
  return `peer_review_wb_${hashString(title)}`;
}

function loadPersistedReview() {
  state.review = {
    recommendation: "undecided",
    summary: "",
    confidential: "",
    notes: [],
    checklist: DEFAULT_CHECKLIST.map((c) => ({ ...c })),
  };
  try {
    const raw = localStorage.getItem(getStorageKey());
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      state.review.recommendation = parsed.recommendation || "undecided";
      state.review.summary = parsed.summary || "";
      state.review.confidential = parsed.confidential || "";
      state.review.notes = Array.isArray(parsed.notes) ? parsed.notes : [];
      if (Array.isArray(parsed.checklist) && parsed.checklist.length) {
        state.review.checklist = parsed.checklist;
      }
    }
  } catch (err) {
    console.warn("Could not load persisted review:", err);
  }
}

function saveReview() {
  try {
    localStorage.setItem(getStorageKey(), JSON.stringify(state.review));
  } catch (err) {
    console.warn("Could not save review:", err);
  }
  updateMetrics();
}

function init() {
  cacheElements();
  bindEvents();

  if (window.innerWidth <= 960) {
    state.railCollapsed = true;
    els.workbenchMain.classList.add("rail-collapsed");
  }

  loadDemoBundle();
}

function loadDemoBundle() {
  revokeObjectUrls();
  state.classifiedFiles = [];
  const demo = createSyntheticDemoBundle();
  applyBundle(demo);
}

function revokeObjectUrls() {
  for (const url of state.activeObjectUrls) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
  state.activeObjectUrls = [];
}

function applyBundle({ manuscript, supplementary, tables, figures, isDemo }) {
  state.manuscript = manuscript;
  state.supplementary = supplementary;
  state.tables = tables;
  state.figures = figures;
  state.isDemo = Boolean(isDemo);

  state.activeDoc = "manuscript";
  state.activeFigureId = figures[0]?.id || "";
  state.compareFigureId = figures[1]?.id || figures[0]?.id || "";
  state.activeTableId = tables[0]?.id || "";
  state.tableFilter = "";
  state.tableQuickFilter = "all";
  state.tableSortCol = -1;
  state.tablePage = 1;
  els.tableSearch.value = "";

  els.mastheadTitle.textContent = manuscript?.title || "Peer Review Workbench";

  if (isDemo) {
    els.intakeStatusTitle.textContent = "Viewing synthetic demo submission.";
    els.intakeStatusDetail.textContent =
      "Drop a manuscript folder (.docx, .xlsx, .pdf) anywhere here, or select files. Parsed 100% locally in your browser with zero uploads.";
    els.btnManageFiles.classList.add("hidden");
  } else {
    els.intakeStatusTitle.textContent = `Local session: ${state.classifiedFiles.length} file(s) loaded.`;
    els.intakeStatusDetail.textContent =
      "Running 100% in browser memory. Nothing has been uploaded.";
    els.btnManageFiles.classList.remove("hidden");
  }

  loadPersistedReview();
  els.reviewRec.value = state.review.recommendation;
  els.reviewSummary.value = state.review.summary;
  els.reviewConfidential.value = state.review.confidential;

  populateSelectors();
  renderDocument();
  renderSuppSidePane();
  renderFigureStage();
  renderTableStage();
  renderReviewPad();
  updateMetrics();
}

function cacheElements() {
  els.workbenchMain = $("workbench-main");
  els.mastheadTitle = $("masthead-manuscript-title");
  els.btnToggleRail = $("btn-toggle-rail");
  els.btnCloseRail = $("btn-close-rail");
  els.railBackdrop = $("rail-backdrop");
  els.railOutlineList = $("rail-outline-list");
  els.outlineSectionTitle = $("outline-section-title");
  els.railFigureGrid = $("rail-figure-grid");
  els.railMetricsList = $("rail-metrics-list");

  els.inputFolder = $("input-folder");
  els.inputFiles = $("input-files");
  els.intakeStatusTitle = $("intake-status-title");
  els.intakeStatusDetail = $("intake-status-detail");
  els.btnPickFolder = $("btn-pick-folder");
  els.btnPickFiles = $("btn-pick-files");
  els.btnManageFiles = $("btn-manage-files");
  els.btnOpenLoader = $("btn-open-loader");

  els.dropOverlay = $("drop-overlay");
  els.loaderBackdrop = $("loader-modal-backdrop");
  els.btnCloseLoader = $("btn-close-loader-modal");
  els.btnCancelLoader = $("btn-cancel-loader");
  els.btnModalFolder = $("btn-modal-folder");
  els.btnModalFiles = $("btn-modal-files");
  els.btnLoadDemo = $("btn-load-demo");
  els.loaderProgress = $("loader-progress");
  els.loadedFilesWrap = $("loaded-files-table-wrap");
  els.loadedFilesList = $("loaded-files-list");
  els.btnReapplyRoles = $("btn-reapply-roles");

  els.globalSearch = $("global-search-input");
  els.btnClearSearch = $("btn-clear-search");
  els.searchPopover = $("search-results-popover");

  els.readerScroll = $("reader-scroll");
  els.documentSheet = $("document-sheet");
  els.toggleLineNumbers = $("toggle-line-numbers");
  els.toggleSmartLinks = $("toggle-smart-links");

  els.tabNoteCount = $("tab-note-count");
  els.figureSelector = $("figure-selector");
  els.figureCompareSelector = $("figure-compare-selector");
  els.figureCompareBar = $("figure-compare-bar");
  els.toggleCompareMode = $("toggle-compare-mode");
  els.btnPrevFig = $("btn-prev-fig");
  els.btnNextFig = $("btn-next-fig");
  els.linkRawPdf = $("link-raw-pdf");
  els.linkComparePdf = $("link-compare-pdf");
  els.btnCiteFigure = $("btn-cite-figure");
  els.figureViewportPrimary = $("figure-viewport-primary");
  els.figureViewportCompare = $("figure-viewport-compare");
  els.figureImgPrimary = $("figure-img-primary");
  els.figureImgCompare = $("figure-img-compare");
  els.figureLegendDrawer = $("figure-legend-drawer");
  els.figureLegendTitle = $("figure-legend-title");
  els.figureLegendBody = $("figure-legend-body");
  els.btnToggleLegend = $("btn-toggle-legend");

  els.tableSelector = $("table-selector");
  els.tableSearch = $("table-search-input");
  els.tableQuickFilters = $("table-quick-filters");
  els.tableMetaBar = $("table-meta-bar");
  els.tableHead = $("data-table-head");
  els.tableBody = $("data-table-body");
  els.tableFooter = $("table-footer-bar");
  els.btnExportCsv = $("btn-export-csv");
  els.btnCiteTable = $("btn-cite-table");

  els.suppSideSheet = $("supp-side-sheet");

  els.reviewRec = $("review-recommendation");
  els.reviewSummary = $("review-summary");
  els.reviewConfidential = $("review-confidential");
  els.anchoredNotesList = $("anchored-notes-list");
  els.rigorChecklist = $("rigor-checklist");
  els.btnAddFreeNote = $("btn-add-free-note");
  els.btnCopyReport = $("btn-copy-report");
  els.btnDownloadReport = $("btn-download-report");
  els.btnExportReport = $("btn-export-report");

  els.refPopover = $("ref-popover");
  els.noteBackdrop = $("note-composer-backdrop");
  els.noteAnchorPreview = $("note-anchor-preview");
  els.noteCategoryControl = $("note-category-control");
  els.noteTextInput = $("note-text-input");
  els.btnCloseNoteModal = $("btn-close-note-modal");
  els.btnCancelNote = $("btn-cancel-note");
  els.btnSaveNote = $("btn-save-note");
  els.splitResizer = $("split-resizer");
}

function bindEvents() {
  // File intake buttons
  els.btnPickFolder.addEventListener("click", () => els.inputFolder.click());
  els.btnModalFolder.addEventListener("click", () => els.inputFolder.click());
  els.btnPickFiles.addEventListener("click", () => els.inputFiles.click());
  els.btnModalFiles.addEventListener("click", () => els.inputFiles.click());
  els.btnOpenLoader.addEventListener("click", openLoaderModal);
  els.btnManageFiles.addEventListener("click", openLoaderModal);
  els.btnCloseLoader.addEventListener("click", closeLoaderModal);
  els.btnCancelLoader.addEventListener("click", closeLoaderModal);
  els.btnLoadDemo.addEventListener("click", () => {
    loadDemoBundle();
    renderLoaderFilesList();
    closeLoaderModal();
  });
  els.btnReapplyRoles.addEventListener("click", async () => {
    await processClassifiedFiles(state.classifiedFiles);
    closeLoaderModal();
  });
  els.loaderBackdrop.addEventListener("click", (e) => {
    if (e.target === els.loaderBackdrop) closeLoaderModal();
  });

  els.inputFolder.addEventListener("change", (e) => {
    if (e.target.files?.length) ingestFiles(e.target.files);
    e.target.value = "";
  });
  els.inputFiles.addEventListener("change", (e) => {
    if (e.target.files?.length) ingestFiles(e.target.files);
    e.target.value = "";
  });

  // Global drag-and-drop
  let dragDepth = 0;
  window.addEventListener("dragenter", (e) => {
    if (e.dataTransfer?.types?.includes("Files")) {
      dragDepth++;
      els.dropOverlay.classList.remove("hidden");
    }
  });
  window.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) els.dropOverlay.classList.add("hidden");
  });
  window.addEventListener("dragover", (e) => {
    if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
  });
  window.addEventListener("drop", async (e) => {
    if (!e.dataTransfer?.types?.includes("Files")) return;
    e.preventDefault();
    dragDepth = 0;
    els.dropOverlay.classList.add("hidden");
    const files = await collectFilesFromDataTransfer(e.dataTransfer);
    if (files.length) await ingestFiles(files);
  });

  // Layout & tabs
  document.querySelectorAll("[data-layout]").forEach((btn) => {
    btn.addEventListener("click", () => setLayout(btn.dataset.layout));
  });
  document.querySelectorAll("[data-doc-tab]").forEach((btn) => {
    btn.addEventListener("click", () => setActiveDoc(btn.dataset.docTab));
  });
  document.querySelectorAll("[data-stage-tab]").forEach((btn) => {
    btn.addEventListener("click", () => setActiveStage(btn.dataset.stageTab));
  });

  document.querySelectorAll("[data-doc-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setActiveDoc(btn.dataset.docTarget);
      if (state.layout !== "split" && state.layout !== "reader") setLayout("split");
      if (window.innerWidth <= 960) toggleRail(true);
    });
  });

  document.querySelectorAll("[data-stage-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.stageTarget;
      if (target === "loader") {
        openLoaderModal();
      } else {
        setActiveStage(target);
        if (state.layout === "reader") setLayout("split");
      }
      if (window.innerWidth <= 960) toggleRail(true);
    });
  });

  els.btnToggleRail.addEventListener("click", () => toggleRail());
  els.btnCloseRail?.addEventListener("click", () => toggleRail(true));
  els.railBackdrop?.addEventListener("click", () => toggleRail(true));

  let wasMobile = window.innerWidth <= 960;
  window.addEventListener("resize", () => {
    const isMobile = window.innerWidth <= 960;
    if (isMobile !== wasMobile) {
      wasMobile = isMobile;
      if (isMobile) {
        els.workbenchMain.style.gridTemplateColumns = "";
        toggleRail(true);
      } else {
        els.railBackdrop?.classList.add("hidden");
      }
    }
  });

  els.toggleLineNumbers.addEventListener("change", (e) => {
    state.showLineNumbers = e.target.checked;
    els.documentSheet.classList.toggle("hide-line-nums", !state.showLineNumbers);
  });
  els.toggleSmartLinks.addEventListener("change", (e) => {
    state.enableSmartLinks = e.target.checked;
    renderDocument();
  });

  // Figure controls
  els.figureSelector.addEventListener("change", (e) => {
    state.activeFigureId = e.target.value;
    renderFigureStage();
  });
  els.figureCompareSelector.addEventListener("change", (e) => {
    state.compareFigureId = e.target.value;
    renderFigureStage();
  });
  els.toggleCompareMode.addEventListener("change", (e) => {
    state.compareMode = e.target.checked;
    renderFigureStage();
  });
  els.btnPrevFig.addEventListener("click", () => stepFigure(-1));
  els.btnNextFig.addEventListener("click", () => stepFigure(1));

  document.querySelectorAll("[data-zoom]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.figureZoom = btn.dataset.zoom;
      document.querySelectorAll("[data-zoom]").forEach((b) => b.classList.toggle("active", b === btn));
      applyFigureZoom();
    });
  });

  els.btnToggleLegend.addEventListener("click", () => {
    state.legendCollapsed = !state.legendCollapsed;
    els.figureLegendDrawer.classList.toggle("collapsed", state.legendCollapsed);
    els.btnToggleLegend.textContent = state.legendCollapsed ? "Show legend" : "Hide legend";
  });

  els.btnCiteFigure.addEventListener("click", () => {
    const fig = state.figures.find((f) => f.id === state.activeFigureId);
    if (!fig) return;
    const excerpt = fig.legendParagraphs?.map((p) => p.runs.map((r) => r.text).join("")).join(" ") || fig.label;
    openNoteModal({ type: "figure", refId: fig.id, label: fig.label, excerpt });
  });

  setupDragPan(els.figureViewportPrimary);
  setupDragPan(els.figureViewportCompare);

  // Tables controls
  els.tableSelector.addEventListener("change", (e) => {
    state.activeTableId = e.target.value;
    state.tableFilter = "";
    els.tableSearch.value = "";
    state.tableQuickFilter = "all";
    state.tableSortCol = -1;
    state.tableSortAsc = true;
    state.tablePage = 1;
    renderTableStage();
  });
  els.tableSearch.addEventListener("input", (e) => {
    state.tableFilter = e.target.value;
    state.tablePage = 1;
    renderTableRows();
  });
  els.btnExportCsv.addEventListener("click", exportCurrentTableCsv);
  els.btnCiteTable.addEventListener("click", () => {
    const tbl = state.tables.find((t) => t.id === state.activeTableId);
    if (!tbl) return;
    openNoteModal({
      type: "table",
      refId: tbl.id,
      label: tbl.id,
      excerpt: `${tbl.title} (${tbl.rowCount} rows)`,
    });
  });

  // Review pad
  els.reviewRec.addEventListener("change", (e) => {
    state.review.recommendation = e.target.value;
    saveReview();
  });
  els.reviewSummary.addEventListener("input", (e) => {
    state.review.summary = e.target.value;
    saveReview();
  });
  els.reviewConfidential.addEventListener("input", (e) => {
    state.review.confidential = e.target.value;
    saveReview();
  });
  els.btnAddFreeNote.addEventListener("click", () => {
    openNoteModal({
      type: "general",
      refId: "general",
      label: "General manuscript comment",
      excerpt: "Overall assessment or cross-cutting point",
    });
  });
  els.btnCopyReport.addEventListener("click", copyReportMarkdown);
  els.btnDownloadReport.addEventListener("click", downloadReportMarkdown);
  els.btnExportReport.addEventListener("click", () => {
    setActiveStage("review");
    if (state.layout === "reader") setLayout("split");
  });

  // Note modal
  els.noteCategoryControl.querySelectorAll("[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.pendingCat = btn.dataset.cat;
      els.noteCategoryControl.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });
  els.btnCloseNoteModal.addEventListener("click", closeNoteModal);
  els.btnCancelNote.addEventListener("click", closeNoteModal);
  els.btnSaveNote.addEventListener("click", commitPendingNote);
  els.noteBackdrop.addEventListener("click", (e) => {
    if (e.target === els.noteBackdrop) closeNoteModal();
  });

  // Search
  let searchTimer = null;
  els.globalSearch.addEventListener("input", (e) => {
    const val = e.target.value;
    els.btnClearSearch.classList.toggle("hidden", !val);
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => runGlobalSearch(val), 140);
  });
  els.btnClearSearch.addEventListener("click", () => {
    els.globalSearch.value = "";
    state.searchQuery = "";
    els.btnClearSearch.classList.add("hidden");
    els.searchPopover.classList.add("hidden");
    renderDocument();
  });

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      els.globalSearch.focus();
      els.globalSearch.select();
    } else if (e.key === "Escape") {
      els.searchPopover.classList.add("hidden");
      els.refPopover.classList.add("hidden");
      if (!els.noteBackdrop.classList.contains("hidden")) closeNoteModal();
      if (!els.loaderBackdrop.classList.contains("hidden")) closeLoaderModal();
    }
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".masthead-center")) els.searchPopover.classList.add("hidden");
    if (!e.target.closest("#ref-popover") && !e.target.closest(".smart-cite")) els.refPopover.classList.add("hidden");
  });

  setupSplitResizer();
}

async function ingestFiles(fileList) {
  const classified = classifySubmissionFiles(fileList);
  if (!classified.length) {
    alert("No supported files found (.docx, .xlsx, .xls, .csv, .tsv, .pdf, or images).");
    return;
  }
  state.classifiedFiles = classified;
  await processClassifiedFiles(classified);
  renderLoaderFilesList();
}

async function processClassifiedFiles(classified) {
  revokeObjectUrls();
  els.loaderProgress.classList.remove("hidden");
  els.loaderProgress.textContent = "Parsing submission files locally...";

  let manuscript = null;
  let supplementary = null;
  const suppParagraphsAll = [];
  const suppLegendsAll = {};
  const tables = [];
  const figures = [];

  try {
    for (const item of classified) {
      const { file, role } = item;
      if (role === "manuscript") {
        els.loaderProgress.textContent = `Parsing ${file.name}...`;
        manuscript = await parseDocxFile(file, "manuscript");
        tables.push(...(manuscript.inlineTables || []));
      } else if (role === "cell_combined_pdf") {
        els.loaderProgress.textContent = `Analyzing combined PDF ${file.name}...`;
        const cellBundle = await parseCellCombinedPdf(file, (msg) => {
          els.loaderProgress.textContent = msg;
        });
        manuscript = cellBundle.manuscript;
        if (cellBundle.supplementary?.paragraphs?.length) {
          suppParagraphsAll.push(...cellBundle.supplementary.paragraphs);
          Object.assign(suppLegendsAll, cellBundle.supplementary.legends || {});
        }
        tables.push(...(cellBundle.tables || []));
        if (cellBundle.pdfUrl) state.activeObjectUrls.push(cellBundle.pdfUrl);
        for (const fg of cellBundle.figures || []) {
          if (fg.objectUrls) state.activeObjectUrls.push(...fg.objectUrls);
          figures.push(fg);
        }
      } else if (role === "manuscript_pdf") {
        if (await isCombinedManuscriptPdf(file)) {
          item.role = "cell_combined_pdf";
          const cellBundle = await parseCellCombinedPdf(file, (msg) => {
            els.loaderProgress.textContent = msg;
          });
          manuscript = cellBundle.manuscript;
          if (cellBundle.supplementary?.paragraphs?.length) {
            suppParagraphsAll.push(...cellBundle.supplementary.paragraphs);
            Object.assign(suppLegendsAll, cellBundle.supplementary.legends || {});
          }
          tables.push(...(cellBundle.tables || []));
          if (cellBundle.pdfUrl) state.activeObjectUrls.push(cellBundle.pdfUrl);
          for (const fg of cellBundle.figures || []) {
            if (fg.objectUrls) state.activeObjectUrls.push(...fg.objectUrls);
            figures.push(fg);
          }
        } else {
          els.loaderProgress.textContent = `Extracting text from ${file.name}...`;
          manuscript = await parseManuscriptPdfFile(file);
        }
      } else if (role === "supplementary") {
        els.loaderProgress.textContent = `Parsing ${file.name}...`;
        const parsedSupp = await parseDocxFile(file, "supplementary");
        suppParagraphsAll.push(...parsedSupp.paragraphs);
        Object.assign(suppLegendsAll, parsedSupp.legends);
        tables.push(...(parsedSupp.inlineTables || []));
      } else if (role === "table") {
        els.loaderProgress.textContent = `Parsing spreadsheet ${file.name}...`;
        const parsedTables = await parseSpreadsheetFile(file);
        tables.push(...parsedTables);
      } else if (role === "figure_pdf" || role === "supp_figure_pdf") {
        const forcedKind = role === "supp_figure_pdf" ? "supplementary" : "main";
        const figs = await parseFigurePdfFile(file, forcedKind, (msg) => {
          els.loaderProgress.textContent = msg;
        });
        for (const fg of figs) {
          if (fg.pdf) state.activeObjectUrls.push(fg.pdf);
          if (fg.objectUrls) state.activeObjectUrls.push(...fg.objectUrls);
          figures.push(fg);
        }
      } else if (role === "figure_image") {
        const fg = await parseImageFigureFile(file);
        if (fg.objectUrls) state.activeObjectUrls.push(...fg.objectUrls);
        figures.push(fg);
      }
    }

    if (suppParagraphsAll.length) {
      supplementary = {
        fileName: "Supplementary Material",
        paragraphs: suppParagraphsAll,
        legends: suppLegendsAll,
      };
    } else {
      supplementary = {
        fileName: "No supplementary document loaded",
        paragraphs: [
          {
            id: "P1",
            kind: "body",
            sectionId: "overview",
            sectionTitle: "Overview",
            text: "No supplementary .docx file was detected in this bundle. Use 'Load submission' to add one.",
            runs: [
              {
                text: "No supplementary .docx file was detected in this bundle. Use 'Load submission' to add one.",
                bold: false,
                italic: false,
                sup: false,
                sub: false,
              },
            ],
          },
        ],
        legends: {},
      };
    }

    if (!manuscript) {
      manuscript = {
        fileName: "No main manuscript loaded",
        title: classified[0]?.file?.name || "Loaded Submission",
        paragraphs: [
          {
            id: "P1",
            kind: "body",
            sectionId: "frontmatter",
            sectionTitle: "Notice",
            text: "No main .docx manuscript was detected. Open 'Load submission' to assign a file as Main Manuscript, or inspect Figures and Tables directly on the right stage.",
            runs: [
              {
                text: "No main .docx manuscript was detected. Open 'Load submission' to assign a file as Main Manuscript, or inspect Figures and Tables directly on the right stage.",
                bold: false,
                italic: false,
                sup: false,
                sub: false,
              },
            ],
          },
        ],
        legends: {},
        references: [],
      };
    }

    // Sort figures cleanly: main 1..N first, then supplementary S1..SN
    figures.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "main" ? -1 : 1;
      return a.number - b.number || a.label.localeCompare(b.label);
    });

    // Pair legends from manuscript and supplementary material onto figures
    for (const fig of figures) {
      if (fig.legendParagraphs?.length) continue;
      if (fig.kind === "main") {
        const leg = manuscript.legends?.[fig.id] || manuscript.legends?.[`edfig${fig.number}`];
        if (leg?.paragraphs?.length) fig.legendParagraphs = leg.paragraphs;
        else if (Array.isArray(leg) && leg.length) fig.legendParagraphs = leg;
      } else {
        const leg = suppLegendsAll[fig.id] || manuscript.legends?.[fig.id];
        if (leg?.paragraphs?.length) fig.legendParagraphs = leg.paragraphs;
        else if (Array.isArray(leg) && leg.length) fig.legendParagraphs = leg;
      }
    }

    applyBundle({
      manuscript,
      supplementary,
      tables,
      figures,
      isDemo: false,
    });
  } catch (err) {
    console.error("Failed to parse submission:", err);
    alert(`Error parsing submission files: ${err.message}`);
  } finally {
    els.loaderProgress.classList.add("hidden");
  }
}

function openLoaderModal() {
  renderLoaderFilesList();
  els.loaderBackdrop.classList.remove("hidden");
}

function closeLoaderModal() {
  els.loaderBackdrop.classList.add("hidden");
}

function renderLoaderFilesList() {
  if (!state.classifiedFiles.length) {
    els.loadedFilesWrap.classList.add("hidden");
    els.btnReapplyRoles.classList.add("hidden");
    return;
  }
  els.loadedFilesWrap.classList.remove("hidden");
  els.btnReapplyRoles.classList.remove("hidden");

  const roleOptions = [
    ["cell_combined_pdf", "Combined Cell / Journal PDF"],
    ["manuscript", "Main manuscript (.docx)"],
    ["manuscript_pdf", "Main manuscript (.pdf)"],
    ["supplementary", "Supplementary text (.docx)"],
    ["figure_pdf", "Main figure (.pdf)"],
    ["supp_figure_pdf", "Supplementary figure (.pdf)"],
    ["figure_image", "Figure image"],
    ["table", "Tables (.xlsx / .csv)"],
    ["ignore", "Ignore file"],
  ];

  els.loadedFilesList.innerHTML = state.classifiedFiles
    .map(
      (item, idx) => `
      <div class="loaded-file-row">
        <span class="loaded-file-name" title="${escapeHtml(item.file.name)}">${escapeHtml(item.file.name)}</span>
        <select class="clean-select" data-file-role-idx="${idx}">
          ${roleOptions
            .map(
              ([val, lbl]) =>
                `<option value="${val}" ${item.role === val ? "selected" : ""}>${lbl}</option>`
            )
            .join("")}
        </select>
      </div>`
    )
    .join("");

  els.loadedFilesList.querySelectorAll("[data-file-role-idx]").forEach((sel) => {
    sel.addEventListener("change", (e) => {
      const idx = parseInt(e.target.dataset.fileRoleIdx, 10);
      state.classifiedFiles[idx].role = e.target.value;
    });
  });
}

function updateMetrics() {
  const nNotes = state.review.notes.length;
  els.tabNoteCount.textContent = nNotes > 0 ? `(${nNotes})` : "";

  const mainFigs = state.figures.filter((f) => f.kind === "main").length;
  const suppFigs = state.figures.filter((f) => f.kind === "supplementary").length;
  const msParas = state.manuscript?.paragraphs?.length || 0;
  const suppParas = state.supplementary?.paragraphs?.length || 0;
  const refCount = state.manuscript?.references?.length || 0;
  const tblCount = state.tables.length;

  els.railMetricsList.innerHTML = `
    <div class="metric-row"><dt>Mode</dt><dd>${state.isDemo ? "Demo" : "Local"}</dd></div>
    <div class="metric-row"><dt>Manuscript blocks</dt><dd>${msParas}</dd></div>
    <div class="metric-row"><dt>Supplementary</dt><dd>${suppParas}</dd></div>
    <div class="metric-row"><dt>Main figures</dt><dd>${mainFigs}</dd></div>
    <div class="metric-row"><dt>Supp figures</dt><dd>${suppFigs}</dd></div>
    <div class="metric-row"><dt>Data tables</dt><dd>${tblCount}</dd></div>
    <div class="metric-row"><dt>References</dt><dd>${refCount}</dd></div>
    <div class="metric-row"><dt>Review notes</dt><dd>${nNotes}</dd></div>
  `;
}

function toggleRail(forceCollapsed) {
  if (typeof forceCollapsed === "boolean") state.railCollapsed = forceCollapsed;
  else state.railCollapsed = !state.railCollapsed;

  els.workbenchMain.classList.toggle("rail-collapsed", state.railCollapsed);
  const isMobile = window.innerWidth <= 960;
  if (els.railBackdrop) {
    els.railBackdrop.classList.toggle("hidden", state.railCollapsed || !isMobile);
  }
}

function setLayout(layout) {
  state.layout = layout;
  els.workbenchMain.dataset.layout = layout;
  document.querySelectorAll("[data-layout]").forEach((b) => {
    const active = b.dataset.layout === layout;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
  });
  if (layout === "figures") setActiveStage("figures");
  else if (layout === "tables") setActiveStage("tables");
  else if (layout === "report") setActiveStage("review");
}

function setActiveDoc(docName) {
  state.activeDoc = docName;
  document.querySelectorAll("[data-doc-tab]").forEach((b) => {
    const active = b.dataset.docTab === docName;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll("[data-doc-target]").forEach((b) => {
    b.classList.toggle("active", b.dataset.docTarget === docName);
  });
  renderDocument();
  els.readerScroll.scrollTop = 0;
}

function setActiveStage(stageName) {
  state.activeStage = stageName;
  document.querySelectorAll("[data-stage-tab]").forEach((b) => {
    const active = b.dataset.stageTab === stageName;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
  });
  $("panel-figures").classList.toggle("active", stageName === "figures");
  $("panel-tables").classList.toggle("active", stageName === "tables");
  $("panel-supp-doc").classList.toggle("active", stageName === "supp-doc");
  $("panel-review").classList.toggle("active", stageName === "review");
}

function populateSelectors() {
  els.figureSelector.innerHTML = "";
  els.figureCompareSelector.innerHTML = "";
  els.railFigureGrid.innerHTML = "";

  if (!state.figures.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "No figures loaded";
    els.figureSelector.appendChild(opt);
  } else {
    state.figures.forEach((fig) => {
      const opt = document.createElement("option");
      opt.value = fig.id;
      opt.textContent = fig.label;
      els.figureSelector.appendChild(opt);

      const opt2 = document.createElement("option");
      opt2.value = fig.id;
      opt2.textContent = fig.label;
      els.figureCompareSelector.appendChild(opt2);

      const qbtn = document.createElement("button");
      qbtn.type = "button";
      qbtn.className = "rail-fig-btn";
      qbtn.dataset.figId = fig.id;
      qbtn.textContent = fig.kind === "main" ? `F${fig.number}` : `S${fig.number}`;
      qbtn.title = fig.label;
      qbtn.addEventListener("click", () => {
        state.activeFigureId = fig.id;
        setActiveStage("figures");
        if (state.layout === "reader") setLayout("split");
        renderFigureStage();
        if (window.innerWidth <= 960) toggleRail(true);
      });
      els.railFigureGrid.appendChild(qbtn);
    });
  }

  els.tableSelector.innerHTML = "";
  if (!state.tables.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "No tables loaded";
    els.tableSelector.appendChild(opt);
  } else {
    state.tables.forEach((tbl) => {
      const opt = document.createElement("option");
      opt.value = tbl.id;
      opt.textContent = `${tbl.id} (${tbl.rowCount.toLocaleString()} rows)`;
      els.tableSelector.appendChild(opt);
    });
  }
}

function renderRunsHtml(runs, isSupCiteContext = true) {
  if (!runs || !runs.length) return "";
  return runs
    .map((run) => {
      let text = escapeHtml(run.text);
      if (state.searchQuery) {
        text = highlightSearchHtml(text, state.searchQuery);
      } else if (state.enableSmartLinks && !run.sup && !run.sub) {
        text = injectSmartLinks(text);
      }

      if (run.sup) {
        const cleanNum = run.text.trim();
        if (isSupCiteContext && state.enableSmartLinks && /^\d+(?:[–,-]\d+)*$/.test(cleanNum)) {
          return `<sup><button type="button" class="smart-cite" data-cites="${escapeHtml(cleanNum)}">${text}</button></sup>`;
        }
        return `<sup>${text}</sup>`;
      }
      if (run.sub) return `<sub>${text}</sub>`;
      if (run.bold && run.italic) return `<strong><em>${text}</em></strong>`;
      if (run.bold) return `<strong>${text}</strong>`;
      if (run.italic) return `<em>${text}</em>`;
      return text;
    })
    .join("");
}

function highlightSearchHtml(escapedText, query) {
  const q = query.trim();
  if (!q) return escapedText;
  const safeQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return escapedText.replace(new RegExp(`(${safeQ})`, "gi"), '<mark class="search-mark">$1</mark>');
}

function injectSmartLinks(escapedHtml) {
  let out = escapedHtml.replace(
    /\b(Extended\s+Data\s+Figs?\.|Figs?\.|Figures?)\s*(S?\d+(?:\s*[A-Za-z](?:[–,-]\s*[A-Za-z])*)?)/g,
    (match, prefix, ref) => {
      const numMatch = ref.match(/^(S?\d+)/i);
      if (!numMatch) return match;
      const isED = /extended/i.test(prefix);
      const code = numMatch[1].toLowerCase();
      const figId = isED ? `figs${code}` : `fig${code}`;
      const altId = `fig${code}`;
      const target = state.figures.find((f) => f.id === figId) || state.figures.find((f) => f.id === altId);
      if (!target) return match;
      return `<button type="button" class="smart-xref" data-xref-type="figure" data-xref-id="${escapeHtml(target.id)}">${match}</button>`;
    }
  );

  out = out.replace(
    /\b(Supplementary\s+Tables?\s+(?:S?\d+[A-Za-z]?)|Tables?\s+S(\d+[A-Za-z]?)|(?:S\d+[A-Za-z]?|FigS\d+|Fig\d+)_[A-Za-z0-9_]+)\b/g,
    (match, _full, sCode) => {
      let targetTable = null;
      if (sCode) {
        const prefix = `S${sCode.toUpperCase()}_`;
        const found = state.tables.find((t) => t.id.startsWith(prefix) || t.id === `S${sCode.toUpperCase()}`);
        if (found) targetTable = found.id;
      } else {
        const numOnly = match.match(/(\d+[A-Za-z]?)/);
        const found =
          state.tables.find((t) => t.id === match) ||
          (numOnly && state.tables.find((t) => t.id.toUpperCase().startsWith(`S${numOnly[1].toUpperCase()}_`)));
        if (found) targetTable = found.id;
      }
      if (!targetTable) return match;
      return `<button type="button" class="smart-xref" data-xref-type="table" data-xref-id="${escapeHtml(targetTable)}">${match}</button>`;
    }
  );

  out = out.replace(
    /\b(Supplementary\s+(?:Methods?|Material|Note|Information)|Supplemental\s+Information)\b/gi,
    (match) =>
      `<button type="button" class="smart-xref" data-xref-type="supp-doc" data-xref-id="supp_methods">${match}</button>`
  );

  out = out.replace(
    /\b(STAR\s*Methods)\b/gi,
    (match) =>
      `<button type="button" class="smart-xref" data-xref-type="section" data-xref-id="methods">${match}</button>`
  );

  return out;
}

function renderDocument() {
  const docData = state.activeDoc === "manuscript" ? state.manuscript : state.supplementary;
  if (!docData) return;

  els.documentSheet.classList.toggle("hide-line-nums", !state.showLineNumbers);
  els.outlineSectionTitle.textContent =
    state.activeDoc === "manuscript" ? "Manuscript sections" : "Supplementary sections";

  const outlineItems = [];
  const htmlParts = [];

  docData.paragraphs.forEach((p) => {
    const anchorPrefix = state.activeDoc === "manuscript" ? "M" : "S";
    const fullAnchorId = `${anchorPrefix}-${p.id}`;

    if (p.kind === "title") {
      htmlParts.push(`<h1 class="ms-title" id="${fullAnchorId}">${escapeHtml(p.text)}</h1>`);
      return;
    }
    if (p.kind === "section_heading") {
      outlineItems.push({ id: fullAnchorId, label: p.text, sub: false });
      htmlParts.push(`<h2 class="ms-section-h2" id="${fullAnchorId}">${escapeHtml(p.text)}</h2>`);
      return;
    }
    if (p.kind === "subsection_heading") {
      outlineItems.push({ id: fullAnchorId, label: p.text, sub: true });
      htmlParts.push(`<h3 class="ms-subsection-h3" id="${fullAnchorId}">${escapeHtml(p.text)}</h3>`);
      return;
    }
    if (p.kind === "subsubsection_heading") {
      htmlParts.push(`<h4 class="ms-subsubsection-h4" id="${fullAnchorId}">${escapeHtml(p.text)}</h4>`);
      return;
    }

    const isRef = p.kind === "reference";
    const isMeta = p.kind === "frontmatter_meta" || p.sectionId === "declarations" || p.sectionId === "abbreviations";
    const notes = state.review.notes.filter((n) => n.refId === fullAnchorId);
    const bodyHtml =
      isRef && !state.searchQuery
        ? linkifyDoiAndUrls(escapeHtml(p.text))
        : renderRunsHtml(p.runs, !isRef && !isMeta);

    const notesHtml = notes.length
      ? `<div class="inline-notes-stack">${notes
          .map(
            (n) => `
            <div class="inline-note-strip" data-cat="${escapeHtml(n.category)}">
              <div><strong>${capitalize(n.category)}:</strong> ${escapeHtml(n.text)}</div>
              <button type="button" class="compact-btn" data-delete-note="${escapeHtml(n.id)}">Remove</button>
            </div>`
          )
          .join("")}</div>`
      : "";

    htmlParts.push(`
      <div class="para-row ${notes.length ? "has-notes" : ""}" id="${fullAnchorId}" data-para-id="${fullAnchorId}">
        <div class="para-gutter">
          <span class="para-id">${escapeHtml(p.id)}</span>
          <button type="button" class="para-note-btn" data-add-note="${fullAnchorId}" title="Add review comment anchored to ${escapeHtml(p.id)}">+ Note</button>
        </div>
        <div class="para-content ${isMeta ? "meta-text" : ""} ${isRef ? "ref-text" : ""}">${bodyHtml}</div>
        ${notesHtml}
      </div>
    `);
  });

  els.documentSheet.innerHTML = htmlParts.join("");

  els.railOutlineList.innerHTML = outlineItems
    .map(
      (item) =>
        `<li><button type="button" class="rail-link ${item.sub ? "sub-item" : ""}" data-scroll-to="${escapeHtml(
          item.id
        )}">${escapeHtml(item.label)}</button></li>`
    )
    .join("");

  els.railOutlineList.querySelectorAll("[data-scroll-to]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.scrollTo);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        flashElement(target);
      }
      if (window.innerWidth <= 960) toggleRail(true);
    });
  });

  bindDocumentInteractiveEvents(els.documentSheet);
}

function renderSuppSidePane() {
  if (!state.supplementary) return;
  const parts = [];
  state.supplementary.paragraphs.forEach((p) => {
    if (p.kind === "section_heading") {
      parts.push(`<h2 class="ms-section-h2" id="side-${escapeHtml(p.sectionId)}">${escapeHtml(p.text)}</h2>`);
    } else if (p.kind === "subsection_heading") {
      parts.push(`<h3 class="ms-subsection-h3">${escapeHtml(p.text)}</h3>`);
    } else if (p.kind === "subsubsection_heading") {
      parts.push(`<h4 class="ms-subsubsection-h4">${escapeHtml(p.text)}</h4>`);
    } else {
      parts.push(`<p class="para-content" style="margin: 0 0 12px;">${renderRunsHtml(p.runs, false)}</p>`);
    }
  });
  els.suppSideSheet.innerHTML = parts.join("");
  bindDocumentInteractiveEvents(els.suppSideSheet);
}

function bindDocumentInteractiveEvents(container) {
  container.querySelectorAll(".smart-xref").forEach((btn) => {
    btn.addEventListener("click", () => {
      const type = btn.dataset.xrefType;
      const id = btn.dataset.xrefId;
      if (state.layout === "reader") setLayout("split");

      if (type === "figure") {
        state.activeFigureId = id;
        setActiveStage("figures");
        renderFigureStage();
      } else if (type === "table") {
        state.activeTableId = id;
        state.tableFilter = "";
        els.tableSearch.value = "";
        state.tablePage = 1;
        setActiveStage("tables");
        renderTableStage();
      } else if (type === "supp-doc") {
        setActiveStage("supp-doc");
        const target = document.getElementById("side-supp_methods");
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (type === "section") {
        setActiveDoc("manuscript");
        const target = Array.from(document.querySelectorAll(".ms-section-h2")).find((el) =>
          el.textContent.toLowerCase().includes(id.toLowerCase())
        );
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
          flashElement(target);
        }
      }
    });
  });

  container.querySelectorAll(".smart-cite").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      showReferencePopover(btn.dataset.cites, btn);
    });
  });

  container.querySelectorAll("[data-add-note]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const anchorId = btn.dataset.addNote;
      const doc = state.activeDoc === "manuscript" ? state.manuscript : state.supplementary;
      const pId = anchorId.replace(/^[MS]-/, "");
      const para = doc.paragraphs.find((p) => p.id === pId);
      openNoteModal({
        type: "paragraph",
        refId: anchorId,
        label: `${state.activeDoc === "manuscript" ? "Manuscript" : "Supplementary"} ${pId} (${para?.sectionTitle || ""})`,
        excerpt: para ? para.text.slice(0, 260) : anchorId,
      });
    });
  });

  container.querySelectorAll("[data-delete-note]").forEach((btn) => {
    btn.addEventListener("click", () => deleteNote(btn.dataset.deleteNote));
  });
}

function expandCiteSpec(spec) {
  const nums = [];
  spec.split(",").forEach((part) => {
    const trimmed = part.trim();
    const range = trimmed.match(/^(\d+)[–-](\d+)$/);
    if (range) {
      const start = parseInt(range[1], 10);
      const end = parseInt(range[2], 10);
      for (let i = start; i <= end && i - start < 15; i++) nums.push(i);
    } else if (/^\d+$/.test(trimmed)) {
      nums.push(parseInt(trimmed, 10));
    }
  });
  return nums;
}

function cleanTrailingPunct(str) {
  return String(str || "").replace(/[.,;:\])]+$/, "");
}

function extractDoi(text) {
  const m = String(text || "").match(/(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)/i);
  if (!m) return null;
  return cleanTrailingPunct(m[1]);
}

function linkifyDoiAndUrls(escapedHtml) {
  // Link explicit https://doi.org/... or http(s)://... first
  let out = escapedHtml.replace(
    /(https?:\/\/[^\s<]+)/gi,
    (match) => {
      const url = cleanTrailingPunct(match);
      const tail = match.slice(url.length);
      return `<a class="compact-link" href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>${tail}`;
    }
  );
  // Link bare DOIs (not already inside an href or anchor text)
  out = out.replace(
    /(^|[\s(;,])((?:doi:\s*)?(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+))/gi,
    (match, lead, full) => {
      const rawDoi = full.replace(/^doi:\s*/i, "");
      const doi = cleanTrailingPunct(rawDoi);
      const tail = rawDoi.slice(doi.length);
      const prefix = /^doi:\s*/i.test(full) ? full.match(/^doi:\s*/i)[0] : "";
      return `${lead}${prefix}<a class="compact-link" href="https://doi.org/${doi}" target="_blank" rel="noopener noreferrer">${doi}</a>${tail}`;
    }
  );
  return out;
}

function showReferencePopover(spec, anchorEl) {
  const nums = expandCiteSpec(spec);
  if (!nums.length || !state.manuscript?.references?.length) return;
  const matched = nums
    .map((n) => state.manuscript.references.find((r) => r.num === n))
    .filter(Boolean);
  if (!matched.length) return;

  els.refPopover.innerHTML = matched
    .map((r) => {
      const doi = extractDoi(r.text);
      const urlMatch = !doi && r.text.match(/https?:\/\/[^\s]+/i);
      const directUrl = doi ? `https://doi.org/${doi}` : urlMatch ? cleanTrailingPunct(urlMatch[0]) : null;
      const scholarUrl = `https://scholar.google.com/scholar?q=${encodeURIComponent(r.text.slice(0, 180))}`;
      const bodyHtml = linkifyDoiAndUrls(escapeHtml(r.text));
      return `
        <div style="margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid #eef1f5;">
          <div><strong>Ref. ${r.num}.</strong> ${bodyHtml}</div>
          <div style="margin-top:6px;display:flex;gap:14px;align-items:center;">
            ${
              directUrl
                ? `<a class="compact-link" href="${escapeHtml(directUrl)}" target="_blank" rel="noopener noreferrer">${doi ? "Open DOI ↗" : "Open link ↗"}</a>`
                : ""
            }
            <a class="compact-link" href="${escapeHtml(scholarUrl)}" target="_blank" rel="noopener noreferrer">Google Scholar ↗</a>
          </div>
        </div>`;
    })
    .join("");

  const rect = anchorEl.getBoundingClientRect();
  els.refPopover.classList.remove("hidden");
  const top = Math.min(window.innerHeight - 200, rect.bottom + 8);
  const left = Math.min(window.innerWidth - 480, Math.max(12, rect.left));
  els.refPopover.style.top = `${Math.max(12, top)}px`;
  els.refPopover.style.left = `${left}px`;
}

function renderFigureStage() {
  const fig = state.figures.find((f) => f.id === state.activeFigureId) || state.figures[0];
  if (!fig) {
    els.figureImgPrimary.removeAttribute("src");
    els.figureLegendTitle.textContent = "No figures loaded";
    els.figureLegendBody.innerHTML = "<p>Load figure PDFs or images via 'Load submission'.</p>";
    return;
  }

  els.figureSelector.value = fig.id;
  els.linkRawPdf.href = fig.pdf ? (fig.pdfPage > 1 ? `${fig.pdf}#page=${fig.pdfPage}` : fig.pdf) : "#";
  if (fig.image) {
    els.figureImgPrimary.src = fig.image;
    els.figureImgPrimary.alt = fig.label;
  } else if (fig._lazyDoc) {
    els.figureImgPrimary.removeAttribute("src");
    els.figureImgPrimary.alt = `Rendering ${fig.label}...`;
    renderCellPdfPage(fig._lazyDoc, fig.pdfPage).then((res) => {
      fig.image = res.url;
      fig.width = res.width;
      fig.height = res.height;
      state.activeObjectUrls.push(res.url);
      if (state.activeFigureId === fig.id) {
        els.figureImgPrimary.src = res.url;
        els.figureImgPrimary.alt = fig.label;
        applyFigureZoom();
      }
    });
  }

  els.railFigureGrid.querySelectorAll(".rail-fig-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.figId === fig.id);
  });

  els.figureCompareBar.classList.toggle("hidden", !state.compareMode);
  els.figureViewportCompare.classList.toggle("hidden", !state.compareMode);
  if (state.compareMode) {
    const comp = state.figures.find((f) => f.id === state.compareFigureId) || state.figures[0];
    els.figureCompareSelector.value = comp.id;
    els.linkComparePdf.href = comp.pdf ? (comp.pdfPage > 1 ? `${comp.pdf}#page=${comp.pdfPage}` : comp.pdf) : "#";
    if (comp.image) {
      els.figureImgCompare.src = comp.image;
      els.figureImgCompare.alt = comp.label;
    } else if (comp._lazyDoc) {
      els.figureImgCompare.removeAttribute("src");
      els.figureImgCompare.alt = `Rendering ${comp.label}...`;
      renderCellPdfPage(comp._lazyDoc, comp.pdfPage).then((res) => {
        comp.image = res.url;
        comp.width = res.width;
        comp.height = res.height;
        state.activeObjectUrls.push(res.url);
        if (state.compareMode && state.compareFigureId === comp.id) {
          els.figureImgCompare.src = res.url;
          els.figureImgCompare.alt = comp.label;
          applyFigureZoom();
        }
      });
    }
  }

  els.figureLegendTitle.textContent = fig.label;
  if (fig.legendParagraphs?.length) {
    els.figureLegendBody.innerHTML = fig.legendParagraphs
      .map((p) => `<p>${renderRunsHtml(p.runs, false)}</p>`)
      .join("");
  } else {
    els.figureLegendBody.innerHTML = `<p>No matching legend found in Manuscript or Supplementary Material for ${escapeHtml(fig.label)}.</p>`;
  }
  bindDocumentInteractiveEvents(els.figureLegendBody);
  applyFigureZoom();
}

function applyFigureZoom() {
  const applyToImg = (viewport, img) => {
    if (state.figureZoom === "fit") {
      viewport.classList.remove("zoomed");
      img.style.width = "100%";
    } else {
      const scale = parseFloat(state.figureZoom);
      viewport.classList.add("zoomed");
      const baseW = viewport.clientWidth > 60 ? viewport.clientWidth - 32 : 700;
      img.style.width = `${Math.round(baseW * scale)}px`;
    }
  };
  applyToImg(els.figureViewportPrimary, els.figureImgPrimary);
  if (state.compareMode) applyToImg(els.figureViewportCompare, els.figureImgCompare);
}

function stepFigure(delta) {
  if (!state.figures.length) return;
  const idx = state.figures.findIndex((f) => f.id === state.activeFigureId);
  const nextIdx = ((idx === -1 ? 0 : idx) + delta + state.figures.length) % state.figures.length;
  state.activeFigureId = state.figures[nextIdx].id;
  renderFigureStage();
}

function setupDragPan(viewport) {
  let isDown = false;
  let startX = 0;
  let startY = 0;
  let scrollLeft = 0;
  let scrollTop = 0;

  viewport.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    isDown = true;
    startX = e.pageX - viewport.offsetLeft;
    startY = e.pageY - viewport.offsetTop;
    scrollLeft = viewport.scrollLeft;
    scrollTop = viewport.scrollTop;
  });
  window.addEventListener("mouseup", () => {
    isDown = false;
  });
  viewport.addEventListener("mousemove", (e) => {
    if (!isDown) return;
    e.preventDefault();
    viewport.scrollLeft = scrollLeft - (e.pageX - viewport.offsetLeft - startX);
    viewport.scrollTop = scrollTop - (e.pageY - viewport.offsetTop - startY);
  });
}

function renderTableStage() {
  const tbl = state.tables.find((t) => t.id === state.activeTableId) || state.tables[0];
  if (!tbl) {
    els.tableMetaBar.innerHTML = `<span>No tables loaded.</span>`;
    els.tableHead.innerHTML = "";
    els.tableBody.innerHTML = "";
    els.tableFooter.innerHTML = "";
    return;
  }

  els.tableSelector.value = tbl.id;

  // Dynamic P < 0.05 quick filter if any p-value column exists
  els.tableQuickFilters.innerHTML = "";
  const pColIdx = tbl.headers.findIndex((h) => /(?:^|\b)(?:p|p[-_\s]?val(?:ue)?|ph\s*p|rank\s*p|padj|fdr)(?:\b|$)/i.test(h) || /\bp\b/i.test(h));
  if (pColIdx !== -1) {
    const wrap = document.createElement("div");
    wrap.className = "segmented-control compact";
    [
      { id: "all", label: "All" },
      { id: "p_sig", label: "P < 0.05" },
    ].forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `seg-btn ${state.tableQuickFilter === p.id ? "active" : ""}`;
      btn.textContent = p.label;
      btn.addEventListener("click", () => {
        state.tableQuickFilter = p.id;
        state.tablePage = 1;
        renderTableStage();
      });
      wrap.appendChild(btn);
    });
    els.tableQuickFilters.appendChild(wrap);
  }

  els.tableHead.innerHTML = `<tr>${tbl.headers
    .map((h, i) => {
      const ind = state.tableSortCol === i ? (state.tableSortAsc ? " ↑" : " ↓") : "";
      return `<th data-col="${i}">${escapeHtml(h)}${ind}</th>`;
    })
    .join("")}</tr>`;

  els.tableHead.querySelectorAll("th").forEach((th) => {
    th.addEventListener("click", () => {
      const col = parseInt(th.dataset.col, 10);
      if (state.tableSortCol === col) state.tableSortAsc = !state.tableSortAsc;
      else {
        state.tableSortCol = col;
        state.tableSortAsc = true;
      }
      renderTableStage();
    });
  });

  renderTableRows();
}

function getFilteredSortedRows(tbl) {
  const q = state.tableFilter.trim().toLowerCase();
  const pCols = tbl.headers
    .map((h, idx) => (/(?:^|\b)(?:p|p[-_\s]?val(?:ue)?|ph\s*p|rank\s*p|padj|fdr)(?:\b|$)/i.test(h) || /\bp\b/i.test(h) ? idx : -1))
    .filter((i) => i !== -1);

  let rows = tbl.rows.filter((r) => {
    if (state.tableQuickFilter === "p_sig" && pCols.length) {
      const hasSig = pCols.some((ci) => {
        const v = parseFloat(r[ci]);
        return !Number.isNaN(v) && v < 0.05;
      });
      if (!hasSig) return false;
    }
    if (!q) return true;
    return r.some((cell) => String(cell).toLowerCase().includes(q));
  });

  if (state.tableSortCol >= 0) {
    const col = state.tableSortCol;
    const dir = state.tableSortAsc ? 1 : -1;
    rows = [...rows].sort((a, b) => {
      const av = a[col] ?? "";
      const bv = b[col] ?? "";
      const an = parseFloat(av);
      const bn = parseFloat(bv);
      if (!Number.isNaN(an) && !Number.isNaN(bn) && String(av).trim() !== "" && String(bv).trim() !== "") {
        return (an - bn) * dir;
      }
      return String(av).localeCompare(String(bv)) * dir;
    });
  }
  return rows;
}

function renderTableRows() {
  const tbl = state.tables.find((t) => t.id === state.activeTableId) || state.tables[0];
  if (!tbl) return;

  const filtered = getFilteredSortedRows(tbl);
  const totalPages = Math.max(1, Math.ceil(filtered.length / state.tablePageSize));
  state.tablePage = Math.min(state.tablePage, totalPages);
  const start = (state.tablePage - 1) * state.tablePageSize;
  const slice = filtered.slice(start, start + state.tablePageSize);

  els.tableMetaBar.innerHTML = `
    <span><strong>${escapeHtml(tbl.title)}</strong></span>
    <span>Showing ${filtered.length.toLocaleString()} of ${tbl.rowCount.toLocaleString()} rows</span>
  `;

  els.tableBody.innerHTML = slice
    .map((row) => {
      const cells = row
        .map((val, cIdx) => {
          let cls = "";
          const hdr = (tbl.headers[cIdx] || "").toLowerCase();
          if (/(?:^|\b)(?:p|p[-_\s]?val(?:ue)?|ph\s*p|rank\s*p|padj|fdr)(?:\b|$)/i.test(hdr) || /\bp\b/i.test(hdr)) {
            const pv = parseFloat(val);
            if (!Number.isNaN(pv) && pv < 0.05) {
              cls = hdr.includes("ph") ? "cell-status-warn" : "cell-status-ok";
            }
          }
          const display = formatTableCell(val);
          if (/^https?:\/\//i.test(display.trim())) {
            return `<td class="cell-nowrap"><a class="compact-link" href="${escapeHtml(display.trim())}" target="_blank" rel="noopener">Download link</a></td>`;
          }
          if (!display.includes(" ") && display.length <= 36) {
            cls = cls ? `${cls} cell-nowrap` : "cell-nowrap";
          }
          return `<td class="${cls}">${escapeHtml(display)}</td>`;
        })
        .join("");
      return `<tr>${cells}</tr>`;
    })
    .join("");

  const notesText = tbl.notes && tbl.notes.length ? tbl.notes.join(" | ") : "";
  els.tableFooter.innerHTML = `
    <div style="flex:1 1 auto;">${escapeHtml(notesText)}</div>
    <div style="display:flex;align-items:center;gap:8px;">
      <button type="button" class="compact-btn" id="btn-tbl-prev" ${state.tablePage <= 1 ? "disabled" : ""}>Prev</button>
      <span>Page ${state.tablePage} of ${totalPages}</span>
      <button type="button" class="compact-btn" id="btn-tbl-next" ${state.tablePage >= totalPages ? "disabled" : ""}>Next</button>
    </div>
  `;

  $("btn-tbl-prev")?.addEventListener("click", () => {
    if (state.tablePage > 1) {
      state.tablePage--;
      renderTableRows();
    }
  });
  $("btn-tbl-next")?.addEventListener("click", () => {
    if (state.tablePage < totalPages) {
      state.tablePage++;
      renderTableRows();
    }
  });
}

function formatTableCell(val) {
  const s = String(val ?? "");
  if (/^-?\d+\.\d{7,}$/.test(s)) {
    const n = parseFloat(s);
    if (!Number.isNaN(n)) {
      if (Math.abs(n) < 0.001 && n !== 0) return n.toExponential(2);
      return n.toFixed(4);
    }
  }
  return s;
}

function exportCurrentTableCsv() {
  const tbl = state.tables.find((t) => t.id === state.activeTableId);
  if (!tbl) return;
  const rows = getFilteredSortedRows(tbl);
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [tbl.headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${tbl.id}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function runGlobalSearch(rawQuery) {
  const q = rawQuery.trim();
  state.searchQuery = q;
  renderDocument();

  if (q.length < 2) {
    els.searchPopover.classList.add("hidden");
    return;
  }

  const ql = q.toLowerCase();
  const hits = [];

  if (state.manuscript) {
    for (const p of state.manuscript.paragraphs) {
      if (p.text.toLowerCase().includes(ql)) {
        hits.push({
          kind: "manuscript",
          id: `M-${p.id}`,
          loc: `Manuscript · ${p.id} (${p.sectionTitle || ""})`,
          snippet: p.text,
        });
        if (hits.length >= 12) break;
      }
    }
  }

  if (state.supplementary) {
    for (const p of state.supplementary.paragraphs) {
      if (p.text.toLowerCase().includes(ql)) {
        hits.push({
          kind: "supplementary",
          id: `S-${p.id}`,
          loc: `Supplementary · ${p.id} (${p.sectionTitle || ""})`,
          snippet: p.text,
        });
        if (hits.length >= 18) break;
      }
    }
  }

  for (const fig of state.figures) {
    const leg = fig.legendParagraphs?.map((p) => p.runs.map((r) => r.text).join("")).join(" ") || "";
    const inLegend = leg.toLowerCase().includes(ql);
    const idxPdf = (fig.searchText || "").toLowerCase().indexOf(ql);
    if (inLegend || idxPdf !== -1) {
      const snip = inLegend ? leg : fig.searchText.slice(Math.max(0, idxPdf - 40), idxPdf + 120);
      hits.push({
        kind: "figure",
        id: fig.id,
        loc: `${fig.label} (${inLegend ? "Legend" : "Figure text"})`,
        snippet: snip,
      });
    }
  }

  for (const tbl of state.tables) {
    const matchRow = tbl.rows.find((r) => r.some((c) => String(c).toLowerCase().includes(ql)));
    if (matchRow || tbl.title.toLowerCase().includes(ql)) {
      hits.push({
        kind: "table",
        id: tbl.id,
        loc: `Table ${tbl.id}`,
        snippet: matchRow ? matchRow.slice(0, 5).join(" | ") : tbl.title,
      });
    }
  }

  if (!hits.length) {
    els.searchPopover.innerHTML = `<div style="padding:10px;font-size:13.5px;color:#4b5563;">No matches for "${escapeHtml(q)}"</div>`;
  } else {
    els.searchPopover.innerHTML = hits
      .slice(0, 24)
      .map(
        (h, i) => `
        <button type="button" class="search-hit-item" data-hit-idx="${i}">
          <span class="search-hit-loc">${escapeHtml(h.loc)}</span>
          <span class="search-hit-snippet">${escapeHtml(h.snippet)}</span>
        </button>`
      )
      .join("");

    els.searchPopover.querySelectorAll(".search-hit-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const hit = hits[parseInt(btn.dataset.hitIdx, 10)];
        els.searchPopover.classList.add("hidden");
        if (hit.kind === "manuscript" || hit.kind === "supplementary") {
          setActiveDoc(hit.kind);
          if (state.layout !== "split" && state.layout !== "reader") setLayout("split");
          const target = document.getElementById(hit.id);
          if (target) {
            target.scrollIntoView({ behavior: "smooth", block: "center" });
            flashElement(target);
          }
        } else if (hit.kind === "figure") {
          state.activeFigureId = hit.id;
          setActiveStage("figures");
          if (state.layout === "reader") setLayout("split");
          renderFigureStage();
        } else if (hit.kind === "table") {
          state.activeTableId = hit.id;
          state.tableFilter = q;
          els.tableSearch.value = q;
          state.tablePage = 1;
          setActiveStage("tables");
          if (state.layout === "reader") setLayout("split");
          renderTableStage();
        }
      });
    });
  }
  els.searchPopover.classList.remove("hidden");
}

function openNoteModal(anchor) {
  state.pendingAnchor = anchor;
  els.noteAnchorPreview.innerHTML = `<strong>${escapeHtml(anchor.label)}</strong><div style="margin-top:4px;">${escapeHtml(anchor.excerpt)}</div>`;
  els.noteTextInput.value = "";
  els.noteBackdrop.classList.remove("hidden");
  els.noteTextInput.focus();
}

function closeNoteModal() {
  els.noteBackdrop.classList.add("hidden");
  state.pendingAnchor = null;
}

function commitPendingNote() {
  const text = els.noteTextInput.value.trim();
  if (!text || !state.pendingAnchor) return;

  state.review.notes.push({
    id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: state.pendingAnchor.type,
    refId: state.pendingAnchor.refId,
    label: state.pendingAnchor.label,
    category: state.pendingCat,
    text,
    createdAt: new Date().toISOString(),
  });

  saveReview();
  closeNoteModal();
  renderDocument();
  renderReviewPad();
}

function deleteNote(noteId) {
  state.review.notes = state.review.notes.filter((n) => n.id !== noteId);
  saveReview();
  renderDocument();
  renderReviewPad();
}

function renderReviewPad() {
  if (!state.review.notes.length) {
    els.anchoredNotesList.innerHTML = `<p style="color:#4b5563;font-size:15.5px;margin:0;">No anchored notes yet. Click "+ Note" beside any paragraph or "+ Cite figure" / "+ Cite table" to anchor feedback directly to the manuscript.</p>`;
  } else {
    els.anchoredNotesList.innerHTML = state.review.notes
      .map(
        (n) => `
        <div class="review-note-item" data-cat="${escapeHtml(n.category)}">
          <div class="review-note-meta">
            <button type="button" class="review-note-anchor-btn" data-jump-note="${escapeHtml(n.id)}">${capitalize(n.category)} · ${escapeHtml(n.label)}</button>
            <button type="button" class="compact-btn" data-remove-note="${escapeHtml(n.id)}">Remove</button>
          </div>
          <div class="review-note-body">${escapeHtml(n.text)}</div>
        </div>`
      )
      .join("");

    els.anchoredNotesList.querySelectorAll("[data-remove-note]").forEach((btn) => {
      btn.addEventListener("click", () => deleteNote(btn.dataset.removeNote));
    });

    els.anchoredNotesList.querySelectorAll("[data-jump-note]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const note = state.review.notes.find((x) => x.id === btn.dataset.jumpNote);
        if (!note) return;
        if (note.type === "paragraph") {
          setActiveDoc(note.refId.startsWith("S-") ? "supplementary" : "manuscript");
          if (state.layout !== "split" && state.layout !== "reader") setLayout("split");
          const el = document.getElementById(note.refId);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
            flashElement(el);
          }
        } else if (note.type === "figure") {
          state.activeFigureId = note.refId;
          setActiveStage("figures");
          renderFigureStage();
        } else if (note.type === "table") {
          state.activeTableId = note.refId;
          setActiveStage("tables");
          renderTableStage();
        }
      });
    });
  }

  els.rigorChecklist.innerHTML = state.review.checklist
    .map(
      (item, idx) => `
      <label class="rigor-item">
        <input type="checkbox" data-chk-idx="${idx}" ${item.checked ? "checked" : ""} />
        <span>${escapeHtml(item.label)}</span>
      </label>`
    )
    .join("");

  els.rigorChecklist.querySelectorAll("[data-chk-idx]").forEach((chk) => {
    chk.addEventListener("change", (e) => {
      const i = parseInt(e.target.dataset.chkIdx, 10);
      state.review.checklist[i].checked = e.target.checked;
      saveReview();
    });
  });
}

function buildReportMarkdown() {
  const recLabels = {
    undecided: "Undecided",
    minor: "Minor Revision",
    major: "Major Revision",
    accept: "Accept in Principle",
    reject: "Reject / Transfer",
  };
  const title = state.manuscript?.title || "Manuscript Review";
  const byCat = (cat) => state.review.notes.filter((n) => n.category === cat);
  const formatList = (arr) =>
    arr.length ? arr.map((n, i) => `${i + 1}. **[${n.label}]** ${n.text}`).join("\n") : "_None noted._";
  const checksDone = state.review.checklist
    .map((c) => `- [${c.checked ? "x" : " "}] ${c.label}`)
    .join("\n");

  return [
    `# Peer Review Report`,
    ``,
    `**Manuscript:** ${title}`,
    `**Recommendation:** ${recLabels[state.review.recommendation] || state.review.recommendation}`,
    `**Date:** ${new Date().toISOString().slice(0, 10)}`,
    ``,
    `## 1. Summary and Overall Significance`,
    state.review.summary.trim() || "_No summary entered._",
    ``,
    `## 2. Major Comments`,
    formatList(byCat("major")),
    ``,
    `## 3. Minor Comments`,
    formatList(byCat("minor")),
    ``,
    `## 4. Questions & Verification Items`,
    formatList(byCat("question")),
    ``,
    `## 5. Confirmed / Verified Points`,
    formatList(byCat("verified")),
    ``,
    `## 6. Peer-Review Rigor Checklist`,
    checksDone,
    ``,
    `## 7. Confidential Comments to the Editor`,
    state.review.confidential.trim() || "_None._",
  ].join("\n");
}

async function copyReportMarkdown() {
  const md = buildReportMarkdown();
  try {
    await navigator.clipboard.writeText(md);
    const prev = els.btnCopyReport.textContent;
    els.btnCopyReport.textContent = "Copied";
    setTimeout(() => {
      els.btnCopyReport.textContent = prev;
    }, 1500);
  } catch {
    downloadReportMarkdown();
  }
}

function downloadReportMarkdown() {
  const md = buildReportMarkdown();
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "peer-review-report.md";
  a.click();
  URL.revokeObjectURL(url);
}

function setupSplitResizer() {
  let dragging = false;
  els.splitResizer.addEventListener("mousedown", () => {
    if (state.layout !== "split" || window.innerWidth <= 960) return;
    dragging = true;
    els.splitResizer.classList.add("dragging");
    document.body.style.cursor = "col-resize";
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    const railW = state.railCollapsed ? 0 : 248;
    const avail = window.innerWidth - railW - 6;
    if (avail <= 400) return;
    const leftW = Math.max(320, Math.min(avail - 320, e.clientX - railW));
    const rightW = avail - leftW;
    els.workbenchMain.style.gridTemplateColumns = `${railW}px ${leftW}px 6px ${rightW}px`;
  });
  window.addEventListener("mouseup", () => {
    if (!dragging) return;
    dragging = false;
    els.splitResizer.classList.remove("dragging");
    document.body.style.cursor = "";
  });
}

function flashElement(el) {
  el.classList.add("flash-highlight");
  setTimeout(() => el.classList.remove("flash-highlight"), 1500);
}

function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
}

init();
