import PDFDocument from "pdfkit";
import path from "node:path";

export function renderPrescription(rx) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 0,
      autoFirstPage: false,
      bufferPages: true,
      info: { Title: "HospiCare | Prescription" },
    });
    const chunks = [];
    doc
      .on("error", reject)
      .on("data", (c) => chunks.push(c))
      .on("end", () => resolve(Buffer.concat(chunks)));
    const fonts = path.resolve("Server-Side/fonts");
    doc.registerFont("body", path.join(fonts, "NotoSans-Regular.ttf"));
    doc.registerFont("hi", path.join(fonts, "NotoSansDevanagari-Regular.ttf"));
    const ink = "#152f48",
      teal = "#006e70",
      gray = "#435e70",
      line = "#c7d8df",
      pale = "#edf6f6";
    const W = 515,
      L = 40,
      B = 765;
    const h = rx.header || {},
      ref = String(rx._id).slice(-10).toUpperCase();
    const when = new Date(
      rx.createdAt || rx._id.getTimestamp(),
    ).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });
    let y = 0;
    const rect = (x, t, w, height, c) => doc.rect(x, t, w, height).fill(c);
    const rule = (t, c = line) => rect(L, t, W, 0.8, c);
    function title(t, x, top, size = 9, c = teal, right = false) {
      doc.font("Helvetica-Bold").fontSize(size).fillColor(c);
      doc.text(t, right ? x - doc.widthOfString(t) : x, top, {
        lineBreak: false,
      });
    }
    function run(s, size, x, top, c) {
      let length = 0;
      for (const part of s.match(
        /[\u0900-\u097f\u200c\u200d]+|[^\u0900-\u097f\u200c\u200d]+/gu,
      ) || []) {
        doc.font(/^[\u0900-\u097f]/.test(part) ? "hi" : "body").fontSize(size);
        if (x != null)
          doc.fillColor(c).text(part, x + length, top, { lineBreak: false });
        length += doc.widthOfString(part);
      }
      return length;
    }
    function wrap(value, width, size = 10) {
      const result = [];
      for (const para of String(value || "—").split(/\r?\n/)) {
        let row = "";
        for (const word of para.trim().split(/\s+/)) {
          const test = row ? row + " " + word : word;
          if (run(test, size) <= width) {
            row = test;
            continue;
          }
          if (row) result.push(row);
          row = "";
          for (const { segment } of new Intl.Segmenter().segment(word)) {
            if (row && run(row + segment, size) > width) {
              result.push(row);
              row = "";
            }
            row += segment;
          }
        }
        result.push(row);
      }
      return result;
    }
    function draw(lines, x, t, size = 10, c = ink, step = 15) {
      lines.forEach((s, i) => run(s, size, x, t + i * step, c));
    }
    function page() {
      doc.addPage();
      rect(0, 0, 595.3, 7, teal);
      title("HOSPICARE    /    CLINICAL RECORD", L, 29, 9);
      title("RX   " + ref + "     /     " + when, L + W, 29, 9, gray, true);
      y = 50;
      if (doc.bufferedPageRange().count === 1) {
        const name = wrap(h.hospital || "Hospital name unavailable", W, 18);
        draw(name, L, y, 18, ink, 25);
        y += 25 * name.length + 3;
        const address = wrap(
          [h.address, h.phone && "Tel. " + h.phone]
            .filter(Boolean)
            .join("   ·   "),
          W,
          10,
        );
        draw(address, L, y, 10, gray);
        y += address.length * 15 + 13;
        rule(y);
        y += 14;
        title("PRESCRIPTION", L, y, 19, ink);
        title(
          rx.sample
            ? "SAMPLE ONLY   /   NOT FOR CLINICAL USE"
            : "ISSUED   " + when,
          L + W,
          y + 5,
          9,
          teal,
          true,
        );
        y += 32;
        const left = [
          ...wrap(h.doctor, 230, 11),
          ...wrap(h.qualification, 230),
          ...wrap("Registration no. " + (h.registration || "—"), 230),
        ];
        const right = [
          ...wrap(h.patient, 230, 11),
          ...wrap(
            "Age: " + (h.age ?? "—") + "     Gender: " + (h.gender || "—"),
            230,
          ),
          ...wrap("Visit: " + (h.visitDate || "—"), 230),
        ];
        const box = Math.max(left.length, right.length) * 16 + 38;
        rect(L, y, W, box, pale);
        rect(297, y + 12, 1, box - 24, line);
        for (const [x, label, rows] of [
          [54, "PRESCRIBER", left],
          [312, "PATIENT", right],
        ]) {
          title(label, x, y + 12);
          draw(rows, x, y + 27, 10, ink, 16);
        }
        y += box + 14;
        if (rx.legacy) {
          title(
            "Earlier record  /  Details from linked profiles where available",
            L,
            y,
            9,
            gray,
          );
          y += 21;
        }
      } else {
        title("PRESCRIPTION   /   CONTINUED", L, y, 13, ink);
        y += 22;
        for (const t of [h.hospital, h.patient]) {
          const rows = wrap(t, W, 10);
          draw(rows, L, y);
          y += rows.length * 15;
        }
        rule(y + 3);
        y += 17;
      }
    }
    function section(label, value) {
      if (!value) return;
      const rows = wrap(value, W - 20, 10);
      while (rows.length) {
        if (B - y < 57) page();
        title(label, L, y, 9);
        y += 15;
        const part = rows.splice(0, Math.max(1, Math.floor((B - y - 12) / 15)));
        rect(L, y + 2, 2, part.length * 15, teal);
        draw(part, L + 10, y);
        y += part.length * 15 + 15;
        if (rows.length) page();
      }
    }
    const widths = [30, 153, 111, 78, 143];
    function tableHead() {
      title("Rx", L, y, 21, teal);
      title("MEDICINES", L + 37, y + 7, 10, ink);
      y += 30;
      rect(L, y, W, 27, ink);
      let x = L;
      [
        "#",
        "Medicine / strength",
        "Dose / frequency",
        "Duration",
        "Instructions",
      ].forEach((v, i) => {
        title(v, x + 7, y + 9, 8.7, "white");
        x += widths[i];
      });
      y += 27;
    }
    page();
    section("DIAGNOSIS", rx.diagnosis);
    rx.medicines.forEach((m, i) => {
      const cells = [
        String(i + 1),
        [m.name, m.strength, m.form].filter(Boolean).join("\n"),
        [m.dosage, m.frequency].filter(Boolean).join("\n"),
        m.duration,
        m.instructions,
      ].map((v, j) => wrap(v, widths[j] - 14, 9.5));
      let remaining = Math.max(...cells.map((a) => a.length));
      const header = i === 0;
      if (y + remaining * 14 + 18 + (header ? 57 : 0) > B) {
        page();
        tableHead();
      } else if (header) tableHead();
      while (remaining) {
        const count = Math.min(remaining, Math.floor((B - y - 18) / 14));
        if (count < 1) {
          page();
          tableHead();
          continue;
        }
        const height = count * 14 + 17;
        rect(L, y, W, height, i % 2 ? "#f4f8fb" : "white");
        let x = L;
        cells.forEach((rows, j) => {
          rect(x, y, 0.65, height, line);
          draw(rows.splice(0, count), x + 7, y + 7, 9.5, ink, 14);
          x += widths[j];
        });
        rect(x, y, 0.65, height, line);
        y += height;
        rule(y);
        remaining -= count;
        if (remaining) {
          page();
          tableHead();
        }
      }
    });
    y += 20;
    section("INVESTIGATIONS / TESTS", rx.tests);
    section("ADVICE / NOTES", rx.notes);
    section("FOLLOW-UP", rx.followUp);
    if (y + 78 > B) page();
    const base = Math.max(y + 42, 710);
    rect(355, base, 200, 0.8, gray);
    title("Doctor's signature / stamp", 355, base + 9, 9, gray);
    const pages = doc.bufferedPageRange().count;
    for (let i = 0; i < pages; i++) {
      doc.switchToPage(i);
      rule(786);
      title(
        rx.sample
          ? "SAMPLE   /   FICTIONAL DATA"
          : "HospiCare    /    Confidential patient record",
        L,
        799,
        9,
        gray,
      );
      title("PAGE  " + (i + 1) + "  /  " + pages, L + W, 799, 9, teal, true);
    }
    doc.end();
  });
}
