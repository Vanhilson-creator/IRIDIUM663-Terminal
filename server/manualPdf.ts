import PDFDocument from 'pdfkit';
import { UNIVERSE_ASSETS } from './marketData';
import { PROP_FIRM_PRESETS } from '../src/engine/propFirmEngine';

// Page Geometry (US Letter: 612 x 792 pt)
const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN_X = 40;
const MARGIN_TOP = 48;
const MARGIN_BOTTOM = 42;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 532 pt
const BOTTOM_Y = PAGE_H - MARGIN_BOTTOM;

// Executive Color Palette
const C = {
  obsidian: '#06090F',
  obsidianCard: '#0E141E',
  obsidianBorder: '#243044',
  amber: '#FF9900',
  amberDark: '#B45309',
  amberSoft: '#FFFBEB',
  gold: '#FFD400',
  sky: '#0284C7',
  skyBright: '#38BDF8',
  skySoft: '#F0F9FF',
  emerald: '#047857',
  emeraldSoft: '#ECFDF5',
  crimson: '#B91C1C',
  crimsonSoft: '#FEF2F2',
  ink: '#0F172A',
  inkBody: '#1E293B',
  slate: '#475569',
  muted: '#64748B',
  border: '#CBD5E1',
  borderLight: '#E2E8F0',
  zebra: '#F1F5F9',
  surface: '#F8FAFC',
  white: '#FFFFFF',
};

interface TableOptions {
  aligns?: Array<'left' | 'right' | 'center'>;
  fontSize?: number;
  headerBg?: string;
  compact?: boolean;
}

class ManualBuilder {
  public doc: PDFKit.PDFDocument;
  private pageMeta = new Map<number, { chapterLabel: string; skipChrome?: boolean }>();
  private currentChapterLabel = 'IRIDIUM663 QUANT LAB';

  constructor() {
    this.doc = new PDFDocument({
      size: 'LETTER',
      margins: { top: MARGIN_TOP, bottom: MARGIN_BOTTOM, left: MARGIN_X, right: MARGIN_X },
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: 'IRIDIUM663 Quant Lab — Comprehensive Operations & Reference Manual',
        Author: 'IRIDIUM663 Quant Lab',
        Subject: 'Multi-Asset Quantitative Trading, FX Desk, Options, Prop Firm & Broker Gateway Reference',
        Keywords: 'IRIDIUM663, trading terminal, forex, futures, options, IBKR, Exness, AvaFutures, OANDA, quant',
      },
    });
    this.pageMeta.set(0, { chapterLabel: 'COVER', skipChrome: true });
    this.doc.on('pageAdded', () => {
      const idx = this.doc.bufferedPageRange().count - 1;
      this.pageMeta.set(idx, { chapterLabel: this.currentChapterLabel });
      this.doc.y = MARGIN_TOP;
    });
  }

  private get pageIndex(): number {
    return this.doc.bufferedPageRange().count - 1;
  }

  public newPage(chapterLabel?: string, skipChrome = false): void {
    if (chapterLabel) this.currentChapterLabel = chapterLabel;
    this.doc.addPage();
    this.pageMeta.set(this.pageIndex, {
      chapterLabel: this.currentChapterLabel,
      skipChrome,
    });
    this.doc.y = MARGIN_TOP;
  }

  public ensureSpace(needed: number): void {
    if (this.doc.y + needed > BOTTOM_Y) {
      this.newPage(this.currentChapterLabel);
    }
  }

  public addCoverPage(): void {
    const doc = this.doc;
    const generatedDate = new Date().toISOString().slice(0, 10);

    // Full dark executive cover canvas
    doc.save();
    doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.obsidian);

    // Subtle institutional blueprint grid
    doc.lineWidth(0.35).strokeColor('#111827');
    for (let x = 0; x <= PAGE_W; x += 36) {
      doc.moveTo(x, 0).lineTo(x, PAGE_H).stroke();
    }
    for (let y = 0; y <= PAGE_H; y += 36) {
      doc.moveTo(0, y).lineTo(PAGE_W, y).stroke();
    }

    // Left vertical amber spine accent
    doc.rect(0, 0, 12, PAGE_H).fill(C.amber);
    doc.rect(12, 0, 2, PAGE_H).fill(C.gold);

    // Top classification bar
    doc.rect(MARGIN_X + 6, 48, CONTENT_W - 6, 26).fill('#0C1320');
    doc.rect(MARGIN_X + 6, 48, CONTENT_W - 6, 26).lineWidth(0.8).stroke(C.obsidianBorder);
    doc
      .font('Courier-Bold')
      .fontSize(8)
      .fillColor(C.skyBright)
      .text('INSTITUTIONAL TERMINAL DOCUMENTATION   |   REFERENCE EDITION 2026', MARGIN_X + 18, 57, {
        lineBreak: false,
      });
    doc
      .font('Courier-Bold')
      .fontSize(8)
      .fillColor(C.amber)
      .text('DESK MANUAL', MARGIN_X + CONTENT_W - 88, 57, { width: 78, align: 'right', lineBreak: false });

    // Brand mark
    doc.font('Courier-Bold').fontSize(12).fillColor(C.amber).text('IRIDIUM663', MARGIN_X + 6, 148);
    doc
      .font('Courier-Bold')
      .fontSize(12)
      .fillColor(C.white)
      .text('QUANT LAB', MARGIN_X + 88, 148);

    // Main title
    doc.rect(MARGIN_X + 6, 174, 84, 3).fill(C.amber);
    doc
      .font('Helvetica-Bold')
      .fontSize(33)
      .fillColor(C.white)
      .text('Comprehensive\nOperations &\nReference Manual', MARGIN_X + 6, 194, { lineGap: 4 });

    // Subtitle
    doc
      .font('Helvetica')
      .fontSize(12)
      .fillColor('#CBD5E1')
      .text(
        'Complete architectural overview, module operating guides, FX & macro analytics, Black-Scholes options pricing, futures prop-firm evaluation rules, multi-broker live execution setup (Exness, AvaFutures, IBKR, OANDA, Alpaca, Rithmic), mathematical formulas, and full A–Z glossary.',
        MARGIN_X + 6,
        336,
        { width: 470, lineGap: 4.5 }
      );

    // Feature highlight stat cards
    const cards = [
      { k: '13', l: 'TERMINAL MODULES', s: 'F1–F12 + FX Desk' },
      { k: '9', l: 'BROKER MODES', s: 'Exness / Ava / IBKR' },
      { k: '8', l: 'QUANT ENGINES', s: 'Backtest + Walk-Fwd' },
      { k: '50+', l: 'DEFINITIONS', s: 'Complete A–Z Glossary' },
    ];
    const cardGap = 10;
    const cardW = (CONTENT_W - 6 - cardGap * 3) / 4;
    let cx = MARGIN_X + 6;
    const cy = 446;
    for (const card of cards) {
      doc.rect(cx, cy, cardW, 74).fill(C.obsidianCard);
      doc.rect(cx, cy, cardW, 74).lineWidth(0.8).stroke(C.obsidianBorder);
      doc.rect(cx, cy, cardW, 2.5).fill(C.amber);
      doc.font('Helvetica-Bold').fontSize(22).fillColor(C.gold).text(card.k, cx + 10, cy + 14, { width: cardW - 20 });
      doc.font('Courier-Bold').fontSize(7.2).fillColor(C.white).text(card.l, cx + 10, cy + 42, { width: cardW - 20 });
      doc.font('Helvetica').fontSize(7.5).fillColor('#94A3B8').text(card.s, cx + 10, cy + 54, { width: cardW - 20 });
      cx += cardW + cardGap;
    }

    // Coverage pill matrix
    const coverY = 556;
    doc.rect(MARGIN_X + 6, coverY, CONTENT_W - 6, 134).fill('#0A1018');
    doc.rect(MARGIN_X + 6, coverY, CONTENT_W - 6, 134).lineWidth(0.8).stroke('#1E293B');
    doc.font('Courier-Bold').fontSize(8).fillColor(C.amber).text('ASSET CLASSES & WORKSPACE COVERAGE', MARGIN_X + 20, coverY + 14);
    const cols = [
      ['CME & COMEX Futures', 'ES, MES, NQ, MNQ, RTY, M2K, YM, GC, MGC, CL'],
      ['Spot FX & Macro Rates', '10 Major/Cross Pairs, DXY, G8 Rates, US 3M–30Y'],
      ['Equities, ETFs & Crypto', '21 US Equities & ETFs, BTC/ETH/SOL Spot Indices'],
      ['Prop Firm Evaluations', 'Apex, Topstep, TakeProfitTrader, MFF, FundedNext'],
      ['Options & Volatility', 'Black-Scholes Greeks, Skew Smile, 9 Multi-Leg Spreads'],
      ['Broker Execution Gate', 'Exness MT5, AvaFutures, IBKR, OANDA, Alpaca, Rithmic'],
    ];
    cols.forEach(([title, desc], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const px = MARGIN_X + 20 + col * 246;
      const py = coverY + 34 + row * 31;
      doc.rect(px, py + 3, 4, 16).fill(col === 0 ? C.amber : C.skyBright);
      doc.font('Helvetica-Bold').fontSize(8.8).fillColor(C.white).text(title, px + 10, py, { width: 220, lineBreak: false });
      doc.font('Helvetica').fontSize(7.5).fillColor('#94A3B8').text(desc, px + 10, py + 12, { width: 228, lineBreak: false });
    });

    // Cover footer (temporarily disable bottom margin so PDFKit never spawns an orphan page)
    const prevBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.moveTo(MARGIN_X + 6, 720).lineTo(PAGE_W - MARGIN_X, 720).lineWidth(0.6).stroke(C.obsidianBorder);
    doc
      .font('Courier')
      .fontSize(8)
      .fillColor('#94A3B8')
      .text(`RELEASE DATE: ${generatedDate}   |   CLASSIFICATION: INTERNAL DESK REFERENCE`, MARGIN_X + 6, 732, {
        lineBreak: false,
      });
    doc
      .font('Courier-Bold')
      .fontSize(8)
      .fillColor(C.amber)
      .text('IRIDIUM663 QUANT LAB', PAGE_W - MARGIN_X - 150, 732, { width: 150, align: 'right', lineBreak: false });
    doc.page.margins.bottom = prevBottom;

    doc.restore();
  }

  public addChapterHeader(num: string, title: string, subtitle: string, startNewPage = true): void {
    const label = `CH ${num}  ·  ${title.toUpperCase()}`;
    if (startNewPage) {
      this.newPage(label);
    } else {
      this.currentChapterLabel = label;
      this.ensureSpace(92);
    }

    const doc = this.doc;
    const y = doc.y;
    const h = 54;

    doc.save();
    doc.rect(MARGIN_X, y, CONTENT_W, h).fill(C.obsidian);
    doc.rect(MARGIN_X, y, 6, h).fill(C.amber);
    doc.rect(MARGIN_X, y + h - 2, CONTENT_W, 2).fill(C.amber);

    doc
      .font('Courier-Bold')
      .fontSize(7.6)
      .fillColor(C.gold)
      .text(`CHAPTER ${num}`, MARGIN_X + 16, y + 8, { lineBreak: false });

    doc
      .font('Helvetica-Bold')
      .fontSize(15)
      .fillColor(C.white)
      .text(title, MARGIN_X + 16, y + 20, { width: CONTENT_W - 30, lineBreak: false });

    doc
      .font('Helvetica')
      .fontSize(8.1)
      .fillColor('#CBD5E1')
      .text(subtitle, MARGIN_X + 16, y + 38, { width: CONTENT_W - 30, lineBreak: false });

    doc.restore();
    doc.y = y + h + 10;
  }

  public addSectionHeading(title: string): void {
    this.ensureSpace(28);
    const doc = this.doc;
    const y = doc.y + 2;
    doc.save();
    doc.rect(MARGIN_X, y + 1, 3.5, 11.5).fill(C.amber);
    doc.font('Helvetica-Bold').fontSize(9.8).fillColor(C.ink).text(title.toUpperCase(), MARGIN_X + 9, y + 1, {
      width: CONTENT_W - 10,
      lineBreak: false,
    });
    doc.moveTo(MARGIN_X, y + 15.5).lineTo(MARGIN_X + CONTENT_W, y + 15.5).lineWidth(0.6).stroke(C.border);
    doc.restore();
    doc.y = y + 20;
  }

  public addSubHeading(title: string): void {
    this.ensureSpace(22);
    const doc = this.doc;
    doc.font('Helvetica-Bold').fontSize(9.2).fillColor(C.sky).text(title, MARGIN_X, doc.y + 2, {
      width: CONTENT_W,
    });
    doc.y += 3;
  }

  public addParagraph(text: string): void {
    const doc = this.doc;
    doc.font('Helvetica').fontSize(8.9);
    const h = doc.heightOfString(text, { width: CONTENT_W, lineGap: 2.6 });
    this.ensureSpace(Math.min(h + 8, 120));
    doc.fillColor(C.inkBody).text(text, MARGIN_X, doc.y, {
      width: CONTENT_W,
      lineGap: 2.6,
      align: 'left',
    });
    doc.y += 7;
  }

  public addBullet(lead: string, body: string): void {
    const doc = this.doc;
    const textW = CONTENT_W - 14;
    const full = `${lead}: ${body}`;
    doc.font('Helvetica').fontSize(8.7);
    const estH = doc.heightOfString(full, { width: textW, lineGap: 2.2 }) + 4;
    this.ensureSpace(Math.min(estH, 90));

    const y = doc.y;
    doc.save();
    doc.rect(MARGIN_X + 2, y + 4, 4, 4).fill(C.amber);
    doc.restore();

    doc.font('Helvetica-Bold').fontSize(8.7).fillColor(C.ink).text(`${lead}: `, MARGIN_X + 12, y, {
      width: textW,
      continued: true,
      lineGap: 2.2,
    });
    doc.font('Helvetica').fontSize(8.7).fillColor(C.inkBody).text(body, {
      width: textW,
      lineGap: 2.2,
    });
    doc.y += 3.5;
  }

  public addCallout(title: string, body: string, tone: 'info' | 'warn' | 'security' = 'info'): void {
    const doc = this.doc;
    const styles = {
      info: { bg: C.skySoft, bar: C.sky, border: '#BAE6FD', titleColor: C.sky },
      warn: { bg: C.amberSoft, bar: C.amber, border: '#FDE68A', titleColor: C.amberDark },
      security: { bg: C.emeraldSoft, bar: C.emerald, border: '#A7F3D0', titleColor: C.emerald },
    }[tone];

    doc.font('Helvetica').fontSize(8.3);
    const bodyH = doc.heightOfString(body, { width: CONTENT_W - 28, lineGap: 2.2 });
    const boxH = bodyH + 28;
    this.ensureSpace(boxH + 10);

    const y = doc.y;
    doc.save();
    doc.rect(MARGIN_X, y, CONTENT_W, boxH).fill(styles.bg);
    doc.rect(MARGIN_X, y, CONTENT_W, boxH).lineWidth(0.7).stroke(styles.border);
    doc.rect(MARGIN_X, y, 4, boxH).fill(styles.bar);
    doc.font('Courier-Bold').fontSize(7.6).fillColor(styles.titleColor).text(title.toUpperCase(), MARGIN_X + 14, y + 8, {
      width: CONTENT_W - 28,
      lineBreak: false,
    });
    doc.font('Helvetica').fontSize(8.3).fillColor(C.inkBody).text(body, MARGIN_X + 14, y + 20, {
      width: CONTENT_W - 28,
      lineGap: 2.2,
    });
    doc.restore();
    doc.y = y + boxH + 10;
  }

  public addFormulaCard(name: string, formula: string, explanation: string): void {
    const doc = this.doc;
    doc.font('Helvetica').fontSize(7.8);
    const expH = doc.heightOfString(explanation, { width: CONTENT_W - 22, lineGap: 1.6 });
    const boxH = 34 + expH;
    this.ensureSpace(boxH + 5);

    const y = doc.y;
    doc.save();
    doc.rect(MARGIN_X, y, CONTENT_W, boxH).fill(C.surface);
    doc.rect(MARGIN_X, y, CONTENT_W, boxH).lineWidth(0.6).stroke(C.border);
    doc.rect(MARGIN_X, y, 3.5, boxH).fill(C.obsidian);

    doc.font('Helvetica-Bold').fontSize(8.2).fillColor(C.ink).text(name, MARGIN_X + 11, y + 5, {
      width: CONTENT_W - 22,
      lineBreak: false,
    });
    doc.font('Courier-Bold').fontSize(7.9).fillColor(C.amberDark).text(formula, MARGIN_X + 11, y + 16.5, {
      width: CONTENT_W - 22,
      lineBreak: false,
    });
    doc.font('Helvetica').fontSize(7.8).fillColor(C.slate).text(explanation, MARGIN_X + 11, y + 28, {
      width: CONTENT_W - 22,
      lineGap: 1.6,
    });
    doc.restore();
    doc.y = y + boxH + 4.5;
  }

  public addTable(headers: string[], rows: string[][], colWidths: number[], options: TableOptions = {}): void {
    const doc = this.doc;
    const fontSize = options.fontSize ?? 7.7;
    const padX = 5;
    const padY = options.compact ? 3.5 : 5;
    const headerBg = options.headerBg ?? C.obsidian;
    const aligns = options.aligns ?? headers.map(() => 'left');
    const totalW = colWidths.reduce((a, b) => a + b, 0);

    const drawHeader = (y: number): number => {
      const h = options.compact ? 18 : 21;
      doc.save();
      doc.rect(MARGIN_X, y, totalW, h).fill(headerBg);
      doc.rect(MARGIN_X, y + h - 1.5, totalW, 1.5).fill(C.amber);
      let x = MARGIN_X;
      headers.forEach((hdr, i) => {
        doc
          .font('Courier-Bold')
          .fontSize(Math.max(6.8, fontSize - 0.5))
          .fillColor(C.white)
          .text(hdr.toUpperCase(), x + padX, y + (options.compact ? 5.5 : 6.5), {
            width: colWidths[i] - padX * 2,
            align: aligns[i] ?? 'left',
            lineBreak: false,
          });
        x += colWidths[i];
      });
      doc.restore();
      return y + h;
    };

    // Ensure at least header + 1 row fit
    this.ensureSpace(46);
    let y = drawHeader(doc.y);

    rows.forEach((row, rIdx) => {
      doc.font('Helvetica').fontSize(fontSize);
      let maxH = 0;
      row.forEach((cell, cIdx) => {
        const ch = doc.heightOfString(String(cell ?? ''), {
          width: colWidths[cIdx] - padX * 2,
          lineGap: 1.5,
        });
        if (ch > maxH) maxH = ch;
      });
      const rowH = Math.max(options.compact ? 15 : 17, maxH + padY * 2);

      if (y + rowH > BOTTOM_Y) {
        this.newPage(this.currentChapterLabel);
        y = drawHeader(doc.y);
      }

      doc.save();
      if (rIdx % 2 === 1) {
        doc.rect(MARGIN_X, y, totalW, rowH).fill(C.zebra);
      } else {
        doc.rect(MARGIN_X, y, totalW, rowH).fill(C.white);
      }
      doc.rect(MARGIN_X, y + rowH, totalW, 0.4).fill(C.border);
      // Outer subtle borders
      doc.moveTo(MARGIN_X, y).lineTo(MARGIN_X, y + rowH).lineWidth(0.4).stroke(C.borderLight);
      doc.moveTo(MARGIN_X + totalW, y).lineTo(MARGIN_X + totalW, y + rowH).lineWidth(0.4).stroke(C.borderLight);

      let x = MARGIN_X;
      row.forEach((cell, cIdx) => {
        doc
          .font(cIdx === 0 ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(fontSize)
          .fillColor(cIdx === 0 ? C.ink : C.inkBody)
          .text(String(cell ?? ''), x + padX, y + padY, {
            width: colWidths[cIdx] - padX * 2,
            align: aligns[cIdx] ?? 'left',
            lineGap: 1.5,
          });
        x += colWidths[cIdx];
      });
      doc.restore();
      y += rowH;
    });

    doc.y = y + 9;
  }

  public addGlossaryEntry(term: string, category: string, definition: string): void {
    const doc = this.doc;
    doc.font('Helvetica').fontSize(7.5);
    const defH = doc.heightOfString(definition, { width: CONTENT_W - 14, lineGap: 1.4 });
    const blockH = defH + 15.5;
    this.ensureSpace(blockH + 2);

    const y = doc.y;
    doc.save();
    doc.rect(MARGIN_X, y, CONTENT_W, blockH).fill(C.white);
    doc.moveTo(MARGIN_X, y + blockH).lineTo(MARGIN_X + CONTENT_W, y + blockH).lineWidth(0.45).stroke(C.borderLight);
    doc.rect(MARGIN_X, y + 2, 2.5, blockH - 4).fill(C.amber);

    doc.font('Helvetica-Bold').fontSize(8.0).fillColor(C.ink).text(term, MARGIN_X + 8, y + 2.2, {
      width: CONTENT_W - 108,
      lineBreak: false,
    });
    doc
      .font('Courier-Bold')
      .fontSize(6.2)
      .fillColor(C.sky)
      .text(category.toUpperCase(), MARGIN_X + CONTENT_W - 100, y + 3.2, {
        width: 96,
        align: 'right',
        lineBreak: false,
      });
    doc.font('Helvetica').fontSize(7.5).fillColor(C.slate).text(definition, MARGIN_X + 8, y + 12.2, {
      width: CONTENT_W - 14,
      lineGap: 1.4,
    });
    doc.restore();
    doc.y = y + blockH + 1.2;
  }

  public stampChromeAndFinalize(): Promise<Buffer> {
    const doc = this.doc;
    const range = doc.bufferedPageRange();
    const totalPages = range.count;

    for (let i = 0; i < totalPages; i++) {
      const meta = this.pageMeta.get(i);
      if (meta?.skipChrome) continue;

      doc.switchToPage(i);
      const oldBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;

      // Running header
      doc.save();
      doc.rect(MARGIN_X, 22, 6, 12).fill(C.amber);
      doc
        .font('Courier-Bold')
        .fontSize(7.4)
        .fillColor(C.ink)
        .text('IRIDIUM663 QUANT LAB', MARGIN_X + 12, 24.5, { lineBreak: false });
      doc
        .font('Courier')
        .fontSize(7.1)
        .fillColor(C.muted)
        .text(meta?.chapterLabel || 'REFERENCE MANUAL', MARGIN_X + 130, 24.5, {
          width: CONTENT_W - 130,
          align: 'right',
          lineBreak: false,
        });
      doc.moveTo(MARGIN_X, 38).lineTo(MARGIN_X + CONTENT_W, 38).lineWidth(0.7).stroke(C.border);

      // Running footer
      doc.moveTo(MARGIN_X, PAGE_H - 36).lineTo(MARGIN_X + CONTENT_W, PAGE_H - 36).lineWidth(0.6).stroke(C.border);
      doc
        .font('Courier')
        .fontSize(7.0)
        .fillColor(C.muted)
        .text('Comprehensive Operations & Reference Manual  ·  For Research & Trading Operations', MARGIN_X, PAGE_H - 27, {
          lineBreak: false,
        });
      doc
        .font('Courier-Bold')
        .fontSize(7.3)
        .fillColor(C.ink)
        .text(`PAGE ${i + 1} OF ${totalPages}`, PAGE_W - MARGIN_X - 96, PAGE_H - 27, {
          width: 96,
          align: 'right',
          lineBreak: false,
        });
      doc.restore();
      doc.page.margins.bottom = oldBottom;
    }

    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.end();
    });
  }
}

export async function generateManualPdfBuffer(): Promise<Buffer> {
  const m = new ManualBuilder();

  // =========================================================================
  // COVER PAGE
  // =========================================================================
  m.addCoverPage();

  // =========================================================================
  // TABLE OF CONTENTS
  // =========================================================================
  m.addChapterHeader('00', 'Table of Contents & Quick Orientation', 'Navigate every subsystem, calculation model, broker workflow, and definition', true);

  m.addParagraph(
    'IRIDIUM663 Quant Lab is an institutional-style multi-asset research, backtesting, prop-firm evaluation, options pricing, global FX macro, and order execution workstation. This manual serves as your complete offline desk reference—explaining both how to operate every screen and the underlying quantitative formulas, risk controls, and definitions.'
  );

  m.addTable(
    ['Ch', 'Section Title', 'Core Topics Covered'],
    [
      ['01', 'System Architecture & Overview', 'Data pipeline, SSE quote streaming, server security model, Firestore sync, 8-step workflow'],
      ['02', 'Interface, Shortcuts & Command Bar', 'Wall Street HUD, LIVE/PAPER/SANDBOX badges, F1–F12 hotkeys, CMD+K command mnemonics'],
      ['03', 'Asset Universe & Contract Specs', 'All live-configured Futures (CME/COMEX), Spot FX + DXY, ETFs, Equities & Crypto'],
      ['04', 'Module-by-Module Operating Guide', 'Detailed walkthrough of all 13 modules (MKT through HELP) plus Risk/DOM/Exposure tools'],
      ['05', 'Quant Strategies, Sizing & FX Friction', '8 strategy engines, custom rules, 4 sizing models, pip spread, swap drag, sweeps, exports'],
      ['06', 'Options Pricing, Greeks & Spreads', 'Black-Scholes-Merton math, IV skew, Greeks reference, Expiration vs T+0, 9 templates'],
      ['07', 'Futures Prop Firm Evaluator', 'Apex, Topstep, TPT, MFF, FundedNext rules, trailing drawdown modes, Monte Carlo sims'],
      ['08', 'Broker Connectivity & Live Trading', 'Exness MT5, AvaFutures, IBKR (STK/FUT/OPT), OANDA v20, Alpaca, Rithmic, safety guards'],
      ['09', 'Risk Management, Alerts & Sync', 'Guardrails, daily loss lockout, auto-flatten, currency exposure heatmap, FX blackout alerts'],
      ['10', 'Mathematical Formulas & Metrics', 'Sharpe, Sortino, Calmar, VaR/CVaR, Expectancy, Kelly, Forward Points, Pip & Margin math'],
      ['11', 'Comprehensive Glossary (A–Z)', '50+ clear plain-English definitions for FX, futures, options, quant, prop & broker terms'],
    ],
    [32, 186, 310],
    { aligns: ['center', 'left', 'left'], fontSize: 7.9 }
  );

  m.addCallout(
    'Recommended First-Time Workflow',
    '1) Open [F1] MKT or [FX] to review live market conditions and US Treasury yields.  2) Run a baseline test in [F2] LAB with realistic commissions, slippage, or FX spreads.  3) Audit drawdowns in [F5] TEAR and stress-test prop rules in [F3] PROP.  4) Practice execution in [F7] ALGO Paper Brokerage before linking any live account in [F8] CONN.',
    'info'
  );

  // =========================================================================
  // CHAPTER 1: SYSTEM ARCHITECTURE & OVERVIEW
  // =========================================================================
  m.addChapterHeader(
    '01',
    'System Architecture & Platform Overview',
    'How real-time market data, analytical engines, cloud persistence, and broker isolation operate together'
  );

  m.addSectionHeading('1.1 Core Platform Layers');
  m.addParagraph(
    'IRIDIUM663 Quant Lab runs as a full-stack workstation combining a responsive high-density React/TypeScript frontend with a dedicated Node.js/Express execution and data server. Sensitive external broker operations and third-party feeds are routed exclusively through backend API endpoints so API keys and tokens never reside in browser storage.'
  );

  m.addTable(
    ['Layer', 'Primary Technology / Mechanism', 'Responsibilities'],
    [
      ['Presentation Shell', 'React 19, TypeScript, Tailwind CSS, IBM Plex Mono/Sans', '13 tab modules, interactive candlestick & payoff charts, DOM ladder, command bar, low-latency UI updates'],
      ['Server-Side Data Hub', 'Express.js (/api/*) + Server-Sent Events (SSE)', 'Serves universe specs, historical OHLCV bars, live RSS news, macro calendar, and 900ms L1 quote stream'],
      ['FX & Macro Service', 'Yahoo Finance, ECB / Frankfurter FX, US Treasury curves', 'Live spot FX, DXY, Treasury yields (^IRX, ^FVX, ^TNX, ^TYX), G8 policy rates, carry/3M forwards, 60D correlations'],
      ['Fallback Simulator', 'Deterministic GARCH Multi-Regime Generator', 'Produces realistic prices and bars out-of-the-box when no live broker feed is attached'],
      ['Quant Engines (Client)', 'TypeScript Analytical Modules (src/engine/*)', 'Backtester, Options BSM pricing, Prop Firm MC evaluator, Walk-Forward, Parameter Sweeps, Code Exporters'],
      ['Broker Gateway', 'Unified IBrokerAdapter (server/brokers.ts)', 'Routes orders, positions, margin metrics, and live safety checks across 9 broker/sandbox modes'],
      ['Persistence & Sync', 'Firebase Firestore + localStorage fallback', 'Optional cross-device sync for watchlists, journals, alerts, saved strategies, and prop accounts'],
    ],
    [118, 178, 232],
    { fontSize: 7.6 }
  );

  m.addSectionHeading('1.2 Live Market Data Flow & Refresh Cadence');
  m.addBullet('Quote Stream (SSE)', 'GET /api/stream/quotes pushes real-time Level 1 price ticks every 900 milliseconds to connected browser sessions with automatic reconnect.');
  m.addBullet('Historical Bars', 'GET /api/market/bars?symbol=&timeframe=&limit= supplies 50–1,000 bars across 1D, 1H, and 15M intervals. Automatically pulls live Alpaca bars when Alpaca credentials are active.');
  m.addBullet('FX & Rates Desk', 'GET /api/fx/overview aggregates live Spot FX rates, US Treasury curve yields (3M, 5Y, 10Y, 30Y), G8 central bank policy rates, carry differential, estimated 3-month forward points, and 60-day rolling pair correlations.');
  m.addBullet('News & Macro Calendar', 'GET /api/news parses public RSS wires from MarketWatch, CNBC Markets, Federal Reserve, and Cointelegraph with server-side HTML/XML sanitization. GET /api/news/calendar returns scheduled Tier-1 macro events (CPI, NFP, FOMC, ECB, BOE, BOJ) used for blackout badges.');

  m.addSectionHeading('1.3 The 8-Step Research-to-Execution Lifecycle');
  m.addTable(
    ['Step', 'Stage', 'Module', 'Action & Outcome'],
    [
      ['1', 'Surveillance', 'MKT / FX / SCAN', 'Identify trend, volatility regime, yield drivers, macro blackouts, and relative strength leaders'],
      ['2', 'Hypothesis Test', 'LAB (F2)', 'Run historical event-driven backtest with realistic commission, slippage, and FX friction'],
      ['3', 'Risk & Audit', 'TEAR (F5)', 'Inspect Sharpe, Sortino, VaR/CVaR, monthly returns, R-multiple distribution, and MAE/MFE'],
      ['4', 'Rule Stress Test', 'PROP (F3)', 'Verify survival against Intraday/EOD trailing drawdown, daily loss cap, and consistency % via 250 MC runs'],
      ['5', 'Derivatives Overlay', 'OPT (F4)', 'Price hedges or income spreads with Black-Scholes Greeks, skew surface, and T+0 payoff curves'],
      ['6', 'Robustness & Export', 'MODL (F6)', 'Inspect 7×7 parameter heatmap for plateaus, run walk-forward folds, export Pine v5 or Python code'],
      ['7', 'Forward Simulation', 'ALGO (F7) / RPLY (F11)', 'Practice fills on Paper Margin Brokerage or bar-by-bar replay while logging journal notes'],
      ['8', 'Live Deployment', 'CONN (F8)', 'Connect Exness MT5, AvaFutures, IBKR, OANDA, or Alpaca with server-side live confirmation guards'],
    ],
    [32, 88, 92, 316],
    { aligns: ['center', 'left', 'left', 'left'], fontSize: 7.6 }
  );

  m.addCallout(
    'Security & Credential Isolation Guarantee',
    'API keys, OAuth/REST bearer tokens, and MT5 bridge credentials entered in [F8] CONN are held strictly in server process memory for the active session. They are never logged to browser console, never stored in localStorage/Firestore, and live order transmission requires explicit confirmation.',
    'security'
  );

  // =========================================================================
  // CHAPTER 2: INTERFACE, NAVIGATION, SHORTCUTS & COMMAND BAR
  // =========================================================================
  m.addChapterHeader(
    '02',
    'Interface, Navigation, Shortcuts & Command Bar',
    'Mastering keyboard-first workflows, visual status badges, and command mnemonics'
  );

  m.addSectionHeading('2.1 Top Header Telemetry & Visual Status System');
  m.addParagraph(
    'The top command chrome displays the active symbol, live quote change, quick-access function keycaps (F1–F12 + FX), global command bar, execution mode badge, alert bell, risk calculator button, and cloud sync indicator. Color coding follows classic Wall Street conventions for instant cognitive scanning:'
  );

  m.addTable(
    ['Badge / Color', 'Meaning', 'Operational Impact'],
    [
      ['LIVE (Red / Crimson Pulse)', 'Connected to a live real-money broker environment', 'Orders carry real capital risk; double-confirmation guard is strictly enforced'],
      ['PAPER (Amber / Gold)', 'Connected to a broker paper/demo account (e.g., Alpaca Paper, OANDA Practice, IBKR DU*)', 'Simulates real API routing and fills using virtual demo funds'],
      ['SANDBOX (Cyan / Slate)', 'Built-in IRIDIUM663 Paper Margin Brokerage', 'Tick-by-tick simulated matching with configurable virtual cash & margin'],
      ['BLACKOUT (Amber Warning)', 'Tier-1 macro event scheduled within caution window', 'Highlights high-slippage / spread-widening risk for affected FX currencies'],
      ['Positive Green (#00D26A)', 'Gains, long exposure, profitable trade, healthy buffer', 'Normal risk state; cushion intact'],
      ['Negative Red (#FF4D4D)', 'Losses, short exposure, drawdown breach, lockout', 'Review exposure, daily loss cap, or stop levels immediately'],
    ],
    [136, 198, 194],
    { fontSize: 7.7 }
  );

  m.addSectionHeading('2.2 Complete Keyboard Shortcuts Reference');
  m.addTable(
    ['Key / Chord', 'Destination / Action', 'Notes'],
    [
      ['F1', 'Open [MKT] Markets & Screener', 'Multi-asset screener, candlestick chart, Level 2 DOM & heatmap'],
      ['F2', 'Open [LAB] Strategy Backtest Lab', 'Run quantitative simulations, FX friction & sizing tests'],
      ['F3', 'Open [PROP] Futures Prop Evaluator', 'Apex, Topstep, TPT, MFF, FundedNext rules & Monte Carlo'],
      ['F4', 'Open [OPT] Options Chain & Greeks', 'Black-Scholes pricing, IV skew, payoff diagrams & backtests'],
      ['F5', 'Open [TEAR] Institutional Tear Sheet', 'Sharpe, Sortino, VaR, monthly returns, MAE/MFE & CSV export'],
      ['F6', 'Open [MODL] Alpha Model Builder', 'Composite alpha, 7×7 parameter sweep, Python & Pine v5 export'],
      ['F7', 'Open [ALGO] Algo OMS & Paper Desk', 'Order ticket, working orders, positions, margin & paper treasury'],
      ['F8', 'Open [CONN] Broker Gateway', 'Connect Exness MT5, AvaFutures, IBKR, OANDA, Alpaca, Rithmic'],
      ['F9', 'Open [NEWS] Live Financial News Wire', 'Real-time RSS headlines with auto ticker tags & macro calendar'],
      ['F10', 'Open [HELP] Help Center & Manual', 'Interactive reference guide, searchable FAQ & PDF manual download'],
      ['F11', 'Open [RPLY] Historical Market Replay', 'Bar-by-bar manual practice simulator with trade journal logging'],
      ['F12', 'Open [SCAN] Multi-Asset Scanner', 'Cross-asset momentum screener, filters & watchlist pinning'],
      ['CMD+K  or  /', 'Focus Command Bar', 'Type tickers, tabs, or mnemonics and press Enter'],
      ['SPACE', 'Run Active Backtest', 'Triggers immediate re-simulation with current parameters'],
      ['ESC', 'Emergency Halt / Close Modal', 'Closes open dialogs or halts running automated strategies'],
      ['?', 'Open Shortcut Overlay', 'Displays quick keycap cheat sheet anywhere in terminal'],
      ['ALT + R', 'Open Risk Calculator Modal', 'Interactive position sizing, pip/tick risk & R-multiple tool'],
    ],
    [98, 178, 252],
    { fontSize: 7.7 }
  );

  m.addSectionHeading('2.3 Command Bar Mnemonics (Bloomberg-Style)');
  m.addParagraph(
    'Press CMD+K or "/" from any module to jump directly to a ticker, module, or action in a single command. Arguments can be combined (for example, typing "NQ PROP" loads Nasdaq-100 Futures directly inside the Prop Firm Evaluator).'
  );

  m.addTable(
    ['Command Input', 'Action Performed', 'Example Use Case'],
    [
      ['ES LAB', 'Loads E-mini S&P 500 Futures in Strategy Backtest Lab', 'Test ORB or EMA crossover on ES'],
      ['NQ PROP', 'Loads E-mini Nasdaq-100 Futures in Prop Firm Lab', 'Evaluate Apex 50K trailing drawdown risk'],
      ['EURUSD FX / FX', 'Switches to Global FX Desk & Macro Rates view', 'Check carry, forwards, DXY & Treasury yields'],
      ['AAPL OPT', 'Opens Apple in Options Chain & Greeks Lab', 'Price vertical spread or Iron Condor'],
      ['BTC-USD SCAN', 'Opens Scanner filtered toward crypto/active symbol', 'Check momentum ranking & drill into chart'],
      ['NEWS / WIRE / TOP', 'Opens Live Financial News Wire (F9)', 'Inspect breaking Fed, macro & equity headlines'],
      ['HELP / FAQ / MANUAL', 'Opens Help Center & PDF manual download (F10)', 'Look up formulas or download offline PDF'],
      ['HALT / KILL', 'Immediately halts all active automated strategies', 'Emergency stop during unexpected volatility'],
      ['<TICKER>', 'Loads ticker symbol directly into active screen', 'Type GC, CL, NVDA, SPY, GBPUSD, USDJPY'],
    ],
    [118, 210, 200],
    { fontSize: 7.7 }
  );

  // =========================================================================
  // CHAPTER 3: ASSET UNIVERSE & LIVE CONTRACT SPECIFICATIONS
  // =========================================================================
  m.addChapterHeader(
    '03',
    'Asset Universe & Contract Specifications',
    'Exact live-configured futures multipliers, tick values, margins, commissions, FX pairs, ETFs, equities & crypto'
  );

  const futuresAssets = UNIVERSE_ASSETS.filter((a) => a.assetClass === 'FUTURES');
  const fxAssets = UNIVERSE_ASSETS.filter((a) => a.assetClass === 'FOREX' || a.assetClass === 'INDEX');
  const etfAssets = UNIVERSE_ASSETS.filter((a) => a.assetClass === 'ETF');
  const eqAssets = UNIVERSE_ASSETS.filter((a) => a.assetClass === 'EQUITY');
  const cryptoAssets = UNIVERSE_ASSETS.filter((a) => a.assetClass === 'CRYPTO');

  m.addSectionHeading('3.1 Futures Contracts (CME / COMEX / NYMEX)');
  m.addParagraph(
    'Futures trade on contract multipliers and Initial Margin rather than full notional share value. The table below is generated directly from the terminal contract registry and powers both Paper Brokerage margin accounting and historical backtest P&L.'
  );

  m.addTable(
    ['Sym', 'Contract Name', 'Code', 'Tick Size', 'Tick $', 'Pt Value', 'Init Margin', 'Comm/Side'],
    futuresAssets.map((a) => [
      a.symbol,
      a.name.replace(' (CME)', '').replace(' (COMEX)', '').replace(' (NYMEX)', ''),
      a.futuresSpec?.contractCode ?? '-',
      a.futuresSpec ? String(a.futuresSpec.tickSize) : '-',
      a.futuresSpec ? `$${a.futuresSpec.tickValue.toFixed(2)}` : '-',
      a.futuresSpec ? `$${a.futuresSpec.pointValue}` : '-',
      a.futuresSpec ? `$${a.futuresSpec.initialMargin.toLocaleString()}` : '-',
      a.futuresSpec ? `$${a.futuresSpec.commissionPerSide.toFixed(2)}` : '-',
    ]),
    [36, 178, 52, 48, 46, 48, 64, 56],
    { aligns: ['left', 'left', 'center', 'right', 'right', 'right', 'right', 'right'], fontSize: 7.3, compact: true }
  );

  m.addSectionHeading('3.2 Spot Forex Pairs & US Dollar Index');
  m.addParagraph(
    'All Spot FX pairs display institutional decimal precision (5 decimals for non-JPY pairs, 3 decimals for JPY crosses). Standard FX pip size is 0.0001 for non-JPY pairs and 0.01 for JPY pairs. One Standard Lot equals 100,000 units of base currency; Mini Lot = 10,000; Micro Lot = 1,000.'
  );

  m.addTable(
    ['Symbol', 'Name', 'Class', 'Ref Price', 'Annual Vol', 'Beta'],
    fxAssets.map((a) => [
      a.symbol,
      a.name,
      a.assetClass,
      a.symbol.includes('JPY') ? a.basePrice.toFixed(3) : a.symbol === 'DXY' ? a.basePrice.toFixed(2) : a.basePrice.toFixed(4),
      `${(a.annualVol * 100).toFixed(1)}%`,
      a.beta.toFixed(2),
    ]),
    [62, 224, 62, 68, 62, 50],
    { aligns: ['left', 'left', 'center', 'right', 'right', 'right'], fontSize: 7.5, compact: true }
  );

  m.addSectionHeading('3.3 Exchange-Traded Funds (ETFs), Equities & Digital Assets');
  m.addTable(
    ['Symbol', 'Name', 'Sector', 'Class', 'Ref Price', 'Vol %', 'Beta'],
    [...etfAssets, ...eqAssets, ...cryptoAssets].map((a) => [
      a.symbol,
      a.name,
      a.sector,
      a.assetClass,
      a.basePrice >= 1000 ? `$${a.basePrice.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : `$${a.basePrice.toFixed(2)}`,
      `${(a.annualVol * 100).toFixed(1)}%`,
      a.beta.toFixed(2),
    ]),
    [54, 162, 108, 52, 58, 48, 46],
    { aligns: ['left', 'left', 'left', 'center', 'right', 'right', 'right'], fontSize: 7.2, compact: true }
  );

  // =========================================================================
  // CHAPTER 4: MODULE-BY-MODULE OPERATING GUIDE
  // =========================================================================
  m.addChapterHeader(
    '04',
    'Module-by-Module Operating Guide',
    'Operational walkthrough of all 13 primary terminal views plus integrated overlay tools'
  );

  const moduleGuides: Array<[string, string, string, string]> = [
    [
      'F1  ·  MKT',
      'Markets & Multi-Asset Screener',
      'Real-time multi-asset surveillance combining a live screener table, interactive OHLCV candlestick chart (with EMA 9/21/50, Bollinger Bands, VWAP overlays), full-width heat strip, and toggleable Level 2 Depth of Market (DOM) order ladder.',
      'Click any row to switch the active symbol across the terminal. Toggle overlays above the chart, switch timeframes (1D / 1H / 15M), or launch the DOM ladder to stage quick limit/market orders.',
    ],
    [
      'FX  ·  FX',
      'Global FX Desk & Macro Rates',
      'Dedicated institutional currency desk covering 10 major/cross FX pairs plus DXY. Displays live ECB/Yahoo FX pricing, central bank interest-rate carry (bps), estimated 3-month forward points, per-pair Tier-1 macro blackout badges, US Treasury yield curve (3M, 5Y, 10Y, 30Y), G8 policy rates, 60-day rolling pair correlation matrix, and a built-in FX pip/lot position sizer.',
      'Monitor yield differentials (US 10Y minus foreign rate) alongside DXY direction. Use the correlation matrix to avoid stacking correlated USD bets (e.g., long EURUSD + long GBPUSD). Check blackout badges before CPI/NFP/FOMC releases.',
    ],
    [
      'F12  ·  SCAN',
      'Multi-Asset Scanner',
      'Cross-asset opportunity scanner sorting Futures, Equities, ETFs, Crypto, and Forex by momentum, intraday % change, volatility regime, and volume activity.',
      'Filter by asset class, pin top setups to your watchlist, and click any candidate to jump straight to MKT chart analysis, LAB backtesting, or the Risk Calculator.',
    ],
    [
      'F2  ·  LAB',
      'Strategy Backtest Lab',
      'Event-driven historical backtester supporting 8 quantitative engines (including Opening Range Breakout and Custom Rule Builder), 4 sizing models, ATR stop-loss/take-profit brackets, realistic commission/slippage, authentic CME futures multipliers, and full FX friction modeling (pip spread, daily swap drag, UTC session filters).',
      'Choose symbol, timeframe, strategy, sizing model, and friction inputs, then press SPACE (or Run). Review equity curve, drawdown underwater chart, trade-by-trade ledger, and send results straight to TEAR (F5) or PROP (F3).',
    ],
    [
      'F3  ·  PROP',
      'Futures Prop Firm Evaluation Lab',
      'Simulates evaluations for Apex Trader Funding, Topstep, TakeProfitTrader, MyFundedFutures, and FundedNext Futures. Models Intraday vs EOD trailing drawdown, daily loss limits, consistency % rules, EOD flatten discipline, multi-account tracking, payout calendar projections, and 250-run Monte Carlo pass probability tests.',
      'Select your target firm preset and contract size (mini vs micro). Compare pass probability, average days to target, and breach reason breakdown (Daily Loss vs Trailing DD). Use the integrated Currency Exposure Heatmap to check correlated portfolio concentration.',
    ],
    [
      'F4  ·  OPT',
      'Options Chain, Greeks & Strategy Lab',
      'Full Black-Scholes-Merton pricing engine generating realistic multi-strike call/put chains with put skew and convexity smile. Features a multi-leg payoff builder plotting both Expiration P&L and instantaneous T+0 curves, aggregate portfolio Greeks, 9 spread templates, and historical delta/DTE backtesting.',
      'Pick a template (e.g., Iron Condor, Bull Call Spread, Straddle) or assemble custom legs. Inspect net Delta/Gamma/Theta/Vega and breakevens. Switch expiration or IV shocks to stress-test gamma/vega exposure.',
    ],
    [
      'F5  ·  TEAR',
      'Institutional Tear Sheet',
      'Performance audit dashboard converting raw backtest equity and trade logs into institutional risk ratios: Sharpe, Sortino, Calmar, Information Ratio, Alpha, Beta, VaR/CVaR (95%), Profit Factor, Expectancy, monthly return heatmap, MAE/MFE excursion scatter, and downloadable CSV trade ledger.',
      'Verify that positive returns are not concentrated in a single lucky outlier month. Inspect MAE (Maximum Adverse Excursion) to tighten stops and MFE (Maximum Favorable Excursion) to tune profit targets.',
    ],
    [
      'F6  ·  MODL',
      'Alpha Model Builder & Code Generator',
      'Composite multi-factor alpha studio with interactive 7×7 parameter sweep heatmap and Walk-Forward Validation panel to distinguish true parameter plateaus from curve-fit spikes. Generates ready-to-export Pine Script v5 and Python (VectorBT/Backtrader) templates preserving FX pip spread/swap specs.',
      'Run a sweep around your baseline parameters. Look for broad green regions rather than isolated sharp peaks. Validate out-of-sample stability in Walk-Forward before exporting code or deploying to ALGO (F7).',
    ],
    [
      'F7  ·  ALGO',
      'Algo OMS & Paper Brokerage Desk',
      'Unified Order Management System and Paper Margin Treasury. Deposit, withdraw, or reset virtual capital ($50K, $100K, $250K, or custom); route Market/Limit/Stop orders (with optional SL/TP OCO brackets); monitor live positions, margin usage, excess liquidity, and portfolio currency exposure; flatten positions or halt all algos in one click.',
      'When connected to a real broker in [F8] CONN, this desk becomes your live execution cockpit for placing orders, reviewing working tickets, cancelling/closing positions, and monitoring true broker equity.',
    ],
    [
      'F8  ·  CONN',
      'Broker Connectivity Gateway',
      'Central connection hub implementing IBrokerAdapter across Paper Sandbox, Exness (MT5 Companion Bridge), AvaFutures (MT5/CQG Bridge), Interactive Brokers Client Portal Gateway (STK/FUT/OPT), OANDA v20 (Practice & Live FX), Alpaca (Paper & Live), and Rithmic Futures.',
      'Select your broker, enter session/API credentials (held only in server memory), download the MT5 Python bridge script if connecting Exness or AvaFutures, verify handshake status, and test account balance sync before routing live orders.',
    ],
    [
      'F9  ·  NEWS',
      'Live Financial News Wire',
      'Zero-fee live RSS news aggregator pulling real-time headlines from MarketWatch Real-Time, MarketWatch MarketPulse, CNBC Markets, Federal Reserve press releases, and Cointelegraph with automatic ticker tagging and an upcoming macro economic calendar.',
      'Click any headline ticker pill to load that instrument immediately. Filter by source or refresh on demand. Cross-check scheduled Tier-1 releases before sizing intraday FX or index futures trades.',
    ],
    [
      'F11  ·  RPLY',
      'Historical Market Replay',
      'Bar-by-bar manual execution trainer allowing you to step forward candle by candle through historical sessions, test entries/stops/targets without hindsight bias, and record executed replay trades directly into your session journal.',
      'Load any symbol and timeframe, step bars forward, place simulated market/limit entries, then review R-multiple outcomes and mistake tags inside Session Review.',
    ],
    [
      'F10  ·  HELP',
      'Help Center & Reference Manual',
      'Built-in searchable documentation hub with module launch cards, workflow ribbon, keyboard shortcuts, command mnemonics, categorized FAQ accordion, and one-click download of this comprehensive PDF manual.',
      'Use the search input to filter FAQs by topic (DATA, PAPER, PROP, OPTIONS, BROKERS, QUANT) or click DOWNLOAD MANUAL (PDF) to save a copy for offline reference.',
    ],
  ];

  for (const [keycap, name, purpose, workflow] of moduleGuides) {
    m.ensureSpace(74);
    const doc = m.doc;
    doc.font('Helvetica').fontSize(8.2);
    const pH = doc.heightOfString(purpose, { width: CONTENT_W - 22, lineGap: 1.9 });
    const wH = doc.heightOfString(`Workflow: ${workflow}`, { width: CONTENT_W - 22, lineGap: 1.9 });
    const boxH = 26 + pH + wH + 8;
    m.ensureSpace(boxH + 6);

    const y = doc.y;
    doc.save();
    doc.rect(MARGIN_X, y, CONTENT_W, boxH).fill(C.surface);
    doc.rect(MARGIN_X, y, CONTENT_W, boxH).lineWidth(0.6).stroke(C.border);
    doc.rect(MARGIN_X, y, CONTENT_W, 19).fill(C.obsidian);
    doc.rect(MARGIN_X, y, 4, boxH).fill(C.amber);

    doc.font('Courier-Bold').fontSize(7.5).fillColor(C.gold).text(keycap, MARGIN_X + 12, y + 5.5, { lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(9.2).fillColor(C.white).text(name, MARGIN_X + 94, y + 4.8, {
      width: CONTENT_W - 108,
      lineBreak: false,
    });
    doc.font('Helvetica').fontSize(8.2).fillColor(C.inkBody).text(purpose, MARGIN_X + 12, y + 24, {
      width: CONTENT_W - 22,
      lineGap: 1.9,
    });
    doc.font('Helvetica-Bold').fontSize(8.0).fillColor(C.sky).text('Workflow: ', MARGIN_X + 12, y + 27 + pH, {
      width: CONTENT_W - 22,
      continued: true,
      lineGap: 1.9,
    });
    doc.font('Helvetica').fontSize(8.0).fillColor(C.slate).text(workflow, {
      width: CONTENT_W - 22,
      lineGap: 1.9,
    });
    doc.restore();
    doc.y = y + boxH + 7;
  }

  m.addSectionHeading('4.2 Integrated Cross-Terminal Utility Panels & Modals');
  m.addBullet('Exposure Heatmap Panel', 'Visualizes net currency & asset-class exposure across open positions (mounted in PROP and ALGO) to catch unintended double-long USD or correlated index concentration.');
  m.addBullet('Risk Calculator Modal (ALT+R)', 'Computes exact position size (shares, futures contracts, or FX lots/units) from account equity, risk %, stop-loss distance, pip/tick value, and target R-multiple before placing an order.');
  m.addBullet('Level 2 DOM Modal Workspace', 'Interactive depth-of-market price ladder displaying simulated bid/ask resting size, cumulative depth bars, and click-to-stage Limit/Stop/Market tickets.');
  m.addBullet('Alerts Center Modal', 'Configures price triggers, indicator crosses, risk breach alerts, and FX_BLACKOUT Tier-1 macro event warnings with desktop notification and sound options.');
  m.addBullet('Session Review Panel', 'Logs trade notes, R-multiples, setup tags, and session attribution (NY_OPEN, NY_PM, LONDON, OVERNIGHT) for post-session edge analysis.');

  // =========================================================================
  // CHAPTER 5: QUANT STRATEGIES, SIZING MODELS & FX FRICTION
  // =========================================================================
  m.addChapterHeader(
    '05',
    'Quantitative Strategies, Sizing Models & FX Friction',
    'Signal generation logic, dynamic risk allocation, realistic cost modeling, and code export parity'
  );

  m.addSectionHeading('5.1 The 8 Strategy Engines');
  m.addTable(
    ['Engine ID', 'Type', 'Core Signal Mechanism', 'Best Market Regime'],
    [
      ['EMA_CROSSOVER', 'Trend', 'Long when fast EMA crosses above slow EMA; short/exit on reverse cross', 'Persistent directional trends'],
      ['RSI_MEAN_REVERSION', 'Mean Rev', 'Enters oversold bounces below lower RSI threshold; exits/fades overbought', 'Range-bound / oscillating'],
      ['BOLLINGER_BREAKOUT', 'Breakout', 'Buys close above upper BB (+k·σ), shorts below lower BB (−k·σ)', 'Volatility expansion'],
      ['MACD_MOMENTUM', 'Momentum', 'Trades MACD line vs signal line crossovers filtered by zero-line slope', 'Swing momentum phases'],
      ['ZSCORE_PAIRS_STATARB', 'Stat-Arb', 'Standardized price spread deviation from rolling mean; fades extreme |Z|', 'Mean-reverting pairs / ETFs'],
      ['MULTI_FACTOR_QUANT', 'Composite', 'Weighted score combining trend, RSI momentum, and volatility-adjusted slope', 'All-weather adaptive'],
      ['OPENING_RANGE_BREAKOUT', 'Intraday', 'Captures breakout of first 5/15/30/60 min ET range with ATR/Mid/Opp stop & R-target', 'NY equity & futures opens'],
      ['CUSTOM_RULE_BUILDER', 'No-Code', 'AND/OR logic combining Price, EMA, SMA, RSI, BB, ORB, VWAP & constants', 'Tailored discretionary rules'],
    ],
    [122, 58, 224, 124],
    { fontSize: 7.4 }
  );

  m.addSubHeading('Custom Rule Builder Operands & Operators');
  m.addParagraph(
    'Operands: CLOSE, OPEN, HIGH, LOW, EMA_FAST, EMA_SLOW, SMA_20, RSI_14, BB_UPPER, BB_LOWER, ORB_HIGH, ORB_LOW, VWAP, and fixed numeric VALUE. Operators: > (greater than), < (less than), CROSSES_ABOVE, and CROSSES_BELOW. Supports independent LONG, SHORT, and EXIT rule groups, ET session time filters, EOD flatten, and max trades per day caps.'
  );

  m.addSectionHeading('5.2 Position Sizing Models');
  m.addTable(
    ['Sizing Model', 'Allocation Rule', 'Risk Management Purpose'],
    [
      ['FIXED_PCT', 'Allocates a constant % of current account equity per trade', 'Simple baseline; compounds gains and shrinks drawdowns'],
      ['VOL_TARGET', 'Scales exposure inversely to trailing realized volatility toward annual target %', 'Equalizes risk contribution across calm vs turbulent regimes'],
      ['KELLY_FRACTIONAL', 'Applies Half-Kelly (or fractional) sizing derived from rolling win rate & payoff ratio', 'Mathematically balances growth rate against ruin risk'],
      ['ATR_RISK_PARITY', 'Sizes contracts/shares so a stop-loss hit at k×ATR equals a fixed % of equity', 'Protects against sudden volatility spikes on high-beta names'],
    ],
    [116, 232, 180],
    { fontSize: 7.7 }
  );

  m.addSectionHeading('5.3 FX Backtest Friction, Sessions & Rollover Drag');
  m.addParagraph(
    'Whenever a Spot FX pair is loaded into [F2] LAB, [F6] MODL sweeps, or Walk-Forward Optimization, the engine automatically switches into FX-aware execution mode:'
  );
  m.addBullet('FX Decimal Precision', 'Forced stop-loss, take-profit, and final bar closes respect exact pair tick precision (5 decimals standard, 3 decimals for JPY pairs like USDJPY, EURJPY, GBPJPY).');
  m.addBullet('Pip Spread Modeling', 'Configured pip spread (e.g., 0.2–1.5 pips) is deducted asymmetrically on entries and exits so high-frequency scalps are not artificially inflated.');
  m.addBullet('Daily Swap / Rollover Drag', 'Open overnight positions accrue configurable swap/rollover basis points per day held, reflecting realistic broker financing or carry.');
  m.addBullet('UTC Session Filter', 'Restrict new entries to ALL, LONDON (07:00–16:00 UTC), NY (12:00–21:00 UTC), LDN_NY_OVERLAP (12:00–16:00 UTC, highest liquidity), or TOKYO (00:00–09:00 UTC).');

  m.addSectionHeading('5.4 Sweeps, Walk-Forward & Code Export Parity');
  m.addBullet('7×7 Parameter Sweep', 'Tests 49 combinations across fast/slow or threshold axes in [F6] MODL. Always prefer broad green performance plateaus over isolated outlier cells to reduce overfitting.');
  m.addBullet('Walk-Forward Validation', 'Splits history into sequential In-Sample (optimization) and Out-of-Sample (unseen verification) folds to measure degradation before risking live capital.');
  m.addBullet('Export Formats', 'One-click downloadable Pine Script v5 (TradingView) and Python templates include your exact strategy rules, ATR brackets, and FX spread/swap/session parameters.');

  // =========================================================================
  // CHAPTER 6: OPTIONS PRICING, GREEKS & MULTI-LEG STRATEGIES
  // =========================================================================
  m.addChapterHeader(
    '06',
    'Options Pricing, Greeks & Multi-Leg Strategies',
    'Black-Scholes-Merton analytics, implied volatility skew, portfolio risk sensitivities, and payoff curves'
  );

  m.addSectionHeading('6.1 Black-Scholes-Merton Pricing Model');
  m.addParagraph(
    'The Options Lab ([F4] OPT) prices European calls and puts analytically using spot price (S), strike (K), time to expiration in years (T), risk-free rate (r), and strike-dependent implied volatility (σ) adjusted for put skew and convexity smile:'
  );

  m.addFormulaCard('Call & Put Theoretical Value', 'C = S·N(d1) − K·e^(−rT)·N(d2)      |      P = K·e^(−rT)·N(−d2) − S·N(−d1)', 'Where d1 = [ln(S/K) + (r + 0.5·σ²)·T] / (σ·√T), d2 = d1 − σ·√T, and N(·) is the standard normal cumulative distribution function.');

  m.addSectionHeading('6.2 The Option Greeks Reference Table');
  m.addTable(
    ['Greek', 'Measures Sensitivity To', 'Sign (Long Call / Put)', 'Trading Desk Interpretation'],
    [
      ['Delta (Δ)', '$1 move in underlying price (S)', '+0 to +1  /  −1 to 0', 'Directional exposure & approximate probability of expiring ITM'],
      ['Gamma (Γ)', 'Change in Delta per $1 move in S', 'Positive  /  Positive', 'Convexity / acceleration risk; highest for ATM options near expiry'],
      ['Theta (Θ)', '1 calendar day of time decay', 'Negative  /  Negative', 'Daily rent paid by option buyers and collected by premium sellers'],
      ['Vega (ν)', '1% rise in implied volatility (σ)', 'Positive  /  Positive', 'Profit/loss from volatility expansion or IV crush after events'],
      ['Rho (ρ)', '1% rise in risk-free interest rate (r)', 'Positive  /  Negative', 'Carry cost impact; meaningful mainly on long-dated LEAPS'],
    ],
    [68, 134, 114, 212],
    { fontSize: 7.6 }
  );

  m.addSectionHeading('6.3 Multi-Leg Templates & Payoff Curves');
  m.addParagraph(
    'The payoff chart plots two curves simultaneously: the dashed Expiration P&L profile (intrinsic value at T = 0 minus net debit / plus net credit) and the smooth T+0 mark-to-market curve (reflecting live remaining time value and Greeks). All 9 built-in templates can be adjusted by strike, quantity, or expiration:'
  );
  m.addTable(
    ['Template', 'Legs Structure', 'Market View', 'Risk Profile'],
    [
      ['Long Call / Long Put', '1 long option', 'Strong directional breakout', 'Defined debit risk; unlimited/high upside'],
      ['Covered Call', 'Long stock + Short OTM Call', 'Neutral to moderately bullish', 'Reduces cost basis; caps upside at short strike'],
      ['Bull Call Spread', 'Long lower Call + Short higher Call', 'Moderately bullish', 'Defined risk & capped profit; reduces Theta/Vega'],
      ['Bear Put Spread', 'Long higher Put + Short lower Put', 'Moderately bearish', 'Defined risk & capped profit; cheaper than naked Put'],
      ['Long Straddle', 'Long ATM Call + Long ATM Put', 'Big move in either direction', 'Defined debit; profits on large vol/price breakout'],
      ['Iron Condor', 'Short OTM Put/Call spread pair', 'Range-bound / IV crush', 'Defined credit risk; profits while price stays inside wings'],
      ['Long Butterfly', '1 ITM + 2 short ATM + 1 OTM', 'Pin near center strike', 'Ultra-defined low debit; high reward at pin'],
      ['Short Strangle / Collar', 'OTM wing combo', 'Income or protective hedge', 'Collar caps downside; naked strangle has undefined risk'],
    ],
    [114, 140, 126, 148],
    { fontSize: 7.5 }
  );

  // =========================================================================
  // CHAPTER 7: FUTURES PROP FIRM EVALUATION ENGINE
  // =========================================================================
  m.addChapterHeader(
    '07',
    'Futures Prop Firm Evaluation Engine',
    'Authentic rule presets, Intraday vs EOD trailing drawdown mechanics, consistency checks & Monte Carlo'
  );

  m.addSectionHeading('7.1 Built-In Prop Firm Rule Presets');
  m.addParagraph(
    'Loaded directly from src/engine/propFirmEngine.ts. All preset limits can be customized to match promotional tiers or funded account rules:'
  );

  m.addTable(
    ['Preset ID', 'Firm', 'Size', 'Target', 'Max DD', 'DD Mode', 'Daily Cap', 'Consist.', 'Days'],
    PROP_FIRM_PRESETS.map((p) => [
      p.id,
      p.firmName.replace(' Trader Funding', '').replace(' Futures', ''),
      `$${(p.accountSize / 1000).toFixed(0)}K`,
      `$${p.profitTarget.toLocaleString()}`,
      `$${p.maxTrailingDrawdown.toLocaleString()}`,
      p.drawdownMode === 'INTRADAY_TRAILING' ? 'Intraday' : p.drawdownMode === 'EOD_TRAILING' ? 'EOD Trail' : 'Static',
      p.dailyLossLimit > 0 ? `$${p.dailyLossLimit.toLocaleString()}` : 'None',
      `${p.consistencyRulePct}%`,
      String(p.minTradingDays),
    ]),
    [76, 86, 38, 46, 48, 56, 52, 46, 36],
    { aligns: ['left', 'left', 'right', 'right', 'right', 'center', 'right', 'right', 'center'], fontSize: 7.1, compact: true }
  );

  m.addSectionHeading('7.2 Critical Rule Mechanics Explained');
  m.addBullet('Intraday Trailing Drawdown (Apex)', 'Your liquidation floor moves upward tick-by-tick with open unrealized peak equity. Example: on a $50K account ($2,500 DD, starting floor $47,500), if an open trade touches +$1,500 unrealized profit and retraces to $0, your floor permanently ratchets to $49,000—leaving only $1,000 of cushion!');
  m.addBullet('EOD Trailing Drawdown (Topstep / TPT / MFF / FundedNext)', 'Your liquidation floor only adjusts upward at End-of-Day based on closed realized balance. Intraday open swings do not permanently shrink your trailing buffer as long as you stay above the floor.');
  m.addBullet('Lock At Starting Balance', 'Once the trailing floor reaches your initial account balance (e.g., $50,000), it stops trailing upward and becomes a fixed static floor.');
  m.addBullet('Consistency Rule (%)', 'Prevents passing an evaluation on one lucky outsized day. Formula: Best Single Day Profit ÷ Total Net Profit ≤ Consistency %. If exceeded, you must continue trading until total profit catches up.');
  m.addBullet('Daily Loss Limit & EOD Flatten', 'Exceeding the Daily Loss Limit locks the account for the remainder of the session (or fails funded tiers). EOD Flatten enforces closing all open futures positions before the exchange close (4:59 PM ET) to avoid overnight margin breaches.');

  m.addSectionHeading('7.3 250-Run Monte Carlo Stress Testing');
  m.addParagraph(
    'Rather than trusting a single historical trade sequence, [F3] PROP resamples your strategy’s realized trade returns across 250 randomized paths to estimate true Pass Probability %, Breach Probability %, median trading days to target, and failure breakdown (Trailing Drawdown vs Daily Loss Cap). Use Micro contracts (MES, MNQ, M2K, MGC) whenever single-trade risk exceeds 15–20% of your trailing drawdown.'
  );

  // =========================================================================
  // CHAPTER 8: BROKER CONNECTIVITY & REAL-MONEY EXECUTION GUIDE
  // =========================================================================
  m.addChapterHeader(
    '08',
    'Broker Connectivity & Real-Money Execution Guide',
    'Connecting Exness MT5, AvaFutures, IBKR (STK/FUT/OPT), OANDA v20, Alpaca, Rithmic & Paper Sandbox'
  );

  m.addSectionHeading('8.1 Supported Broker & Execution Modes');
  m.addTable(
    ['Provider ID', 'Broker / Platform', 'Asset Classes', 'Connection Method', 'Mode'],
    [
      ['SIMULATOR', 'IRIDIUM663 Paper Desk', 'All (FX/FUT/EQ/Crypto)', 'Built-in server matching engine', 'SANDBOX'],
      ['EXNESS_MT5', 'Exness (MetaTrader 5)', 'FX, Metals, CFDs', 'Local Python MT5 Companion Bridge', 'DEMO / LIVE'],
      ['AVA_FUTURES', 'AvaFutures (MT5 / CQG)', 'Futures (ES/NQ/GC/CL)', 'Local Python MT5/CQG Bridge', 'DEMO / LIVE'],
      ['IBKR_GATEWAY', 'Interactive Brokers', 'Equities, Futures, Options', 'IBKR Client Portal Gateway (REST)', 'PAPER / LIVE'],
      ['OANDA_PRACTICE', 'OANDA v20 Practice', 'Spot FX & Metals', 'Official HTTPS v20 REST API', 'PAPER'],
      ['OANDA_LIVE', 'OANDA v20 Live', 'Spot FX & Metals', 'Official HTTPS v20 REST API', 'LIVE'],
      ['ALPACA_PAPER', 'Alpaca Paper Trading', 'US Equities, ETFs, Crypto', 'Official HTTPS v2 REST API', 'PAPER'],
      ['ALPACA_LIVE', 'Alpaca Live Brokerage', 'US Equities, ETFs, Crypto', 'Official HTTPS v2 REST API', 'LIVE'],
      ['RITHMIC_FEED', 'Rithmic Futures Feed', 'CME / COMEX Futures', 'Bridge Webhook / Ingest Endpoint', 'DATA / FEED'],
    ],
    [94, 118, 108, 146, 62],
    { fontSize: 7.2, compact: true }
  );

  m.addSectionHeading('8.2 Step-by-Step Setup: Personal Live Accounts');
  m.addSubHeading('A. Exness (Forex / Metals via MetaTrader 5 Bridge)');
  m.addBullet('Step 1', 'Install MetaTrader 5 on Windows (or Wine/VPS), log in to your Exness server (e.g., Exness-MT5Real or Exness-MT5Trial for demo), and enable Algo Trading in MT5 Tools → Options → Expert Advisors.');
  m.addBullet('Step 2', 'Open [F8] CONN in IRIDIUM663, select Exness (MT5), and download the starter Python companion bridge script.');
  m.addBullet('Step 3', 'Run the Python script beside your open MT5 terminal (with MetaTrader5 Python package installed). Enter the Bridge URL (default localhost or secure HTTPS tunnel), Exness server name, and optional credentials.');
  m.addBullet('Step 4', 'Click Connect. Equity, balance, margin, open positions, and orders sync live. Server/login containing "trial" or "demo" displays PAPER; live servers enforce LIVE safety confirmation.');

  m.addSubHeading('B. AvaFutures (Futures via MT5 / CQG Companion Bridge)');
  m.addBullet('Step 1', 'Open your AvaFutures MT5 or CQG desktop terminal and verify active futures contract permissions.');
  m.addBullet('Step 2', 'In [F8] CONN, choose AvaFutures, select platform mode (Demo/Paper or Live), download the companion bridge script, and run it locally with your logged-in AvaFutures session.');
  m.addBullet('Step 3', 'Enter the bridge URL and connect to sync margin metrics, active contract positions, and transmit live futures orders.');

  m.addSubHeading('C. Interactive Brokers — IBKR (Equities, Futures & Options)');
  m.addBullet('Step 1', 'Launch the official IBKR Client Portal Gateway on your machine (typically https://localhost:5000) and complete 2FA login in the gateway browser tab.');
  m.addBullet('Step 2', 'In [F8] CONN, choose Interactive Brokers Gateway, enter your Gateway URL and Account ID (accounts starting with DU = Paper; U* = Live real money).');
  m.addBullet('Step 3', 'Multi-asset routing automatically performs contract ID (conid) lookup for Equities (STK), Futures (FUT), and Options (OPT), supports attached Stop-Loss / Take-Profit bracket orders, automatically handles IBKR /reply warning confirmations, and supports Cancel / Close / Flatten.');

  m.addSubHeading('D. OANDA v20 (Practice & Live Spot FX)');
  m.addBullet('Step 1', 'Generate a Personal Access Token inside your OANDA account portal and copy your Account ID (e.g., 101-... for Practice or 001-... for Live).');
  m.addBullet('Step 2', 'Select OANDA Practice (api-fxpractice.oanda.com) or OANDA Live (api-fxtrade.oanda.com) in [F8] CONN. Paste credentials and connect; all calls execute strictly server-side over TLS.');

  m.addSubHeading('E. Alpaca Markets (Paper & Live Equities / Crypto)');
  m.addBullet('Step 1', 'Copy your API Key ID and Secret Key from the Alpaca dashboard (Paper vs Live keys are separate).');
  m.addBullet('Step 2', 'Select Alpaca Paper or Live in [F8] CONN. Connecting Alpaca automatically upgrades terminal historical bars to live Alpaca market data.');

  m.addCallout(
    'Mandatory Live Order Safety Confirmation',
    'Whenever a live real-money provider is active (OANDA_LIVE, ALPACA_LIVE, IBKR non-DU account, Exness non-demo server, or AvaFutures live), BOTH the frontend ticket and the Express backend reject any order missing liveConfirmed: true. Always start with minimum contract/lot size when validating a new bridge connection.',
    'warn'
  );

  m.addSectionHeading('8.3 Core Server API Endpoints Reference');
  m.addTable(
    ['Method & Endpoint', 'Purpose'],
    [
      ['GET /api/market/universe', 'Returns full asset universe specs & current L1 quotes'],
      ['GET /api/market/bars', 'Returns historical OHLCV bars (symbol, timeframe 1D/1H/15M, limit)'],
      ['GET /api/stream/quotes', 'Server-Sent Events (SSE) live L1 quote stream (~900ms cadence)'],
      ['GET /api/fx/overview', 'Live Spot FX, DXY, Treasury yields, G8 rates, carry, forwards & 60D correlations'],
      ['GET /api/news  &  /api/news/calendar', 'Sanitized RSS headlines & scheduled Tier-1 macro event calendar'],
      ['GET /api/broker/status', 'Active broker provider, connection state, account equity & margin metrics'],
      ['GET /api/broker/positions  &  /orders', 'Open positions and working/filled orders from active broker'],
      ['POST /api/broker/orders', 'Places validated order (checks SL/TP, conid, assetClass & liveConfirmed)'],
      ['GET /api/manual/pdf', 'Generates & downloads this comprehensive PDF reference manual'],
    ],
    [206, 322],
    { fontSize: 7.4, compact: true }
  );

  // =========================================================================
  // CHAPTER 9: RISK MANAGEMENT, ALERTS & CLOUD SYNC
  // =========================================================================
  m.addChapterHeader(
    '09',
    'Risk Management, Alerts & Cloud Sync',
    'Automated guardrails, macro event protection, paper margin mechanics, and cross-device persistence'
  );

  m.addSectionHeading('9.1 Automated Trading Guardrails');
  m.addBullet('Daily Loss Lockout', 'Automatically halts new order entries for the rest of the session if realized + unrealized daily P&L drops below your configured dollar or % threshold.');
  m.addBullet('Max Position / Contract Caps', 'Prevents accidental fat-finger sizes (e.g., entering 10 ES instead of 1 ES) by enforcing hard upper caps per ticket and per symbol.');
  m.addBullet('OCO Bracket Orders', 'Attaching both Stop-Loss and Take-Profit prices creates linked One-Cancels-Other exits so hitting one automatically cancels the opposing order.');
  m.addBullet('Emergency Halt (ESC / HALT)', 'Pressing ESC or typing HALT / KILL in the Command Bar immediately stops active automated strategies and lets you review or flatten open exposure.');

  m.addSectionHeading('9.2 FX Macro Blackout Engine & Alert Center');
  m.addParagraph(
    'High-impact central bank decisions and macroeconomic releases (CPI, Non-Farm Payrolls, FOMC, ECB, BOE, BOJ, GDP) frequently trigger widening spreads, liquidity vacuums, and whipsaw slippage. The terminal monitors upcoming events continuously:'
  );
  m.addBullet('Per-Pair Blackout Badges', 'Inside [FX], pairs whose base or quote currency faces an imminent Tier-1 release display an amber caution badge so you can reduce size or stand aside.');
  m.addBullet('FX_BLACKOUT Alert Rule', 'In the Alerts Center modal, create an FX_BLACKOUT alert rule to receive immediate visual, desktop, or audible warnings before scheduled high-impact releases.');

  m.addSectionHeading('9.3 Paper Brokerage Settlement & Margin Rules');
  m.addBullet('Equities & ETFs', 'Buying shares deducts full notional value from available cash (or margin buying power); closing returns proceeds minus commissions.');
  m.addBullet('CME / COMEX Futures', 'Opening a contract locks Initial Margin (e.g., $13,200/ES, $1,320/MES, $18,700/NQ, $1,870/MNQ). Realized gains/losses settle directly into cash using exact point values minus per-side exchange/clearing fees.');
  m.addBullet('Treasury Controls', 'Deposit, withdraw, or reset virtual Paper Brokerage equity anytime in [F7] ALGO to mirror the exact capital size of a planned personal or prop-firm account.');

  m.addSectionHeading('9.4 Cloud Sync & Local Persistence');
  m.addParagraph(
    'User preferences, saved strategies, watchlists, journal logs, alerts, and prop account records persist cleanly in browser localStorage when offline and synchronize across devices via Firebase Firestore when signed in. Real broker API keys and live session secrets are strictly excluded from both localStorage and cloud databases.'
  );

  // =========================================================================
  // CHAPTER 10: MATHEMATICAL FORMULAS & QUANTITATIVE RISK METRICS
  // =========================================================================
  m.addChapterHeader(
    '10',
    'Mathematical Formulas & Quantitative Risk Metrics',
    'Exact definitions and equations powering Tear Sheet analytics, FX pricing, and position sizing'
  );

  m.addFormulaCard(
    'Sharpe Ratio (Annualized)',
    'Sharpe = [(R_p − R_f) / σ_p] × √N',
    'Excess return per unit of total volatility (standard deviation of periodic returns σ_p). N = 252 for daily bars. >1.0 is solid; >2.0 is institutional grade.'
  );
  m.addFormulaCard(
    'Sortino Ratio (Downside Risk-Adjusted)',
    'Sortino = [(R_p − R_f) / σ_downside] × √N',
    'Penalizes only negative return volatility (σ_downside), avoiding unfair punishment of desirable upside spikes.'
  );
  m.addFormulaCard(
    'Calmar Ratio',
    'Calmar = CAGR / |Max Drawdown %|',
    'Compares Compound Annual Growth Rate directly against the worst historical peak-to-trough decline.'
  );
  m.addFormulaCard(
    'Profit Factor & Trade Expectancy',
    'PF = Gross Profit / |Gross Loss|      |      E = (Win% × AvgWin) − (Loss% × |AvgLoss|)',
    'Profit Factor > 1.0 indicates net profitability (>1.5 robust). Expectancy E expresses average dollar (or R) edge per trade.'
  );
  m.addFormulaCard(
    'Maximum Drawdown (MDD)',
    'MDD = min_t [ (Equity_t − max_{s≤t} Equity_s) / max_{s≤t} Equity_s ]',
    'Largest percentage (or dollar) drop from a prior equity high-water mark to a subsequent trough before recovering.'
  );
  m.addFormulaCard(
    'Value at Risk (VaR 95%) & CVaR (Expected Shortfall)',
    'VaR_95 = −Percentile_5(Returns)      |      CVaR_95 = −E[R | R ≤ −VaR_95]',
    'VaR 95% estimates the worst loss threshold not exceeded on 95% of periods. CVaR measures average loss during the worst 5% tail.'
  );
  m.addFormulaCard(
    'CAPM Alpha, Beta & Information Ratio',
    'β = Cov(R_p, R_b) / Var(R_b)   |   α = R_p − [R_f + β(R_b − R_f)]   |   IR = (R_p − R_b) / σ(R_p − R_b)',
    'Beta measures market sensitivity relative to benchmark (e.g., SPY). Alpha captures excess skill return. IR measures consistency of benchmark outperformance.'
  );
  m.addFormulaCard(
    'R-Multiple, MAE & MFE',
    'R = Realized P&L / Initial $ Risk   |   MAE = Max Unrealized Loss   |   MFE = Max Unrealized Gain',
    'Normalizes trades regardless of account size. Winning strategies maximize MFE capture while cutting losses cleanly near −1.0R.'
  );
  m.addFormulaCard(
    'Fractional Kelly Criterion',
    'f* = c × [ p − (1 − p) / b ]      (typically c = 0.25 to 0.50 Half-Kelly)',
    'Optimal risk fraction where p = win probability, b = avg win / avg loss payoff ratio. Fractional scaling slashes drawdown variance.'
  );
  m.addFormulaCard(
    'Interest Rate Parity (FX 3M Forward Points)',
    'F ≈ S × [ (1 + r_quote × T) / (1 + r_base × T) ]      |      Fwd Pts = (F − S) × PipScale',
    'Explains why higher-yielding currencies trade at a forward discount. Carry trades earn the rate differential while exposed to spot moves.'
  );
  m.addFormulaCard(
    'FX Pip Value & Futures P&L',
    'FX Pip$ = (PipSize / QuoteFX) × Units      |      Futures P&L = ΔPoints × PointValue × Contracts − Fees',
    'For USD-quoted pairs (EURUSD, GBPUSD), 1 standard lot (100,000 units) = $10/pip; 1 mini lot = $1/pip; 1 micro lot = $0.10/pip.'
  );

  // =========================================================================
  // CHAPTER 11: COMPREHENSIVE GLOSSARY & DEFINITIONS (A–Z)
  // =========================================================================
  m.addChapterHeader(
    '11',
    'Comprehensive Glossary & Definitions (A–Z)',
    'Plain-English reference covering 52 essential trading, FX, futures, options, quant, prop & platform terms'
  );

  const glossary: Array<[string, string, string]> = [
    ['Alpha (α)', 'QUANT', 'Excess return generated by a strategy above what its market exposure (Beta) predicts.'],
    ['API (Application Programming Interface)', 'SYSTEM', 'Secure programmatic bridge allowing IRIDIUM663 to fetch live data or transmit orders directly to brokers like Alpaca, OANDA, or IBKR.'],
    ['Ask (Offer) Price', 'EXECUTION', 'The lowest price at which a seller is immediately willing to sell an asset; market buy orders fill at the Ask.'],
    ['ATR (Average True Range)', 'INDICATOR', 'Measures average candle price range including overnight gaps; used for volatility-adjusted stop losses and position sizing.'],
    ['Basis Point (bp / bps)', 'RATES / FX', 'One hundredth of one percent (0.01%). 100 bps = 1.00%. Used for bond yields, central bank rates, carry, and swap costs.'],
    ['Beta (β)', 'QUANT', 'Sensitivity of an asset or strategy to benchmark moves. Beta 1.0 moves with the market; 1.5 moves ~50% more sharply.'],
    ['Bid Price', 'EXECUTION', 'The highest price a buyer is currently willing to pay; market sell orders fill at the Bid.'],
    ['Blackout Window', 'FX / RISK', 'Caution period surrounding Tier-1 economic releases (CPI, NFP, FOMC) when spreads widen and slippage spikes.'],
    ['Black-Scholes-Merton (BSM)', 'OPTIONS', 'Nobel-prize mathematical model used in [F4] OPT to compute theoretical option values and analytical Greeks.'],
    ['Bollinger Bands', 'INDICATOR', 'Volatility envelope plotted ±k standard deviations around a moving average to detect squeezes or breakouts.'],
    ['Bracket Order (OCO)', 'EXECUTION', 'Entry order bundled with linked Stop-Loss and Take-Profit exits; filling one exit cancels the other automatically.'],
    ['CAGR', 'QUANT', 'Compound Annual Growth Rate—smoothed annualized return as if profits compounded steadily every year.'],
    ['Calmar Ratio', 'QUANT', 'Annualized return divided by maximum historical drawdown; gauges recovery strength relative to worst loss.'],
    ['Carry Trade', 'FX / MACRO', 'Borrowing a low-yielding currency (e.g., JPY) to buy a higher-yielding currency (e.g., USD) to earn the interest-rate spread.'],
    ['Commission & Slippage', 'EXECUTION', 'Round-trip broker/exchange fees plus the difference between expected signal price and actual fill price.'],
    ['Conid (Contract ID)', 'BROKER / IBKR', 'Unique numeric identifier used by Interactive Brokers to disambiguate specific stocks, futures expirations, and option strikes.'],
    ['Consistency Rule (%)', 'PROP FIRM', 'Prop evaluation cap ensuring your single best winning day does not exceed a set share (e.g., 30%–50%) of total profit target.'],
    ['Correlation (−1 to +1)', 'RISK', 'Statistical measure of how two assets move together. +1 = identical direction; 0 = unrelated; −1 = exact opposite.'],
    ['CVaR (Expected Shortfall)', 'RISK', 'Average loss suffered on the worst 5% of trading periods (tail risk beyond VaR 95%).'],
    ['Daily Loss Limit (DLL)', 'PROP / RISK', 'Maximum dollar loss allowed within a single trading session before trading locks or an evaluation breaches.'],
    ['Delta (Δ)', 'OPTIONS', 'Expected dollar change in an option price for a $1 move in the underlying asset; also approximates ITM probability.'],
    ['DOM (Depth of Market)', 'EXECUTION', 'Level 2 order book ladder displaying resting bid and ask contract sizes across consecutive price ticks.'],
    ['Drawdown', 'RISK', 'Peak-to-trough decline in account equity before a new high-water mark is reached.'],
    ['DXY (US Dollar Index)', 'FX / MACRO', 'Weighted index measuring the US dollar against a basket of six major currencies led by EUR, JPY, and GBP.'],
    ['EMA (Exponential Moving Average)', 'INDICATOR', 'Moving average giving greater weight to recent price bars so it reacts faster than a Simple Moving Average (SMA).'],
    ['EOD Flatten', 'FUTURES / PROP', 'Closing all open intraday futures positions prior to the daily exchange close (typically 4:59 PM ET).'],
    ['EOD Trailing Drawdown', 'PROP FIRM', 'Drawdown liquidation floor that only ratchets upward based on closed end-of-day balance, ignoring intraday open peaks.'],
    ['Excess Liquidity', 'MARGIN', 'Remaining account cushion above required maintenance margin before forced liquidation risk begins.'],
    ['Expectancy', 'QUANT', 'Average expected dollar or R-multiple profit per trade over a large sample of executions.'],
    ['Forward Points', 'FX / MACRO', 'Pip adjustment added or subtracted from spot FX to price forward delivery based on interest rate differentials.'],
    ['G8 Central Banks', 'FX / MACRO', 'Major policy setters tracked in [FX]: Fed (USD), ECB (EUR), BOE (GBP), BOJ (JPY), SNB (CHF), BOC (CAD), RBA (AUD), RBNZ (NZD).'],
    ['Gamma (Γ)', 'OPTIONS', 'Rate of change of Delta per $1 underlying move; measures curvature/acceleration risk near expiration.'],
    ['GARCH Simulator', 'SYSTEM', 'Volatility-clustering statistical model producing realistic prices when no live exchange feed is attached.'],
    ['High-Water Mark (HWM)', 'RISK / PROP', 'Highest equity level achieved by an account; baseline from which trailing drawdown floors are measured.'],
    ['Implied Volatility (IV)', 'OPTIONS', 'Market-expected future annualized volatility derived from live option prices (higher IV = pricier options).'],
    ['Initial Margin', 'FUTURES', 'Good-faith collateral required per contract to open a futures position (far smaller than full notional contract value).'],
    ['Intraday Trailing Drawdown', 'PROP FIRM', 'Aggressive drawdown floor (e.g., Apex) that moves upward in real time with open unrealized trade highs.'],
    ['Kelly Criterion', 'QUANT', 'Position sizing equation determining optimal risk fraction from edge (win rate & reward/risk ratio).'],
    ['Limit Order', 'EXECUTION', 'Order specifying the maximum buy price or minimum sell price; guarantees price control but not immediate fill.'],
    ['Lot (FX Unit Size)', 'FOREX', 'Trade volume measure: 1 Standard Lot = 100,000 units; 1 Mini = 10,000; 1 Micro = 1,000 units of base currency.'],
    ['MAE / MFE', 'QUANT', 'Maximum Adverse / Favorable Excursion: worst open drawdown and best open profit reached during a completed trade.'],
    ['Market Order', 'EXECUTION', 'Instruction to fill immediately at the best available live Bid (sell) or Ask (buy) price.'],
    ['Monte Carlo Simulation', 'QUANT', 'Resampling technique generating hundreds of randomized trade paths to estimate true pass/ruin probabilities.'],
    ['ORB (Opening Range Breakout)', 'STRATEGY', 'Intraday method trading directional breakouts above or below the high/low established during the first 5–60 minutes after open.'],
    ['Overfitting (Curve-Fitting)', 'QUANT', 'Optimizing strategy parameters so tightly to historical noise that performance collapses in live forward trading.'],
    ['Pip', 'FOREX', 'Standard smallest tracked price increment for FX: 0.0001 on most pairs (EURUSD) and 0.01 on JPY pairs (USDJPY).'],
    ['Point Value (Multiplier)', 'FUTURES', 'Dollar P&L earned or lost for every 1.00 full index/price point move per futures contract (e.g., $50/pt ES, $5/pt MES).'],
    ['Profit Factor', 'QUANT', 'Gross winning dollars divided by gross losing dollars. Below 1.0 loses money; above 1.5 indicates strong edge.'],
    ['R-Multiple', 'RISK', 'Trade profit or loss expressed in units of initial risk (e.g., risking $250 to make $750 = +3.0R).'],
    ['RSI (Relative Strength Index)', 'INDICATOR', 'Bounded 0–100 momentum oscillator measuring recent gain vs loss speed (>70 overbought, <30 oversold).'],
    ['Session Filter', 'EXECUTION', 'Time window rule restricting new trade entries to liquid institutional hours (London, New York, Overlap, Tokyo).'],
    ['Sharpe Ratio', 'QUANT', 'Standard benchmark ratio of excess return over total return volatility.'],
    ['Sortino Ratio', 'QUANT', 'Risk-adjusted ratio similar to Sharpe, counting only harmful downside volatility.'],
    ['Spread', 'EXECUTION', 'Difference between the Ask and Bid price; represents immediate transaction friction on entry and exit.'],
    ['Swap / Rollover', 'FOREX', 'Daily interest debit or credit applied to FX positions held open past the 5:00 PM ET rollover cutoff.'],
    ['Theta (Θ)', 'OPTIONS', 'Dollar value lost by an option each passing calendar day due to time decay toward expiration.'],
    ['Tick Size / Tick Value', 'FUTURES', 'Smallest allowed price increment and its dollar value (e.g., ES tick = 0.25 pt = $12.50/tick).'],
    ['VaR (Value at Risk 95%)', 'RISK', 'Statistical loss threshold expected not to be exceeded in 95 out of 100 comparable trading periods.'],
    ['Vega (ν)', 'OPTIONS', 'Dollar change in an option price for a 1 percentage-point shift in implied volatility.'],
    ['Volatility Skew / Smile', 'OPTIONS', 'Observed pattern where OTM puts (and deep wings) trade at higher implied volatility than ATM options.'],
    ['VWAP', 'INDICATOR', 'Volume-Weighted Average Price—institutional intraday benchmark weighting each trade price by transacted volume.'],
    ['Walk-Forward Optimization', 'QUANT', 'Robustness test repeatedly optimizing on past in-sample windows and measuring unseen out-of-sample performance.'],
  ];

  for (const [term, category, def] of glossary) {
    m.addGlossaryEntry(term, category, def);
  }

  // =========================================================================
  // PRE-FLIGHT CHECKLIST & DISCLAIMER
  // =========================================================================
  m.ensureSpace(235);
  m.addSectionHeading('Pre-Flight Live Trading Safety Checklist');
  m.addTable(
    ['#', 'Verification Item', 'Confirm Before Live Order'],
    [
      ['1', 'Account Environment Badge', 'Confirm header badge matches intent (LIVE vs PAPER vs SANDBOX) and Account ID is correct.'],
      ['2', 'Broker & Bridge Handshake', 'Check [F8] CONN status is GREEN and equity/margin match your broker desktop terminal.'],
      ['3', 'Macro Calendar & Blackouts', 'Review [FX] and [F9] NEWS for imminent CPI, NFP, FOMC, ECB, BOE, or BOJ releases.'],
      ['4', 'Position Size & Risk Cap', 'Verify size via [ALT+R] Risk Calculator—respect 0.5%–1.5% risk or prop DD cushion.'],
      ['5', 'Contract / Lot Verification', 'Double-check Micro vs Mini futures (MES vs ES) or FX lots vs units before clicking submit.'],
      ['6', 'Attached Stop-Loss / OCO', 'Define hard invalidation Stop-Loss and Take-Profit bracket prices before entering.'],
      ['7', 'Daily Loss Lockout Active', 'Ensure session lockout threshold is active so tilt/volatility cannot cause ruin.'],
      ['8', 'Test Minimum Size First', 'After changing brokers or MT5 bridge settings, place and close 1 minimum-size test order.'],
    ],
    [24, 152, 352],
    { aligns: ['center', 'left', 'left'], fontSize: 7.7, compact: true }
  );

  m.addCallout(
    'Risk Disclosure & Educational Disclaimer',
    'IRIDIUM663 Quant Lab is an analytical research, simulation, and execution interface. Trading futures, spot foreign exchange, equities, cryptocurrencies, and options on margin carries substantial risk of loss and is not suitable for all investors. Hypothetical backtest results, Monte Carlo simulations, Black-Scholes theoretical values, and paper-brokerage fills have inherent limitations and do not guarantee live execution pricing, liquidity, or future profitability. Always verify live balances, open orders, and stops directly with your regulated brokerage.',
    'warn'
  );

  return m.stampChromeAndFinalize();
}
