import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import * as XLSX from "xlsx";
import {
  FollowUpActorRecord,
  UserFilterOption,
  UserFollowUpBucket,
  getEnquiryLeadTypeBadge,
  getSimpleFollowUpStatusMeta,
  groupFollowUpsByUser,
  resolveEnquiryLeadType,
  resolveSimpleFollowUpStatus,
} from "@/lib/followUpUsers";

export type FollowUpExportParams = {
  items: FollowUpActorRecord[];
  userOptions: UserFilterOption[];
  agentName?: string;
  scopeLabel: string;
  dateSummary: string;
  statusLabel: string;
  fileSlug: string;
};

type PreparedStaffSection = {
  key: string;
  name: string;
  roleLabel: string;
  staffCode: string | null;
  totalCount: number;
  pendingCount: number;
  completedCount: number;
  closedCount: number;
  items: FollowUpActorRecord[];
};

function sanitizePdfText(value: unknown): string {
  const raw = String(value ?? "");
  return raw
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u20B9/g, "Rs. ")
    .replace(/\s+/g, " ")
    // Strip characters outside printable ASCII + WinAnsi Latin-1 range so StandardFonts never throws
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .trim();
}

function formatIstDateTimeExport(value?: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function getIstStampForFilename(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function sanitizeSheetTitle(name: string, usedNames: Set<string>): string {
  const base =
    name.replace(/[:\\/?*[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 27) ||
    "Staff";
  let candidate = base;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` (${counter})`;
    candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    counter++;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function buildPreparedSections(
  items: FollowUpActorRecord[],
  userOptions: UserFilterOption[],
  agentName?: string
): PreparedStaffSection[] {
  const buckets = groupFollowUpsByUser(items, agentName);
  const bucketByKey = new Map<string, UserFollowUpBucket<FollowUpActorRecord>>();
  const bucketByStaffLowerName = new Map<string, UserFollowUpBucket<FollowUpActorRecord>>();

  for (const bucket of buckets) {
    bucketByKey.set(bucket.actor.key, bucket);
    if (
      bucket.actor.roleLabel === "Staff" ||
      bucket.actor.roleLabel === "Supervisor"
    ) {
      bucketByStaffLowerName.set(
        bucket.actor.name.trim().toLowerCase(),
        bucket
      );
    }
  }

  const sections: PreparedStaffSection[] = [];
  const consumedKeys = new Set<string>();

  for (const opt of userOptions) {
    const matchedBucket =
      bucketByKey.get(opt.key) ||
      ((opt.roleLabel === "Staff" || opt.roleLabel === "Supervisor")
        ? bucketByStaffLowerName.get(opt.name.trim().toLowerCase())
        : undefined);

    if (matchedBucket) {
      consumedKeys.add(matchedBucket.actor.key);
    }

    sections.push({
      key: opt.key,
      name: opt.name,
      roleLabel: opt.roleLabel,
      staffCode: opt.staffCode,
      totalCount: matchedBucket ? matchedBucket.items.length : 0,
      pendingCount: matchedBucket ? matchedBucket.pendingCount : 0,
      completedCount: matchedBucket ? matchedBucket.completedCount : 0,
      closedCount: matchedBucket ? matchedBucket.closedCount : 0,
      items: matchedBucket ? matchedBucket.items : [],
    });
  }

  for (const bucket of buckets) {
    if (consumedKeys.has(bucket.actor.key)) continue;
    sections.push({
      key: bucket.actor.key,
      name: bucket.actor.name,
      roleLabel: bucket.actor.roleLabel,
      staffCode: bucket.actor.staffCode,
      totalCount: bucket.items.length,
      pendingCount: bucket.pendingCount,
      completedCount: bucket.completedCount,
      closedCount: bucket.closedCount,
      items: bucket.items,
    });
  }

  return sections;
}

function makeFollowUpDetailRows(
  section: PreparedStaffSection
): (string | number)[][] {
  return section.items.map((item) => {
    const leadType = resolveEnquiryLeadType(
      item.enquiry?.remarks,
      item.enquiry?.requirement
    );
    const leadLabel = getEnquiryLeadTypeBadge(leadType).label.replace(
      /[^\x20-\x7E]/g,
      ""
    ).trim();
    const statusLabel = getSimpleFollowUpStatusMeta(
      resolveSimpleFollowUpStatus(item)
    ).label;

    return [
      section.name,
      section.roleLabel,
      section.staffCode || "-",
      item.customer?.name || "Customer",
      item.customer?.phone || "-",
      item.enquiry?.businessType || "-",
      leadLabel,
      statusLabel,
      formatIstDateTimeExport(item.followUpDate || item.createdAt),
      formatIstDateTimeExport(item.nextFollowUpDate),
      item.comment || "-",
    ];
  });
}

function autoSizeWorksheet(
  ws: XLSX.WorkSheet,
  headers: string[],
  rows: (string | number)[][]
) {
  ws["!cols"] = headers.map((header, idx) => {
    let maxLen = header.length;
    for (const row of rows) {
      const len = String(row[idx] ?? "").length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 12), 46) };
  });
}

export function exportFollowUpsToExcel(params: FollowUpExportParams): string {
  const sections = buildPreparedSections(
    params.items,
    params.userOptions,
    params.agentName
  );
  const workbook = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  const summaryHeaders = [
    "User / Staff Name",
    "Role",
    "Staff Code",
    "Total Follow-ups",
    "Pending",
    "Completed / Done",
    "Closed / Lost",
    "Scope",
    "Date Range",
    "Status Filter",
  ];

  const summaryRows: (string | number)[][] = sections.map((sec) => [
    sec.name,
    sec.roleLabel,
    sec.staffCode || "-",
    sec.totalCount,
    sec.pendingCount,
    sec.completedCount,
    sec.closedCount,
    params.scopeLabel,
    params.dateSummary,
    params.statusLabel,
  ]);

  const summarySheet = XLSX.utils.aoa_to_sheet([
    summaryHeaders,
    ...summaryRows,
  ]);
  autoSizeWorksheet(summarySheet, summaryHeaders, summaryRows);
  XLSX.utils.book_append_sheet(
    workbook,
    summarySheet,
    sanitizeSheetTitle("Staff Performance", usedNames)
  );

  const detailHeaders = [
    "User / Staff",
    "Role",
    "Staff Code",
    "Customer Name",
    "Mobile",
    "Business Type",
    "Lead Type",
    "Follow-up Status",
    "Follow-up Date (IST)",
    "Next Follow-up Date (IST)",
    "Remark",
  ];

  const allDetailRows: (string | number)[][] = [];
  for (const sec of sections) {
    allDetailRows.push(...makeFollowUpDetailRows(sec));
  }

  const detailSheet = XLSX.utils.aoa_to_sheet([
    detailHeaders,
    ...(allDetailRows.length > 0
      ? allDetailRows
      : [[params.scopeLabel, "-", "-", "No follow-ups in selection", "-", "-", "-", params.statusLabel, params.dateSummary, "-", "-"]]),
  ]);
  autoSizeWorksheet(detailSheet, detailHeaders, allDetailRows);
  XLSX.utils.book_append_sheet(
    workbook,
    detailSheet,
    sanitizeSheetTitle("Follow-up Details", usedNames)
  );

  // When exporting multiple staff, also include individual tabs (up to 15 tabs)
  if (sections.length > 1) {
    for (const sec of sections.slice(0, 15)) {
      const secRows = makeFollowUpDetailRows(sec);
      const secSheet = XLSX.utils.aoa_to_sheet([
        detailHeaders,
        ...(secRows.length > 0
          ? secRows
          : [[sec.name, sec.roleLabel, sec.staffCode || "-", "No follow-ups recorded", "-", "-", "-", params.statusLabel, params.dateSummary, "-", "-"]]),
      ]);
      autoSizeWorksheet(secSheet, detailHeaders, secRows);
      XLSX.utils.book_append_sheet(
        workbook,
        secSheet,
        sanitizeSheetTitle(sec.name, usedNames)
      );
    }
  }

  const filename = `${params.fileSlug}-${getIstStampForFilename()}.xlsx`;
  XLSX.writeFile(workbook, filename);
  return filename;
}

function wrapTextToWidth(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = sanitizePdfText(text) || "-";
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      current = "";
    }

    if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
      current = word;
    } else {
      let chunk = "";
      for (const ch of word) {
        const nextChunk = chunk + ch;
        if (font.widthOfTextAtSize(nextChunk, fontSize) <= maxWidth) {
          chunk = nextChunk;
        } else {
          if (chunk) lines.push(chunk);
          chunk = ch;
        }
      }
      current = chunk;
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines.length > 0 ? lines : ["-"];
}

export async function exportFollowUpsToPdf(
  params: FollowUpExportParams
): Promise<string> {
  const sections = buildPreparedSections(
    params.items,
    params.userOptions,
    params.agentName
  );

  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Landscape A4
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const marginX = 32;
  const topY = pageHeight - 36;
  const bottomY = 36;
  const contentWidth = pageWidth - marginX * 2;

  const pages: PDFPage[] = [];
  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  pages.push(page);
  let cursorY = topY;

  const drawReportHeader = (isContinuation: boolean) => {
    page.drawRectangle({
      x: marginX,
      y: cursorY - 38,
      width: contentWidth,
      height: 38,
      color: rgb(0.06, 0.46, 0.43),
    });

    page.drawText(
      sanitizePdfText(
        isContinuation
          ? "Agents India - Follow-up Report (Continued)"
          : "Agents India - Staff-wise Follow-up & Performance Report"
      ),
      {
        x: marginX + 12,
        y: cursorY - 17,
        size: 13,
        font: fontBold,
        color: rgb(1, 1, 1),
      }
    );

    page.drawText(
      sanitizePdfText(
        `Scope: ${params.scopeLabel}  |  Date: ${params.dateSummary}  |  Status: ${params.statusLabel}  |  Generated: ${formatIstDateTimeExport(new Date().toISOString())}`
      ),
      {
        x: marginX + 12,
        y: cursorY - 31,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.9, 0.98, 0.96),
      }
    );

    cursorY -= 50;
  };

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight >= bottomY) return;
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    pages.push(page);
    cursorY = topY;
    drawReportHeader(true);
  };

  drawReportHeader(false);

  // Staff Performance Summary table
  page.drawText("Staff Performance Summary", {
    x: marginX,
    y: cursorY - 10,
    size: 11,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  cursorY -= 18;

  const summaryCols = [220, 110, 100, 85, 85, 90, 87.89];
  const summaryHeaders = [
    "User / Staff",
    "Role",
    "Code",
    "Total",
    "Pending",
    "Done",
    "Closed / Lost",
  ];

  const drawTableHeaderRow = (widths: number[], labels: string[]) => {
    page.drawRectangle({
      x: marginX,
      y: cursorY - 20,
      width: contentWidth,
      height: 20,
      color: rgb(0.95, 0.97, 0.98),
      borderColor: rgb(0.82, 0.86, 0.9),
      borderWidth: 0.75,
    });

    let x = marginX;
    for (let i = 0; i < widths.length; i++) {
      page.drawText(sanitizePdfText(labels[i]), {
        x: x + 6,
        y: cursorY - 13.5,
        size: 8.5,
        font: fontBold,
        color: rgb(0.2, 0.25, 0.33),
      });
      x += widths[i];
    }
    cursorY -= 20;
  };

  drawTableHeaderRow(summaryCols, summaryHeaders);

  for (const sec of sections) {
    ensureSpace(20);
    page.drawRectangle({
      x: marginX,
      y: cursorY - 18,
      width: contentWidth,
      height: 18,
      color: rgb(1, 1, 1),
      borderColor: rgb(0.88, 0.91, 0.94),
      borderWidth: 0.5,
    });

    const rowValues = [
      sec.name,
      sec.roleLabel,
      sec.staffCode || "-",
      String(sec.totalCount),
      String(sec.pendingCount),
      String(sec.completedCount),
      String(sec.closedCount),
    ];

    let x = marginX;
    for (let i = 0; i < summaryCols.length; i++) {
      page.drawText(sanitizePdfText(rowValues[i]).slice(0, 38), {
        x: x + 6,
        y: cursorY - 12.5,
        size: 8.5,
        font: i === 0 || i === 3 ? fontBold : fontRegular,
        color: rgb(0.08, 0.12, 0.2),
      });
      x += summaryCols[i];
    }
    cursorY -= 18;
  }

  cursorY -= 16;

  // Detailed Staff-wise Sections
  const detailCols = [135, 90, 75, 115, 115, 247.89];
  const detailHeaders = [
    "Customer & Mobile",
    "Business / Lead",
    "Status",
    "Follow-up Date",
    "Next Follow-up",
    "Remark",
  ];

  for (const sec of sections) {
    ensureSpace(56);

    page.drawRectangle({
      x: marginX,
      y: cursorY - 22,
      width: contentWidth,
      height: 22,
      color: rgb(1, 0.95, 0.9),
      borderColor: rgb(0.98, 0.78, 0.58),
      borderWidth: 0.75,
    });

    const secHeaderTitle = sanitizePdfText(
      `${sec.name} (${sec.roleLabel}${sec.staffCode ? ` - ${sec.staffCode}` : ""})  |  Total: ${sec.totalCount}  |  Pending: ${sec.pendingCount}  |  Done: ${sec.completedCount}`
    );

    page.drawText(secHeaderTitle, {
      x: marginX + 8,
      y: cursorY - 14.5,
      size: 9.5,
      font: fontBold,
      color: rgb(0.55, 0.22, 0.05),
    });
    cursorY -= 22;

    if (sec.items.length === 0) {
      ensureSpace(22);
      page.drawRectangle({
        x: marginX,
        y: cursorY - 20,
        width: contentWidth,
        height: 20,
        color: rgb(0.98, 0.99, 1),
        borderColor: rgb(0.88, 0.91, 0.94),
        borderWidth: 0.5,
      });
      page.drawText(
        sanitizePdfText(`No follow-ups recorded for ${sec.name} in this filter.`),
        {
          x: marginX + 8,
          y: cursorY - 13.5,
          size: 8.5,
          font: fontRegular,
          color: rgb(0.45, 0.5, 0.58),
        }
      );
      cursorY -= 28;
      continue;
    }

    drawTableHeaderRow(detailCols, detailHeaders);

    for (const item of sec.items) {
      const leadType = resolveEnquiryLeadType(
        item.enquiry?.remarks,
        item.enquiry?.requirement
      );
      const leadLabel = getEnquiryLeadTypeBadge(leadType).label;
      const statusLabel = getSimpleFollowUpStatusMeta(
        resolveSimpleFollowUpStatus(item)
      ).label;

      const cellTexts = [
        `${item.customer?.name || "Customer"}${item.customer?.phone ? ` (${item.customer.phone})` : ""}`,
        `${item.enquiry?.businessType || "-"} | ${leadLabel}`,
        statusLabel,
        formatIstDateTimeExport(item.followUpDate || item.createdAt),
        formatIstDateTimeExport(item.nextFollowUpDate),
        item.comment || "-",
      ];

      const wrappedCols = cellTexts.map((txt, idx) =>
        wrapTextToWidth(txt, fontRegular, 8, detailCols[idx] - 10)
      );
      const maxLines = Math.max(...wrappedCols.map((lines) => lines.length), 1);
      const rowHeight = Math.max(20, maxLines * 11 + 8);

      if (cursorY - rowHeight < bottomY) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        pages.push(page);
        cursorY = topY;
        drawReportHeader(true);
        drawTableHeaderRow(detailCols, detailHeaders);
      }

      page.drawRectangle({
        x: marginX,
        y: cursorY - rowHeight,
        width: contentWidth,
        height: rowHeight,
        color: rgb(1, 1, 1),
        borderColor: rgb(0.88, 0.91, 0.94),
        borderWidth: 0.5,
      });

      let x = marginX;
      for (let colIdx = 0; colIdx < detailCols.length; colIdx++) {
        const lines = wrappedCols[colIdx];
        for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
          page.drawText(lines[lineIdx], {
            x: x + 5,
            y: cursorY - 12 - lineIdx * 11,
            size: 8,
            font: colIdx === 0 ? fontBold : fontRegular,
            color: rgb(0.09, 0.14, 0.22),
          });
        }
        x += detailCols[colIdx];
      }

      cursorY -= rowHeight;
    }

    cursorY -= 12;
  }

  // Page numbers footer
  pages.forEach((p, idx) => {
    p.drawText(`Page ${idx + 1} of ${pages.length}`, {
      x: pageWidth - marginX - 65,
      y: 16,
      size: 8,
      font: fontRegular,
      color: rgb(0.45, 0.5, 0.58),
    });
  });

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], {
    type: "application/pdf",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const filename = `${params.fileSlug}-${getIstStampForFilename()}.pdf`;
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
