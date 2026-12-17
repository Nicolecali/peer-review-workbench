// 100% synthetic demo dataset for public preview. Contains zero real manuscript data.

function svgToDataUrl(svgString) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
}

const DEMO_FIG1_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 640" width="960" height="640" font-family="Inter, Arial, sans-serif">
  <rect width="960" height="640" fill="#ffffff"/>
  <text x="32" y="42" font-size="22" font-weight="700" fill="#111827">A</text>
  <text x="64" y="42" font-size="16" font-weight="600" fill="#111827">Synthetic Registration Pipeline Overview (Sample Benchmark)</text>

  <rect x="64" y="72" width="180" height="110" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="154" y="114" text-anchor="middle" font-size="14" font-weight="600" fill="#0f172a">Synthetic Grid</text>
  <text x="154" y="138" text-anchor="middle" font-size="12" fill="#475569">2,400 simulated tiles</text>
  <text x="154" y="158" text-anchor="middle" font-size="12" fill="#475569">Noise sigma = 0.15</text>

  <line x1="244" y1="127" x2="314" y2="127" stroke="#64748b" stroke-width="2"/>
  <polygon points="314,122 324,127 314,132" fill="#64748b"/>

  <rect x="328" y="72" width="210" height="110" rx="8" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.5"/>
  <text x="433" y="114" text-anchor="middle" font-size="14" font-weight="600" fill="#0f172a">Anchor Alignment</text>
  <text x="433" y="138" text-anchor="middle" font-size="12" fill="#334155">Rigid + B-spline warp</text>
  <text x="433" y="158" text-anchor="middle" font-size="12" fill="#334155">Tolerance &lt; 1.2 px</text>

  <line x1="538" y1="127" x2="608" y2="127" stroke="#64748b" stroke-width="2"/>
  <polygon points="608,122 618,127 608,132" fill="#64748b"/>

  <rect x="622" y="72" width="270" height="110" rx="8" fill="#fef2f2" stroke="#b91c1c" stroke-width="1.5"/>
  <text x="757" y="114" text-anchor="middle" font-size="14" font-weight="600" fill="#991b1b">Validation Metrics</text>
  <text x="757" y="138" text-anchor="middle" font-size="12" fill="#334155">Dice overlap: 0.94 (IQR 0.91-0.96)</text>
  <text x="757" y="158" text-anchor="middle" font-size="12" fill="#334155">Runtime: 1.8 s per tile</text>

  <text x="32" y="248" font-size="22" font-weight="700" fill="#111827">B</text>
  <text x="64" y="248" font-size="16" font-weight="600" fill="#111827">Alignment Error Across Synthetic Drift Conditions</text>

  <line x1="110" y1="290" x2="110" y2="560" stroke="#334155" stroke-width="1.5"/>
  <line x1="110" y1="560" x2="880" y2="560" stroke="#334155" stroke-width="1.5"/>

  <rect x="170" y="450" width="90" height="110" fill="#2563eb" opacity="0.85"/>
  <rect x="330" y="390" width="90" height="170" fill="#0f766e" opacity="0.85"/>
  <rect x="490" y="330" width="90" height="230" fill="#d97706" opacity="0.85"/>
  <rect x="650" y="485" width="90" height="75" fill="#b91c1c" opacity="0.9"/>

  <text x="215" y="585" text-anchor="middle" font-size="13" fill="#334155">Baseline</text>
  <text x="375" y="585" text-anchor="middle" font-size="13" fill="#334155">Rigid Only</text>
  <text x="535" y="585" text-anchor="middle" font-size="13" fill="#334155">Affine</text>
  <text x="695" y="585" text-anchor="middle" font-size="13" font-weight="600" fill="#991b1b">Joint Model</text>

  <text x="215" y="440" text-anchor="middle" font-size="12" fill="#1e293b">2.4 px</text>
  <text x="375" y="380" text-anchor="middle" font-size="12" fill="#1e293b">3.6 px</text>
  <text x="535" y="320" text-anchor="middle" font-size="12" fill="#1e293b">4.8 px</text>
  <text x="695" y="475" text-anchor="middle" font-size="12" font-weight="600" fill="#991b1b">1.1 px</text>
</svg>
`);

const DEMO_FIGS1_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 520" width="960" height="520" font-family="Inter, Arial, sans-serif">
  <rect width="960" height="520" fill="#ffffff"/>
  <text x="32" y="42" font-size="22" font-weight="700" fill="#111827">A</text>
  <text x="64" y="42" font-size="16" font-weight="600" fill="#111827">Supplementary Sensitivity Sweep Across Synthetic Noise Levels</text>
  <line x1="96" y1="90" x2="96" y2="440" stroke="#334155" stroke-width="1.5"/>
  <line x1="96" y1="440" x2="880" y2="440" stroke="#334155" stroke-width="1.5"/>
  <polyline fill="none" stroke="#b91c1c" stroke-width="3" points="140,140 310,165 480,205 650,260 820,330"/>
  <polyline fill="none" stroke="#64748b" stroke-width="2.5" stroke-dasharray="6,5" points="140,210 310,270 480,340 650,390 820,420"/>
  <circle cx="140" cy="140" r="5" fill="#b91c1c"/>
  <circle cx="310" cy="165" r="5" fill="#b91c1c"/>
  <circle cx="480" cy="205" r="5" fill="#b91c1c"/>
  <circle cx="650" cy="260" r="5" fill="#b91c1c"/>
  <circle cx="820" cy="330" r="5" fill="#b91c1c"/>
  <text x="720" y="135" font-size="13" font-weight="600" fill="#b91c1c">Joint Model (solid)</text>
  <text x="720" y="160" font-size="13" fill="#475569">Baseline (dashed)</text>
  <text x="480" y="482" text-anchor="middle" font-size="13" fill="#334155">Simulated Gaussian Noise Level (0.05 to 0.45)</text>
</svg>
`);

export function createSyntheticDemoBundle() {
  const manuscript = {
    fileName: "Demo_Manuscript.docx (Synthetic Sample)",
    title: "Benchmark evaluation of multi-channel coordinate alignment on synthetic tissue grids",
    paragraphs: [
      {
        id: "P1",
        kind: "title",
        sectionId: "frontmatter",
        sectionTitle: "Title & Authors",
        text: "Benchmark evaluation of multi-channel coordinate alignment on synthetic tissue grids",
        runs: [{ text: "Benchmark evaluation of multi-channel coordinate alignment on synthetic tissue grids", bold: true, italic: false, sup: false, sub: false }],
      },
      {
        id: "P2",
        kind: "frontmatter_meta",
        sectionId: "frontmatter",
        sectionTitle: "Title & Authors",
        text: "Synthetic Demo Submission (Zero real manuscript data included). Drop your own .docx, .xlsx, and .pdf files at the top bar to review locally in your browser.",
        runs: [{ text: "Synthetic Demo Submission (Zero real manuscript data included). Drop your own .docx, .xlsx, and .pdf files at the top bar to review locally in your browser.", bold: false, italic: false, sup: false, sub: false }],
      },
      {
        id: "P3",
        kind: "section_heading",
        sectionId: "abstract",
        sectionTitle: "Abstract",
        text: "Abstract",
        runs: [{ text: "Abstract", bold: true, italic: false, sup: false, sub: false }],
      },
      {
        id: "P4",
        kind: "body",
        sectionId: "abstract",
        sectionTitle: "Abstract",
        text: "Accurate alignment of multi-round imaging coordinates is essential for quantitative spatial benchmarking. Using 2,400 synthetic tissue tiles with controlled geometric drift, we compare rigid, affine, and joint B-spline alignment pipelines. The joint model lowers median landmark error to 1.1 pixels while maintaining robustness across simulated noise perturbations.",
        runs: [{ text: "Accurate alignment of multi-round imaging coordinates is essential for quantitative spatial benchmarking. Using 2,400 synthetic tissue tiles with controlled geometric drift, we compare rigid, affine, and joint B-spline alignment pipelines. The joint model lowers median landmark error to 1.1 pixels while maintaining robustness across simulated noise perturbations.", bold: false, italic: false, sup: false, sub: false }],
      },
      {
        id: "P5",
        kind: "section_heading",
        sectionId: "results",
        sectionTitle: "Results",
        text: "Results",
        runs: [{ text: "Results", bold: true, italic: false, sup: false, sub: false }],
      },
      {
        id: "P6",
        kind: "subsection_heading",
        sectionId: "results",
        sectionTitle: "Results",
        text: "Joint coordinate alignment reduces drift error on synthetic benchmarks",
        runs: [{ text: "Joint coordinate alignment reduces drift error on synthetic benchmarks", bold: true, italic: false, sup: false, sub: false }],
      },
      {
        id: "P7",
        kind: "body",
        sectionId: "results",
        sectionTitle: "Results",
        text: "Across 2,400 synthetic benchmark tiles (Table S1), the joint alignment workflow achieved a median registration residual of 1.1 px (Fig. 1A, B), outperforming rigid-only and affine baselines (P < 0.001, paired Wilcoxon test)1. Under elevated simulated Gaussian noise (Fig. S1A), performance remained stable up to sigma = 0.35 before diverging in low-contrast quadrants (Table S2).",
        runs: [
          { text: "Across 2,400 synthetic benchmark tiles (Table S1), the joint alignment workflow achieved a median registration residual of 1.1 px (Fig. 1A, B), outperforming rigid-only and affine baselines (", bold: false, italic: false, sup: false, sub: false },
          { text: "P", bold: false, italic: true, sup: false, sub: false },
          { text: " < 0.001, paired Wilcoxon test)", bold: false, italic: false, sup: false, sub: false },
          { text: "1", bold: false, italic: false, sup: true, sub: false },
          { text: ". Under elevated simulated Gaussian noise (Fig. S1A), performance remained stable up to sigma = 0.35 before diverging in low-contrast quadrants (Table S2).", bold: false, italic: false, sup: false, sub: false },
        ],
      },
      {
        id: "P8",
        kind: "section_heading",
        sectionId: "methods",
        sectionTitle: "Methods",
        text: "Methods",
        runs: [{ text: "Methods", bold: true, italic: false, sup: false, sub: false }],
      },
      {
        id: "P9",
        kind: "body",
        sectionId: "methods",
        sectionTitle: "Methods",
        text: "Synthetic benchmark grids were generated with deterministic seeds and evaluated using paired non-parametric rank tests. Complete parameter grids and diagnostic checks are documented in Supplementary Methods and Table S2.",
        runs: [{ text: "Synthetic benchmark grids were generated with deterministic seeds and evaluated using paired non-parametric rank tests. Complete parameter grids and diagnostic checks are documented in Supplementary Methods and Table S2.", bold: false, italic: false, sup: false, sub: false }],
      },
      {
        id: "P10",
        kind: "section_heading",
        sectionId: "figure_legends",
        sectionTitle: "Figure legends",
        text: "Figure legends",
        runs: [{ text: "Figure legends", bold: true, italic: false, sup: false, sub: false }],
      },
      {
        id: "P11",
        kind: "figure_legend",
        sectionId: "figure_legends",
        sectionTitle: "Figure legends",
        text: "Figure 1. Synthetic registration pipeline and drift error comparison. A, Overview of synthetic tile generation, anchor alignment, and Dice overlap evaluation. B, Mean landmark error across baseline, rigid-only, affine, and joint B-spline models.",
        runs: [{ text: "Figure 1. Synthetic registration pipeline and drift error comparison. A, Overview of synthetic tile generation, anchor alignment, and Dice overlap evaluation. B, Mean landmark error across baseline, rigid-only, affine, and joint B-spline models.", bold: false, italic: false, sup: false, sub: false }],
      },
      {
        id: "P12",
        kind: "section_heading",
        sectionId: "references",
        sectionTitle: "References",
        text: "References",
        runs: [{ text: "References", bold: true, italic: false, sup: false, sub: false }],
      },
      {
        id: "P13",
        kind: "reference",
        sectionId: "references",
        sectionTitle: "References",
        text: "1. Sample Reference Entry (Synthetic Demo). Standardized coordinate benchmarking protocols for multi-round synthetic grids. J. Open Benchmark 12, 101-114 (2025).",
        runs: [{ text: "1. Sample Reference Entry (Synthetic Demo). Standardized coordinate benchmarking protocols for multi-round synthetic grids. J. Open Benchmark 12, 101-114 (2025).", bold: false, italic: false, sup: false, sub: false }],
      },
    ],
    legends: {
      fig1: {
        id: "fig1",
        label: "Figure 1",
        paragraphs: [
          {
            runs: [{ text: "Figure 1. Synthetic registration pipeline and drift error comparison. A, Overview of synthetic tile generation, anchor alignment, and Dice overlap evaluation. B, Mean landmark error across baseline, rigid-only, affine, and joint B-spline models.", bold: false, italic: false, sup: false, sub: false }],
          },
        ],
      },
    },
    references: [
      {
        num: 1,
        text: "Sample Reference Entry (Synthetic Demo). Standardized coordinate benchmarking protocols for multi-round synthetic grids. J. Open Benchmark 12, 101-114 (2025).",
      },
    ],
  };

  const supplementary = {
    fileName: "Demo_Supplementary.docx (Synthetic Sample)",
    paragraphs: [
      {
        id: "P1",
        kind: "section_heading",
        sectionId: "supp_methods",
        sectionTitle: "Supplementary methods",
        text: "Supplementary methods",
        runs: [{ text: "Supplementary methods", bold: true, italic: false, sup: false, sub: false }],
      },
      {
        id: "P2",
        kind: "body",
        sectionId: "supp_methods",
        sectionTitle: "Supplementary methods",
        text: "All synthetic grid simulations run deterministically across 5 noise tiers (sigma = 0.05 to 0.45). Hover or click '+ Note' beside any paragraph to anchor a peer-review comment directly to that section.",
        runs: [{ text: "All synthetic grid simulations run deterministically across 5 noise tiers (sigma = 0.05 to 0.45). Hover or click '+ Note' beside any paragraph to anchor a peer-review comment directly to that section.", bold: false, italic: false, sup: false, sub: false }],
      },
      {
        id: "P3",
        kind: "section_heading",
        sectionId: "supp_legends",
        sectionTitle: "Supplementary figure legends",
        text: "Supplementary figure legends",
        runs: [{ text: "Supplementary figure legends", bold: true, italic: false, sup: false, sub: false }],
      },
      {
        id: "P4",
        kind: "figure_legend",
        sectionId: "supp_legends",
        sectionTitle: "Supplementary figure legends",
        text: "Figure S1. Sensitivity curve under increasing Gaussian noise perturbations for the joint model versus baseline.",
        runs: [{ text: "Figure S1. Sensitivity curve under increasing Gaussian noise perturbations for the joint model versus baseline.", bold: false, italic: false, sup: false, sub: false }],
      },
    ],
    legends: {
      figs1: {
        id: "figs1",
        label: "Figure S1",
        paragraphs: [
          {
            runs: [{ text: "Figure S1. Sensitivity curve under increasing Gaussian noise perturbations for the joint model versus baseline.", bold: false, italic: false, sup: false, sub: false }],
          },
        ],
      },
    },
  };

  const tables = [
    {
      id: "S1_Simulation_Benchmarks",
      fileName: "Demo_Tables.xlsx",
      title: "S1 Synthetic benchmark performance summary",
      headers: ["Method", "Synthetic tiles", "Median residual (px)", "Dice overlap", "P vs baseline"],
      rows: [
        ["Baseline", "2400", "2.40", "0.81", "1.0000"],
        ["Rigid Only", "2400", "3.60", "0.74", "0.0412"],
        ["Affine", "2400", "4.80", "0.69", "0.0085"],
        ["Joint Model", "2400", "1.10", "0.94", "0.0002"],
      ],
      rowCount: 4,
      notes: ["Synthetic sample data for demonstration only."],
    },
    {
      id: "S2_Noise_Diagnostics",
      fileName: "Demo_Tables.xlsx",
      title: "S2 Noise sensitivity diagnostic checks",
      headers: ["Noise sigma", "Method", "Convergence rate", "PH / Rank P", "Status"],
      rows: [
        ["0.05", "Joint Model", "1.000", "0.4200", "ok"],
        ["0.15", "Joint Model", "0.996", "0.3100", "ok"],
        ["0.25", "Joint Model", "0.982", "0.1850", "ok"],
        ["0.35", "Joint Model", "0.941", "0.0620", "ok"],
        ["0.45", "Joint Model", "0.812", "0.0140", "warning"],
      ],
      rowCount: 5,
      notes: ["Rows with P < 0.05 are highlighted automatically when inspecting statistical tables."],
    },
  ];

  const figures = [
    {
      id: "fig1",
      number: 1,
      kind: "main",
      label: "Figure 1",
      fileName: "Demo Figure 1 (Synthetic)",
      image: DEMO_FIG1_SVG,
      pdf: DEMO_FIG1_SVG,
      pdfPage: 1,
      searchText: "Synthetic Registration Pipeline Alignment Error Baseline Rigid Affine Joint Model",
      legendParagraphs: manuscript.legends.fig1.paragraphs,
    },
    {
      id: "figs1",
      number: 1,
      kind: "supplementary",
      label: "Figure S1",
      fileName: "Demo Figure S1 (Synthetic)",
      image: DEMO_FIGS1_SVG,
      pdf: DEMO_FIGS1_SVG,
      pdfPage: 1,
      searchText: "Supplementary Sensitivity Sweep Gaussian Noise Joint Model Baseline",
      legendParagraphs: supplementary.legends.figs1.paragraphs,
    },
  ];

  return { manuscript, supplementary, tables, figures, isDemo: true };
}
