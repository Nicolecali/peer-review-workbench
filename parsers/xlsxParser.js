function cleanNumericNoise(val) {
  if (val === null || val === undefined) return "";
  if (typeof val === "number") {
    const s = String(val);
    if (/^-?\d+\.\d{10,}$/.test(s)) {
      const rounded = Number(val.toPrecision(6));
      if (Math.abs(val - rounded) < 1e-12) return String(rounded);
    }
    return s;
  }
  return String(val);
}

export async function parseSpreadsheetFile(file) {
  if (!window.XLSX) throw new Error("SheetJS (XLSX) library not loaded.");
  const buf = await file.arrayBuffer();
  const workbook = window.XLSX.read(buf, { type: "array" });

  const tables = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rawGrid = window.XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      blankrows: false,
      defval: "",
    });

    const grid = rawGrid
      .map((row) => {
        const cleaned = row.map(cleanNumericNoise);
        while (cleaned.length > 0 && cleaned[cleaned.length - 1] === "") cleaned.pop();
        return cleaned;
      })
      .filter((row) => row.some((c) => c !== ""));

    if (!grid.length) continue;

    let title = sheetName;
    let headerIdx = 0;

    // Detect single-cell title banner above actual column headers
    if (grid.length >= 2 && grid[0].filter((c) => c !== "").length === 1 && grid[1].filter((c) => c !== "").length > 1) {
      title = grid[0][0];
      headerIdx = 1;
    }

    const headers = grid[headerIdx].map((h, idx) => (h === "" ? `Col ${idx + 1}` : h));
    const numCols = headers.length;
    const dataRows = [];
    const notes = [];

    for (let r = headerIdx + 1; r < grid.length; r++) {
      const row = grid[r];
      const nonEmpty = row.filter((c) => c !== "");
      if (!nonEmpty.length) continue;
      const first = String(row[0] || "");
      const isTrailingNote =
        (nonEmpty.length === 1 && numCols > 1 && r > grid.length - 5) ||
        /^(Note:|Notes:|Source:|Table titles|Models:|PH denotes|HR and confidence|https?:\/\/)/i.test(first);

      if (isTrailingNote) {
        notes.push(nonEmpty.join(" "));
      } else {
        const padded = row.slice(0, numCols);
        while (padded.length < numCols) padded.push("");
        dataRows.push(padded);
      }
    }

    tables.push({
      id: sheetName,
      fileName: file.name,
      title,
      headers,
      rows: dataRows,
      rowCount: dataRows.length,
      notes,
    });
  }

  return tables;
}
