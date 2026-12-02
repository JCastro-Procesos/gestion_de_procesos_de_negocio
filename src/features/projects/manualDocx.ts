import {AlignmentType, BorderStyle, Document, Footer, HeadingLevel, LevelFormat, Packer, PageBreak, PageNumber, Paragraph, ShadingType, Table, TableCell, TableOfContents, TableRow, TextRun, WidthType} from 'docx';
import type {ManualBlock, ProjectManual} from '../../domain/projectManual';

const NAVY = '102A5C', LINE = 'DFE6F1';
const border = {style: BorderStyle.SINGLE, size: 4, color: LINE};
const borders = {top: border, bottom: border, left: border, right: border};

function table(head: string[], rows: string[][]) {
  const w = Math.floor(9360 / head.length);
  const cell = (text: string, header = false) => new TableCell({borders, width: {size: w, type: WidthType.DXA}, margins: {top: 60, bottom: 60, left: 100, right: 100},
    shading: header ? {fill: NAVY, type: ShadingType.CLEAR, color: 'auto'} : undefined,
    children: [new Paragraph({children: [new TextRun({text, bold: header, color: header ? 'FFFFFF' : '1B2A4A', size: 19})]})]});
  return new Table({width: {size: 9360, type: WidthType.DXA}, columnWidths: head.map(() => w),
    rows: [new TableRow({tableHeader: true, children: head.map(h => cell(h, true))}), ...rows.map(r => new TableRow({cantSplit: true, children: head.map((_, i) => cell(r[i] ?? '')) }))]});
}
function block(b: ManualBlock) {
  if (b.kind === 'table') return [table(b.head, b.rows), new Paragraph({children: []})];
  if (b.kind === 'h3') return [new Paragraph({heading: HeadingLevel.HEADING_2, children: [new TextRun({text: b.text})]})];
  if (b.kind === 'bullets') return b.items.map(text => new Paragraph({numbering: {reference: 'bul', level: 0}, children: [new TextRun({text, size: 21})]}));
  return b.text ? [new Paragraph({spacing: {after: 120}, children: [new TextRun({text: b.text, size: 21})]})] : [];
}

/** Word editable del manual (formato v0.5): portada, índice automático, 9 secciones y pie con versión y página. */
export async function manualToBlob(m: ProjectManual): Promise<Blob> {
  const doc = new Document({
    creator: 'ProcessOne', title: `${m.title} — ${m.subtitle}`, features: {updateFields: true},
    styles: {default: {document: {run: {font: 'Calibri', size: 21}}}, paragraphStyles: [
      {id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: {size: 32, bold: true, color: NAVY}, paragraph: {spacing: {before: 360, after: 160}, outlineLevel: 0}},
      {id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: {size: 25, bold: true, color: '1565C0'}, paragraph: {spacing: {before: 220, after: 100}, outlineLevel: 1}}]},
    numbering: {config: [{reference: 'bul', levels: [{level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: {paragraph: {indent: {left: 540, hanging: 270}}}}]}]},
    sections: [{
      properties: {page: {size: {width: 12240, height: 15840}, margin: {top: 1300, right: 1440, bottom: 1300, left: 1440}}},
      footers: {default: new Footer({children: [new Paragraph({alignment: AlignmentType.CENTER, children: [new TextRun({text: `${m.version} · Página `, size: 16, color: '6B7890'}), new TextRun({children: [PageNumber.CURRENT], size: 16, color: '6B7890'})]})]})},
      children: [
        new Paragraph({spacing: {before: 2400, after: 120}, children: [new TextRun({text: 'MANUAL DE PROYECTO', bold: true, size: 22, color: '1565C0', characterSpacing: 40})]}),
        new Paragraph({spacing: {after: 160}, children: [new TextRun({text: m.title, bold: true, size: 56, color: NAVY})]}),
        new Paragraph({spacing: {after: 600}, children: [new TextRun({text: m.subtitle, size: 28, color: '51607D'})]}),
        table(['Dato', 'Detalle'], m.cover),
        new Paragraph({spacing: {before: 600}, children: [new TextRun({text: m.version, size: 20, color: '6B7890'})]}),
        new Paragraph({children: [new PageBreak()]}),
        new Paragraph({heading: HeadingLevel.HEADING_1, children: [new TextRun({text: 'Índice'})]}),
        new TableOfContents('Índice', {hyperlink: true, headingStyleRange: '1-2'}),
        new Paragraph({children: [new PageBreak()]}),
        ...m.sections.flatMap((s, i) => [new Paragraph({heading: HeadingLevel.HEADING_1, pageBreakBefore: i > 0, children: [new TextRun({text: s.title})]}), ...s.blocks.flatMap(block)]),
      ]}],
  });
  return Packer.toBlob(doc);
}
