import mammoth from 'mammoth';
import ExcelJS from 'exceljs';
import { validateUploadFile, formatBytes } from '../src/utils/bharatai-logic.ts';

export interface AnalyzedAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: 'image' | 'pdf' | 'text' | 'docx' | 'xlsx';
  processingStatus: 'ready' | 'failed';
  extractedText?: string;
  extractedPreview: string;
  inlineBase64?: string;
  error?: string;
}

const MAX_EXTRACTED_CHARS = 28000;
const MAX_PREVIEW_CHARS = 1200;

export async function analyzeUploadedFile(
  file: Express.Multer.File,
  id: string
): Promise<AnalyzedAttachment> {
  const validation = validateUploadFile(file.originalname, file.mimetype, file.size);
  if (!validation.valid || !validation.category) {
    return {
      id,
      fileName: file.originalname,
      mimeType: file.mimetype || 'application/octet-stream',
      sizeBytes: file.size,
      category: 'text',
      processingStatus: 'failed',
      extractedPreview: '',
      error: validation.error || 'Unsupported file.',
    };
  }

  const category = validation.category;

  try {
    if (category === 'image') {
      const normalizedMime =
        file.mimetype && file.mimetype.startsWith('image/')
          ? file.mimetype
          : file.originalname.toLowerCase().endsWith('.png')
          ? 'image/png'
          : file.originalname.toLowerCase().endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';

      return {
        id,
        fileName: file.originalname,
        mimeType: normalizedMime,
        sizeBytes: file.size,
        category: 'image',
        processingStatus: 'ready',
        extractedPreview: `Image attached (${formatBytes(file.size)})`,
        inlineBase64: file.buffer.toString('base64'),
      };
    }

    if (category === 'pdf') {
      return {
        id,
        fileName: file.originalname,
        mimeType: 'application/pdf',
        sizeBytes: file.size,
        category: 'pdf',
        processingStatus: 'ready',
        extractedPreview: `PDF document attached (${formatBytes(file.size)}) for full visual & text analysis.`,
        inlineBase64: file.buffer.toString('base64'),
      };
    }

    if (category === 'docx') {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      const rawText = (result.value || '').trim();
      if (!rawText) {
        return {
          id,
          fileName: file.originalname,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          category: 'docx',
          processingStatus: 'failed',
          extractedPreview: '',
          error: `No readable text could be extracted from "${file.originalname}".`,
        };
      }
      const bounded = rawText.slice(0, MAX_EXTRACTED_CHARS);
      return {
        id,
        fileName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        category: 'docx',
        processingStatus: 'ready',
        extractedText: bounded,
        extractedPreview: bounded.slice(0, MAX_PREVIEW_CHARS),
      };
    }

    if (category === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(file.buffer as unknown as ArrayBuffer);
      const sheetLines: string[] = [];
      let totalChars = 0;

      workbook.eachSheet((worksheet) => {
        if (totalChars >= MAX_EXTRACTED_CHARS) return;
        sheetLines.push(`## Sheet: ${worksheet.name}`);
        let rowCount = 0;
        worksheet.eachRow((row) => {
          if (rowCount >= 250 || totalChars >= MAX_EXTRACTED_CHARS) return;
          const values = Array.isArray(row.values)
            ? row.values
                .slice(1)
                .map((cell) => {
                  if (cell === null || cell === undefined) return '';
                  if (typeof cell === 'object' && 'text' in cell) {
                    return String((cell as { text: unknown }).text ?? '');
                  }
                  if (typeof cell === 'object' && 'result' in cell) {
                    return String((cell as { result: unknown }).result ?? '');
                  }
                  return String(cell);
                })
                .join(' | ')
            : '';
          if (values.trim()) {
            sheetLines.push(values);
            totalChars += values.length + 1;
            rowCount++;
          }
        });
      });

      const extracted = sheetLines.join('\n').trim().slice(0, MAX_EXTRACTED_CHARS);
      if (!extracted) {
        return {
          id,
          fileName: file.originalname,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          category: 'xlsx',
          processingStatus: 'failed',
          extractedPreview: '',
          error: `Spreadsheet "${file.originalname}" contained no readable cell data.`,
        };
      }

      return {
        id,
        fileName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        category: 'xlsx',
        processingStatus: 'ready',
        extractedText: extracted,
        extractedPreview: extracted.slice(0, MAX_PREVIEW_CHARS),
      };
    }

    // Plain text / CSV
    const textContent = file.buffer.toString('utf-8').trim();
    if (!textContent) {
      return {
        id,
        fileName: file.originalname,
        mimeType: file.mimetype || 'text/plain',
        sizeBytes: file.size,
        category: 'text',
        processingStatus: 'failed',
        extractedPreview: '',
        error: `"${file.originalname}" contains no readable text.`,
      };
    }

    const bounded = textContent.slice(0, MAX_EXTRACTED_CHARS);
    return {
      id,
      fileName: file.originalname,
      mimeType: file.mimetype || 'text/plain',
      sizeBytes: file.size,
      category: 'text',
      processingStatus: 'ready',
      extractedText: bounded,
      extractedPreview: bounded.slice(0, MAX_PREVIEW_CHARS),
    };
  } catch (error) {
    console.error(`File extraction failed for ${file.originalname}:`, error);
    return {
      id,
      fileName: file.originalname,
      mimeType: file.mimetype || 'application/octet-stream',
      sizeBytes: file.size,
      category,
      processingStatus: 'failed',
      extractedPreview: '',
      error: `Failed to parse "${file.originalname}". The file may be corrupted, encrypted, or malformed.`,
    };
  }
}
