export const MAX_PDF_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const PDF_ATTACHMENT_MIME_TYPE = 'application/pdf';

const PDF_SIGNATURE = Buffer.from('%PDF-', 'latin1');
const MAX_FILE_NAME = 255;

export const hasPdfSignature = (content: Buffer): boolean =>
  content.subarray(0, PDF_SIGNATURE.length).equals(PDF_SIGNATURE);

export function normalizePdfFileName(raw: string | undefined): string {
  const base = (raw ?? '').split(/[\\/]/).pop() ?? '';
  const printable = [...base].filter(
    (char) => char.charCodeAt(0) > 31 && char.charCodeAt(0) !== 127,
  );
  const cleaned = printable.join('').replace(/"/g, '').replace(/\s+/g, ' ').trim();
  const stem = (cleaned.replace(/\.pdf$/i, '') || 'documento').slice(0, MAX_FILE_NAME - 4);
  return `${stem}.pdf`;
}
