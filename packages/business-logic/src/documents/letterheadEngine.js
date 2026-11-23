/**
 * Company Letterhead & A4 Page Geometry Engine
 * Calculates printable area, margin clearance (preventing header/footer overlap),
 * and page-break pagination for multi-page documents.
 */

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MM_TO_PT = 2.83464567; // 72 DPI points
const MM_TO_PX_96 = 3.77952756; // 96 DPI pixels

function calculatePrintableArea(letterhead = {}, customMargins = {}) {
  const hasHeader = letterhead.hasHeader !== false;
  const hasFooter = letterhead.hasFooter !== false;

  // Clearance for letterhead header/footer plus minimum user margins
  const headerHeightMm = hasHeader ? (Number(letterhead.headerHeightMm) || 35) : 0;
  const footerHeightMm = hasFooter ? (Number(letterhead.footerHeightMm) || 25) : 0;

  const safetyMarginMm = 5; // Extra clearance to guarantee zero overlap
  const userMarginTop = Number(customMargins.top) || 10;
  const userMarginBottom = Number(customMargins.bottom) || 10;
  const userMarginLeft = Number(customMargins.left) || 15;
  const userMarginRight = Number(customMargins.right) || 15;

  const totalTopMarginMm = headerHeightMm + (headerHeightMm > 0 ? safetyMarginMm : userMarginTop);
  const totalBottomMarginMm = footerHeightMm + (footerHeightMm > 0 ? safetyMarginMm : userMarginBottom);
  const totalLeftMarginMm = userMarginLeft;
  const totalRightMarginMm = userMarginRight;

  const printableWidthMm = Math.max(50, A4_WIDTH_MM - totalLeftMarginMm - totalRightMarginMm);
  const printableHeightMm = Math.max(50, A4_HEIGHT_MM - totalTopMarginMm - totalBottomMarginMm);

  return {
    pageSize: 'A4',
    pageWidthMm: A4_WIDTH_MM,
    pageHeightMm: A4_HEIGHT_MM,
    marginsMm: {
      top: Number(totalTopMarginMm.toFixed(2)),
      bottom: Number(totalBottomMarginMm.toFixed(2)),
      left: Number(totalLeftMarginMm.toFixed(2)),
      right: Number(totalRightMarginMm.toFixed(2))
    },
    printableAreaMm: {
      width: Number(printableWidthMm.toFixed(2)),
      height: Number(printableHeightMm.toFixed(2))
    },
    printableAreaPt: {
      width: Number((printableWidthMm * MM_TO_PT).toFixed(2)),
      height: Number((printableHeightMm * MM_TO_PT).toFixed(2))
    },
    headerClearanceMm: headerHeightMm,
    footerClearanceMm: footerHeightMm
  };
}

function calculatePageBreaks(sections = [], printableHeightMm = 230) {
  if (!Array.isArray(sections)) return [];

  const pages = [];
  let currentPageSections = [];
  let currentUsedHeightMm = 0;

  for (const section of sections) {
    const isExplicitBreak = section.sectionType === 'page_break' || section.pageBreakBefore === true;
    const estimatedHeight = Number(section.estimatedHeightMm) || 20;

    if (isExplicitBreak && currentPageSections.length > 0) {
      pages.push({
        pageNumber: pages.length + 1,
        sections: currentPageSections,
        usedHeightMm: Number(currentUsedHeightMm.toFixed(2)),
        remainingHeightMm: Number(Math.max(0, printableHeightMm - currentUsedHeightMm).toFixed(2))
      });
      currentPageSections = [];
      currentUsedHeightMm = 0;
      if (section.sectionType === 'page_break') {
        continue; // consumed
      }
    }

    if (currentUsedHeightMm + estimatedHeight > printableHeightMm && currentPageSections.length > 0) {
      // Automatic page break
      pages.push({
        pageNumber: pages.length + 1,
        sections: currentPageSections,
        usedHeightMm: Number(currentUsedHeightMm.toFixed(2)),
        remainingHeightMm: Number(Math.max(0, printableHeightMm - currentUsedHeightMm).toFixed(2))
      });
      currentPageSections = [section];
      currentUsedHeightMm = estimatedHeight;
    } else {
      currentPageSections.push(section);
      currentUsedHeightMm += estimatedHeight;
    }
  }

  if (currentPageSections.length > 0) {
    pages.push({
      pageNumber: pages.length + 1,
      sections: currentPageSections,
      usedHeightMm: Number(currentUsedHeightMm.toFixed(2)),
      remainingHeightMm: Number(Math.max(0, printableHeightMm - currentUsedHeightMm).toFixed(2))
    });
  }

  return pages;
}

function buildLetterheadHeaderFooter(letterhead = {}, pageNumber = 1, totalPages = 1) {
  return {
    header: {
      logoUrl: letterhead.logoUrl || null,
      companyName: letterhead.companyName || '',
      companyTagline: letterhead.tagline || '',
      address: letterhead.address || '',
      contactNumbers: letterhead.contactNumbers || [],
      email: letterhead.email || '',
      registrationNumber: letterhead.registrationNumber || '',
      taxNumber: letterhead.taxNumber || ''
    },
    footer: {
      bankDetails: letterhead.bankDetails || '',
      footerNote: letterhead.footerNote || '',
      pageInfo: `Page ${pageNumber} of ${totalPages}`
    }
  };
}

module.exports = {
  A4_WIDTH_MM,
  A4_HEIGHT_MM,
  MM_TO_PT,
  MM_TO_PX_96,
  calculatePrintableArea,
  calculatePageBreaks,
  buildLetterheadHeaderFooter
};
