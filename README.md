# Peer Review Workbench

A **100% local-first, privacy-preserving academic peer-review workbench** built for journal reviewers (Nature, Science, Cell, and multi-file submission packages) who receive a manuscript as separate Word documents, multi-sheet Excel supplementary tables, and individual/multi-page Figure PDFs.

## Privacy Guarantee (Zero Server Upload)

Peer-reviewed manuscripts are confidential. **Nothing ever leaves your browser:**
- All `.docx` parsing ([JSZip](https://stuk.github.io/jszip/) + XML), `.xlsx`/`.csv` parsing ([SheetJS](https://sheetjs.com/)), and `.pdf` rendering & text extraction ([PDF.js](https://mozilla.github.io/pdf.js/)) run **exclusively in client-side browser memory**.
- No backend server, no analytics, no external API calls for file processing.
- All vendor libraries are self-hosted in `vendor/`.
- Review notes and checklists are stored locally in browser `localStorage`, scoped per manuscript title hash.
- The public repository ships only with a **100% synthetic sample dataset** (`demo/syntheticDemo.js`) so reviewers can preview the UI immediately before loading their own folder.

## Features

- **Folder / Multi-File Drag-and-Drop**: Drop an entire submission folder containing:
  - Main manuscript (`.docx` or `.pdf`)
  - Supplementary material (`.docx`)
  - Main figures (`Figure 1.pdf`..`Figure N.pdf`, or images)
  - Supplementary / Extended Data figures (`Supplementary Figures.pdf` multi-page or individual PDFs)
  - Supplementary tables (`.xlsx`, `.xls`, `.csv`, `.tsv`)
- **Smart Inline Cross-References**: Automatically links `Fig. 1`, `Extended Data Fig. 1`, `Fig. S1`, `Table S1`, `Supplementary Methods`, and superscript citation numbers (`1,2`) in the reading pane directly to the right-hand Figure Light-Table, Data Tables Explorer, or reference popover.
- **High-Resolution Figure Light-Table & Compare Mode**: Automatically pairs Figure PDFs with their exact legends extracted from Word, supports `Fit` / `100%` / `175%` / `275%` zoom + drag-to-pan, side-by-side **Compare** mode (e.g., Main Figure vs. Supplementary Figure), and one-click raw PDF opening.
- **Interactive Supplementary Tables Explorer**: Multi-sheet switcher, live row filtering, numeric-aware column sorting, `P < 0.05` quick filter and highlighting on statistical p-value columns, pagination for large tables, and CSV export.
- **Side-by-Side Supplementary Text**: Read `Supplementary Methods` alongside the main manuscript `Results` or `Methods`.
- **Global Search (`Cmd/Ctrl + K`)**: Instant search across manuscript text, supplementary text, figure legends, PDF-extracted figure text, and table rows.
- **Anchored Peer-Review Pad**: Attach `Major`, `Minor`, `Question`, or `Verified` notes directly to paragraph IDs (`P7`), figures, or tables, complete a rigor checklist, and export a formatted Markdown peer-review report.

## Local Development

Zero build step required. Serve the directory over HTTP:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Deploy to Vercel or GitHub Pages

1. Create a new GitHub repository and push this directory (`main` branch).
2. **Vercel**: Import the GitHub repository in Vercel (Framework Preset: `Other`, Output Directory: `.`). `vercel.json` is preconfigured with `Referrer-Policy: no-referrer` and `X-Content-Type-Options: nosniff`.
3. **GitHub Pages**: Enable **Settings -> Pages -> Source: GitHub Actions**; `.github/workflows/pages.yml` deploys automatically on push to `main`.
