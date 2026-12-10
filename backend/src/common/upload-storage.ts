import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

const MIME_EXT_MAP: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function sanitizeBaseName(name?: string): string {
  if (!name) return 'document';
  const base = path.basename(name, path.extname(name));
  const cleaned = base.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 60) || 'document';
}

/**
 * If `fileKey` is a base64 data URL (e.g. `data:application/pdf;base64,...`),
 * writes the decoded bytes under `<backend>/uploads/<subfolder>/` and returns
 * the public API path `/api/v1/uploads/<subfolder>/<filename>`.
 * Otherwise returns `fileKey` unchanged.
 */
export function saveUploadIfDataUrl(
  fileKey: string | null | undefined,
  subfolder: string,
  originalName?: string
): string | null | undefined {
  if (!fileKey || typeof fileKey !== 'string') return fileKey;

  const trimmed = fileKey.trim();
  if (!trimmed.startsWith('data:')) {
    return trimmed;
  }

  const match = /^data:([^;]+);base64,(.+)$/s.exec(trimmed);
  if (!match) {
    return trimmed;
  }

  const mimeType = match[1].toLowerCase();
  const base64Data = match[2];
  const buffer = Buffer.from(base64Data, 'base64');

  const safeSubfolder = subfolder.replace(/[^a-zA-Z0-9_-]+/g, '-');
  const targetDir = path.join(UPLOADS_DIR, safeSubfolder);
  fs.mkdirSync(targetDir, { recursive: true });

  const extFromName = originalName ? path.extname(originalName).toLowerCase() : '';
  const ext = MIME_EXT_MAP[mimeType] || (extFromName && extFromName.length <= 6 ? extFromName : '.bin');
  const uniqueId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const fileName = `${uniqueId}-${sanitizeBaseName(originalName)}${ext}`;
  const fullPath = path.join(targetDir, fileName);

  fs.writeFileSync(fullPath, buffer);
  return `/api/v1/uploads/${safeSubfolder}/${fileName}`;
}

/**
 * Deletes a previously stored local upload when replaced/re-uploaded.
 */
export function deleteLocalUploadIfExists(fileKey: string | null | undefined): void {
  if (!fileKey || typeof fileKey !== 'string') return;
  const prefixApi = '/api/v1/uploads/';
  const prefixRaw = '/uploads/';

  let relPath: string | null = null;
  if (fileKey.startsWith(prefixApi)) {
    relPath = fileKey.slice(prefixApi.length);
  } else if (fileKey.startsWith(prefixRaw)) {
    relPath = fileKey.slice(prefixRaw.length);
  }
  if (!relPath) return;

  const resolved = path.resolve(UPLOADS_DIR, relPath);
  if (!resolved.startsWith(UPLOADS_DIR)) return;

  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Best-effort cleanup
  }
}
