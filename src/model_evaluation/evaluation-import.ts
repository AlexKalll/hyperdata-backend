import { BadRequestException } from '@nestjs/common';
import { extname } from 'path';
import * as XLSX from 'xlsx';

export function parseEvaluationImport(file?: Express.Multer.File) {
  if (
    !file?.buffer ||
    !['.csv', '.xlsx'].includes(extname(file.originalname).toLowerCase())
  ) {
    throw new BadRequestException('Upload a CSV or Excel (.xlsx) file.');
  }
  let workbook: XLSX.WorkBook;
  try {
    const isCsv = extname(file.originalname).toLowerCase() === '.csv';
    const content = isCsv
      ? new TextDecoder('utf-8', { fatal: true }).decode(file.buffer)
      : file.buffer;
    workbook = XLSX.read(content, {
      type: isCsv ? 'string' : 'buffer',
      raw: true,
      sheetRows: 10002,
      cellFormula: true,
    });
  } catch {
    throw new BadRequestException(
      'The file could not be read. Save it as CSV or Excel (.xlsx) and try again.',
    );
  }
  if (workbook.SheetNames.length !== 1)
    throw new BadRequestException('Use one worksheet per file.');
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const range = (sheet['!fullref'] || sheet['!ref']) as string | undefined;
  if (range && XLSX.utils.decode_range(range).e.r > 10000) {
    throw new BadRequestException('Import at most 10,000 questions per file.');
  }
  for (const [address, value] of Object.entries(sheet)) {
    const cell = value as XLSX.CellObject;
    if (!address.startsWith('!') && cell?.f)
      throw new BadRequestException('Use plain cell values, not formulas.');
  }
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });
  const headers = rows.shift()?.map((cell) => String(cell).trim()) || [];
  if (
    headers.length < 4 ||
    headers[0] !== 'question_id' ||
    headers[1] !== 'question'
  ) {
    throw new BadRequestException(
      'Columns must be question_id, question, then two or more model:<name/version> columns.',
    );
  }
  const models = headers.slice(2).map((header) => {
    if (
      !header.startsWith('model:') ||
      header.includes('\u0000') ||
      !header.slice(6).trim() ||
      header.length > 206
    ) {
      throw new BadRequestException(
        'Each answer column needs a model:<name/version> header (up to 200 characters).',
      );
    }
    return header.slice(6).trim();
  });
  if (
    new Set(models.map((name) => name.toLowerCase())).size !== models.length
  ) {
    throw new BadRequestException(
      'Model names must be distinct. Include versions when comparing variants.',
    );
  }
  if (!rows.length || rows.length > 10000)
    throw new BadRequestException('Include 1–10,000 question rows.');
  const seen = new Set<string>();
  const questions = rows.map((row, index) => {
    if (
      row.length > headers.length &&
      row.slice(headers.length).some((cell) => cell !== '')
    ) {
      throw new BadRequestException(
        `Row ${index + 2}: unexpected extra cells.`,
      );
    }
    const values = headers.map((_, column) => {
      const value = row[column];
      if (
        (typeof value !== 'string' && typeof value !== 'number') ||
        !String(value).trim()
      ) {
        throw new BadRequestException(
          `Row ${index + 2}: every column needs a value.`,
        );
      }
      const text = String(value);
      if (text.includes('\u0000') || (column === 0 && text.length > 200)) {
        throw new BadRequestException(
          `Row ${index + 2}: a cell is invalid or too long.`,
        );
      }
      return text;
    });
    const question_id = values[0].trim();
    if (!/^[1-9]\d*$/.test(question_id))
      throw new BadRequestException(
        `Row ${index + 2}: question_id must be a positive whole number, such as 1, 2, 3.`,
      );
    if (seen.has(question_id))
      throw new BadRequestException(`Duplicate question_id: ${question_id}.`);
    seen.add(question_id);
    return { question_id, question: values[1], values: values.slice(2) };
  });
  return { models, questions };
}
