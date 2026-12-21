export async function collectFilesFromDataTransfer(dataTransfer) {
  const files = [];
  const items = dataTransfer?.items;
  if (!items) return Array.from(dataTransfer?.files || []);

  const readEntry = async (entry) => {
    if (entry.isFile) {
      await new Promise((resolve) => {
        entry.file((f) => {
          files.push(f);
          resolve();
        });
      });
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      let batch = [];
      do {
        batch = await new Promise((resolve) => reader.readEntries(resolve));
        for (const child of batch) await readEntry(child);
      } while (batch.length > 0);
    }
  };

  const entries = [];
  for (const item of items) {
    const entry = item.webkitGetAsEntry ? item.webkitGetAsEntry() : null;
    if (entry) entries.push(entry);
  }
  if (entries.length) {
    for (const entry of entries) await readEntry(entry);
    return files;
  }
  return Array.from(dataTransfer.files || []);
}

export function classifySubmissionFiles(fileList) {
  const files = Array.from(fileList).filter((f) => !f.name.startsWith(".") && !f.name.startsWith("~$"));
  const docxFiles = files.filter((f) => /\.docx$/i.test(f.name));
  const tableFiles = files.filter((f) => /\.(xlsx|xls|csv|tsv)$/i.test(f.name));
  const pdfFiles = files.filter((f) => /\.pdf$/i.test(f.name));
  const imageFiles = files.filter((f) => /\.(png|jpe?g|webp|svg)$/i.test(f.name));

  const roles = [];

  // Classify DOCX files
  const suppDocx = [];
  const mainDocx = [];
  for (const f of docxFiles) {
    if (/(?:supp|extended|appendix|si[-_\s])/i.test(f.name)) suppDocx.push(f);
    else mainDocx.push(f);
  }
  if (!mainDocx.length && suppDocx.length > 1) {
    // Largest non-explicit file fallback
    suppDocx.sort((a, b) => b.size - a.size);
    mainDocx.push(suppDocx.shift());
  }
  mainDocx.sort((a, b) => b.size - a.size);
  if (mainDocx[0]) {
    roles.push({ file: mainDocx[0], role: "manuscript" });
    for (let i = 1; i < mainDocx.length; i++) roles.push({ file: mainDocx[i], role: "supplementary" });
  }
  for (const f of suppDocx) roles.push({ file: f, role: "supplementary" });

  // Classify PDF files
  for (const f of pdfFiles) {
    if (
      !mainDocx.length &&
      (pdfFiles.length === 1 ||
        /(?:cancer[-_\s]?cell|molecular[-_\s]?cell|cell[-_\s]?press|immunity|neuron|manuscript|draft|_r\d|combined)/i.test(f.name))
    ) {
      roles.push({ file: f, role: "cell_combined_pdf" });
    } else if (/manuscript|main[-_\s]?text|paper/i.test(f.name) && !mainDocx.length) {
      roles.push({ file: f, role: "manuscript_pdf" });
    } else if (/(?:supp|extended|ed[-_\s]?fig|fig[-_\s]?s\d)/i.test(f.name)) {
      roles.push({ file: f, role: "supp_figure_pdf" });
    } else {
      roles.push({ file: f, role: "figure_pdf" });
    }
  }

  for (const f of imageFiles) roles.push({ file: f, role: "figure_image" });
  for (const f of tableFiles) roles.push({ file: f, role: "table" });

  return roles;
}
