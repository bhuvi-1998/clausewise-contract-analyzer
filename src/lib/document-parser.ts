export const MAX_CONTRACT_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_CONTRACT_TEXT_CHARACTERS = 120_000;

export async function extractContractText(file: File): Promise<string> {
  if (file.size > MAX_CONTRACT_FILE_BYTES) {
    throw new Error("This file is too large for the demo. Choose a file under 20 MB.");
  }

  const extension = file.name.toLowerCase().split(".").pop();
  let text: string;

  if (extension === "txt" || extension === "md") {
    text = await file.text();
  } else if (extension === "pdf") {
    text = await extractPdfText(file);
  } else if (extension === "docx") {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    text = result.value;
  } else {
    throw new Error("Choose a PDF, DOCX, TXT, or Markdown file.");
  }

  const cleaned = text.replace(/\u0000/g, "").replace(/\r\n?/g, "\n").trim();
  if (!cleaned) {
    throw new Error("No readable text was found. Scanned PDFs without selectable text aren't supported yet.");
  }
  if (cleaned.length > MAX_CONTRACT_TEXT_CHARACTERS) {
    throw new Error("This document contains too much text for the demo. Try a shorter document.");
  }

  return cleaned;
}

async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();

  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  try {
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ("str" in item && typeof item.str === "string" ? item.str : ""))
        .filter((item) => item.length > 0)
        .join(" ");
      pages.push(pageText);
    }
    return pages.join("\n\n");
  } finally {
    await pdf.destroy();
  }
}