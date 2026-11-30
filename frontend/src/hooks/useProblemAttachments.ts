import { useCallback, useEffect, useRef, useState } from 'react';
import { toApiError } from '@/services/apiError';
import { problemService } from '@/services/problem.service';
import type { ProblemAttachment } from '@/types/problem';
import { parseBlobError, triggerBlobDownload } from '@/utils/download';
import { validateAttachment } from './useSessionAttachments';

type AttachmentListState = {
  key: string;
  attachments: ProblemAttachment[];
  error: string | null;
};

const INITIAL_STATE: AttachmentListState = {
  key: '',
  attachments: [],
  error: null,
};

function useAttachmentListLoader(roomId: string, problemId: string) {
  const requestKey = roomId && problemId ? `${roomId}:${problemId}` : '';
  const [state, setState] = useState<AttachmentListState>(INITIAL_STATE);
  const requestIdRef = useRef(0);

  const fetchList = useCallback(() => {
    if (!requestKey) return;
    const requestId = ++requestIdRef.current;
    problemService
      .listAttachments(roomId, problemId)
      .then((attachments) => {
        if (requestId === requestIdRef.current) {
          setState({ key: requestKey, attachments, error: null });
        }
      })
      .catch((caught) => {
        if (requestId !== requestIdRef.current) return;
        setState({ key: requestKey, attachments: [], error: toApiError(caught).message });
      });
  }, [roomId, problemId, requestKey]);

  useEffect(() => {
    fetchList();
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchList]);

  const refetch = useCallback(() => {
    if (!requestKey) return;
    setState(INITIAL_STATE);
    fetchList();
  }, [requestKey, fetchList]);

  const isCurrent = Boolean(requestKey) && state.key === requestKey;

  return {
    requestKey,
    attachments: isCurrent ? state.attachments : [],
    isLoading: Boolean(requestKey) && !isCurrent,
    error: isCurrent ? state.error : null,
    setState,
    refetch,
  };
}

function useAttachmentUpload(
  roomId: string,
  problemId: string,
  requestKey: string,
  setState: React.Dispatch<React.SetStateAction<AttachmentListState>>,
) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const upload = useCallback(
    async (file: File): Promise<string | null> => {
      const invalid = validateAttachment(file);
      if (invalid) return invalid;
      setIsUploading(true);
      setUploadProgress(0);
      try {
        const saved = await problemService.uploadAttachment(
          roomId,
          problemId,
          file,
          setUploadProgress,
        );
        setState((current) => ({
          key: requestKey,
          attachments: [saved, ...current.attachments],
          error: null,
        }));
        return null;
      } catch (caught) {
        return toApiError(caught).message;
      } finally {
        setIsUploading(false);
        setUploadProgress(null);
      }
    },
    [roomId, problemId, requestKey, setState],
  );

  return { isUploading, uploadProgress, upload };
}

function useAttachmentDownload(roomId: string, problemId: string) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const downloadingRef = useRef<string | null>(null);

  const download = useCallback(
    async (attachment: ProblemAttachment): Promise<string | null> => {
      if (downloadingRef.current !== null) return null;
      downloadingRef.current = attachment.id;
      setDownloadingId(attachment.id);
      try {
        const blob = await problemService.downloadAttachment(roomId, problemId, attachment.id);
        triggerBlobDownload(blob, attachment.nomeArquivo);
        return null;
      } catch (caught) {
        return (await parseBlobError(caught)) || 'Não foi possível baixar o arquivo.';
      } finally {
        downloadingRef.current = null;
        setDownloadingId(null);
      }
    },
    [roomId, problemId],
  );

  return { downloadingId, download };
}

export function useProblemAttachments(roomId: string, problemId: string) {
  const { requestKey, attachments, isLoading, error, setState, refetch } = useAttachmentListLoader(
    roomId,
    problemId,
  );
  const { isUploading, uploadProgress, upload } = useAttachmentUpload(
    roomId,
    problemId,
    requestKey,
    setState,
  );
  const { downloadingId, download } = useAttachmentDownload(roomId, problemId);

  const remove = useCallback(
    async (attachment: ProblemAttachment): Promise<string | null> => {
      try {
        await problemService.deleteAttachment(roomId, problemId, attachment.id);
        setState((current) => ({
          ...current,
          attachments: current.attachments.filter((item) => item.id !== attachment.id),
        }));
        return null;
      } catch (caught) {
        return toApiError(caught).message;
      }
    },
    [roomId, problemId, setState],
  );

  return {
    attachments,
    isLoading,
    error,
    isUploading,
    uploadProgress,
    downloadingId,
    refetch,
    upload,
    download,
    remove,
  };
}
