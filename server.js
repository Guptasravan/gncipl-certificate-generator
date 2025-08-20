
import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import multer from "multer";
import archiver from "archiver";
import { parse } from "csv-parse";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

const TEMPLATE_PATH = path.join(__dirname, "assets", "template.png");

function centerText(page, text, y, size, color = rgb(0,0,0), font) {
  const textWidth = font.widthOfTextAtSize(text, size);
  const x = (page.getWidth() - textWidth) / 2;
  page.drawText(text, { x, y, size, color, font });
}

async function makeCertificate({ name, course, date, certId }) {
  const pngBytes = fs.readFileSync(TEMPLATE_PATH);
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 points
  const png = await pdfDoc.embedPng(pngBytes);

  // Scale background image to fit page
  const bgWidth = page.getWidth();
  const bgHeight = page.getHeight();
  page.drawImage(png, { x: 0, y: 0, width: bgWidth, height: bgHeight });

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Name
  centerText(page, name || "Recipient Name", 560, 22, rgb(0.05,0.05,0.05), fontBold);

  // Course
  centerText(page, course || "Course Title", 518, 18, rgb(0.1,0.1,0.1), fontBold);

  // Date
  centerText(page, `Issued on: ${date || new Date().toISOString().slice(0,10)}`, 485, 12, rgb(0.2,0.2,0.2), font);

  // Certificate ID (small at bottom-left)
  page.drawText(`Certificate ID: ${certId || "AUTO-" + Math.random().toString(36).slice(2,8).toUpperCase()}`, {
    x: 30, y: 30, size: 10, color: rgb(0.2,0.2,0.2), font
  });

  const pdfBytes = await pdfDoc.save();
  return pdfBytes;
}

// Single certificate
app.post("/api/generate", async (req, res) => {
  try {
    const { name, course, date, certId } = req.body || {};
    const pdf = await makeCertificate({ name, course, date, certId });
    const filenameSafe = (name || "certificate").replace(/[^a-z0-9_\-]+/gi, "_");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename=${filenameSafe}.pdf`);
    return res.send(Buffer.from(pdf));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to generate certificate" });
  }
});

// Bulk via CSV upload (columns: name, course, date, certId)
const upload = multer({ storage: multer.memoryStorage() });
app.post("/api/bulk", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "CSV file required (field name: file)" });
  try {
    const records = [];
    const parser = parse(req.file.buffer, { columns: true, skip_empty_lines: true, trim: true });
    for await (const record of parser) records.push(record);

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", "attachment; filename=certificates.zip");

    const archive = archiver("zip");
    archive.on("error", (err) => res.status(500).send({ error: err.message }));
    archive.pipe(res);

    for (const r of records) {
      const pdf = await makeCertificate({
        name: r.name,
        course: r.course,
        date: r.date,
        certId: r.certId
      });
      const fname = `${(r.name || 'certificate').replace(/[^a-z0-9_\-]+/gi,'_')}.pdf`;
      archive.append(Buffer.from(pdf), { name: fname });
    }
    await archive.finalize();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to process CSV" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✅ Server running at http://localhost:${PORT}`));
