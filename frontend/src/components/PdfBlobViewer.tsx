import React, { useEffect, useState } from 'react';
import { ExternalLink, Download, FileText } from 'lucide-react';

interface PdfBlobViewerProps {
  src: string;
  title?: string;
  fileName?: string;
  className?: string;
}

export function useResolvedBlobUrl(src: string): { url: string; isBlob: boolean } {
  const [blobUrl, setBlobUrl] = useState<string>('');

  useEffect(() => {
    if (!src || !src.startsWith('data:')) {
      setBlobUrl('');
      return;
    }

    let revoked = false;
    let objectUrl = '';

    try {
      const match = /^data:([^;]+);base64,(.+)$/s.exec(src.trim());
      if (match) {
        const mime = match[1] || 'application/pdf';
        const base64 = match[2];
        const byteChars = atob(base64);
        const byteNumbers = new Uint8Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) {
          byteNumbers[i] = byteChars.charCodeAt(i);
        }
        const blob = new Blob([byteNumbers], { type: mime });
        objectUrl = URL.createObjectURL(blob);
        if (!revoked) {
          setBlobUrl(objectUrl);
        }
      }
    } catch {
      setBlobUrl('');
    }

    return () => {
      revoked = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [src]);

  if (src && src.startsWith('data:') && blobUrl) {
    return { url: blobUrl, isBlob: true };
  }
  return { url: src, isBlob: false };
}

export const PdfBlobViewer: React.FC<PdfBlobViewerProps> = ({
  src,
  title = 'PDF Document',
  fileName = 'document.pdf',
  className = 'w-full h-[75vh] rounded-md border border-slate-200 bg-white',
}) => {
  const { url } = useResolvedBlobUrl(src);

  if (!url) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-slate-500 text-xs gap-2">
        <FileText className="w-8 h-8 text-slate-400" />
        <span>Unable to preview this PDF.</span>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col gap-2">
      <iframe
        src={url}
        title={title}
        className={className}
      />
      <div className="flex items-center justify-end gap-2 text-[11px]">
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-medium"
        >
          <ExternalLink className="w-3 h-3" />
          <span>Open in New Tab</span>
        </a>
        <a
          href={url}
          download={fileName}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 text-white hover:bg-slate-800 font-medium"
        >
          <Download className="w-3 h-3" />
          <span>Download PDF</span>
        </a>
      </div>
    </div>
  );
};
