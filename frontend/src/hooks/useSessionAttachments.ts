import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { toApiError } from '@/services/apiError';
import { sessionService } from '@/services/session.service';
import type { SessionAttachment, SessionAttachmentCategory } from '@/types/session';

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export function validateAttachment(file: File): string | null {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf) return 'Envie um arquivo PDF.';
  if (file.size > MAX_ATTACHMENT_BYTES) return 'O arquivo deve ter no máximo 10 MB.';
  return null;
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: fileName });
  link.click();
  URL.revokeObjectURL(url);
}

function useAttachmentList(sessionId: string) {
  const [attachments, setAttachments] = useState<SessionAttachment[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    sessionService
      .listAttachments(sessionId)
      .then(setAttachments)
      .catch(() => setAttachments([]))
      .finally(() => setIsLoading(false));
  }, [sessionId]);

  return { attachments, setAttachments, isLoading };
}

const INITIAL_UPLOADING: Record<SessionAttachmentCategory, boolean> = {
  RELATORIO_MESA: false,
  ANEXO_SESSAO: false,
};

function toggleSetId(
  current: ReadonlySet<string>,
  id: string,
  active: boolean,
): ReadonlySet<string> {
  const next = new Set(current);
  if (active) next.add(id);
  else next.delete(id);
  return next;
}

function useAttachmentUpload(
  sessionId: string,
  setAttachments: Dispatch<SetStateAction<SessionAttachment[]>>,
) {
  const [uploadingCategories, setUploadingCategories] =
    useState<Record<SessionAttachmentCategory, boolean>>(INITIAL_UPLOADING);

  const upload = useCallback(
    async (
      file: File,
      category: SessionAttachmentCategory = 'ANEXO_SESSAO',
    ): Promise<string | null> => {
      const invalid = validateAttachment(file);
      if (invalid) return invalid;
      setUploadingCategories((current) => ({ ...current, [category]: true }));
      try {
        const saved = await sessionService.uploadAttachment(sessionId, file, category);
        setAttachments((current) => [saved, ...current]);
        return null;
      } catch (caught) {
        return toApiError(caught).message;
      } finally {
        setUploadingCategories((current) => ({ ...current, [category]: false }));
      }
    },
    [sessionId, setAttachments],
  );

  return { uploadingCategories, upload };
}

export function useSessionAttachments(sessionId: string) {
  const { attachments, setAttachments, isLoading } = useAttachmentList(sessionId);
  const { uploadingCategories, upload } = useAttachmentUpload(sessionId, setAttachments);
  const [downloadingIds, setDownloadingIds] = useState<ReadonlySet<string>>(() => new Set());

  const download = useCallback(
    async (attachment: SessionAttachment) => {
      setDownloadingIds((current) => toggleSetId(current, attachment.id, true));
      try {
        saveBlob(
          await sessionService.downloadAttachment(sessionId, attachment.id),
          attachment.nomeArquivo,
        );
      } finally {
        setDownloadingIds((current) => toggleSetId(current, attachment.id, false));
      }
    },
    [sessionId],
  );

  const remove = useCallback(
    async (attachment: SessionAttachment): Promise<string | null> => {
      try {
        await sessionService.deleteAttachment(sessionId, attachment.id);
        setAttachments((current) => current.filter((item) => item.id !== attachment.id));
        return null;
      } catch (caught) {
        return toApiError(caught).message;
      }
    },
    [sessionId, setAttachments],
  );

  return { attachments, isLoading, uploadingCategories, downloadingIds, upload, download, remove };
}
