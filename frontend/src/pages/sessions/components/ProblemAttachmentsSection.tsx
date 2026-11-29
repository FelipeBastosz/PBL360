import { useRef } from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useAuth } from '@/hooks/useAuth';
import { useProblemAttachments } from '@/hooks/useProblemAttachments';
import { useToast } from '@/hooks/useToast';
import type { ProblemAttachment } from '@/types/problem';
import { countLabel } from '@/utils/countLabel';
import { SessionAttachmentRow } from '../SessionAttachmentRow';

type ProblemAttachmentsSectionProps = {
  roomId: string;
  problemId: string;
};

type AttachmentsBodyProps = {
  isLoading: boolean;
  error: string | null;
  attachments: ProblemAttachment[];
  downloadingId: string | null;
  canDelete: (attachment: ProblemAttachment) => boolean;
  onDownload: (attachment: ProblemAttachment) => void;
  onDelete: (attachment: ProblemAttachment) => Promise<void>;
  onRetry: () => void;
};

function AttachmentsError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <Alert tone="error">{error}</Alert>
      <Button
        type="button"
        variant="outline"
        onClick={onRetry}
        className="self-start !h-9 !w-auto px-4 text-sm"
      >
        Tentar novamente
      </Button>
    </div>
  );
}

function AttachmentsBody({
  isLoading,
  error,
  attachments,
  downloadingId,
  canDelete,
  onDownload,
  onDelete,
  onRetry,
}: AttachmentsBodyProps) {
  if (isLoading) {
    return (
      <Spinner
        className="mx-auto size-6 text-brand-accent"
        label="Carregando arquivos do problema"
      />
    );
  }
  if (error) return <AttachmentsError error={error} onRetry={onRetry} />;
  if (attachments.length === 0) {
    return (
      <p className="py-2 text-center text-sm text-muted">
        Nenhum arquivo publicado neste problema.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {attachments.map((attachment) => (
        <SessionAttachmentRow
          key={attachment.id}
          attachment={attachment}
          canDelete={canDelete(attachment)}
          isDownloading={downloadingId === attachment.id}
          onDownload={() => onDownload(attachment)}
          onDelete={() => onDelete(attachment)}
        />
      ))}
    </ul>
  );
}

function UploadProgress({ progress }: { progress: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="progressbar"
        aria-label="Progresso do envio"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="h-2 w-full overflow-hidden rounded-full bg-subtle"
      >
        <div
          className="h-full rounded-full bg-brand-accent transition-[width] duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>
      <span aria-live="polite" className="text-center text-xs text-muted">
        Enviando... {progress}%
      </span>
    </div>
  );
}

function UploadControl({
  isUploading,
  uploadProgress,
  onFile,
}: {
  isUploading: boolean;
  uploadProgress: number | null;
  onFile: (file: File | undefined) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        tabIndex={-1}
        aria-label="Arquivo PDF do problema"
        onChange={(event) => {
          onFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <Button
        type="button"
        onClick={() => inputRef.current?.click()}
        isLoading={isUploading}
        disabled={isUploading}
      >
        <PlusIcon className="size-5" strokeWidth={2.5} aria-hidden />
        Adicionar Arquivo
      </Button>
      {isUploading && <UploadProgress progress={uploadProgress ?? 0} />}
      <p className="text-center text-xs text-muted">Apenas PDF, de até 10 MB.</p>
    </>
  );
}

function useSectionActions(roomId: string, problemId: string) {
  const { notify } = useToast();
  const { user } = useAuth();
  const state = useProblemAttachments(roomId, problemId);
  const report = (error: string | null, success: string) =>
    notify(error ? { tone: 'error', message: error } : { tone: 'success', message: success });

  return {
    ...state,
    canDelete: (attachment: ProblemAttachment) =>
      user?.tipo === 'PROFESSOR' || attachment.enviadoPor.id === user?.id,
    handleFile: async (file: File | undefined) => {
      if (file) report(await state.upload(file), 'Arquivo publicado.');
    },
    handleDownload: async (attachment: ProblemAttachment) => {
      const err = await state.download(attachment);
      if (err) notify({ tone: 'error', message: err });
    },
    handleDelete: async (attachment: ProblemAttachment) =>
      report(await state.remove(attachment), 'Arquivo excluído.'),
  };
}

export function ProblemAttachmentsSection({ roomId, problemId }: ProblemAttachmentsSectionProps) {
  const {
    attachments,
    isLoading,
    error,
    isUploading,
    uploadProgress,
    downloadingId,
    refetch,
    canDelete,
    handleFile,
    handleDownload,
    handleDelete,
  } = useSectionActions(roomId, problemId);

  if (!roomId || !problemId) return null;

  return (
    <section aria-labelledby="problem-attachments-title" className="mt-4 flex flex-col gap-3">
      <header className="flex items-baseline justify-between">
        <h2 id="problem-attachments-title" className="text-lg font-semibold text-brand-accent">
          Arquivos do Problema
        </h2>
        {!isLoading && !error && (
          <span className="text-sm text-muted">
            {countLabel(attachments.length, 'arquivo', 'arquivos')}
          </span>
        )}
      </header>
      <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-elevated p-4 shadow-[0_1px_2px_rgb(0_0_0/0.08)]">
        <AttachmentsBody
          isLoading={isLoading}
          error={error}
          attachments={attachments}
          downloadingId={downloadingId}
          canDelete={canDelete}
          onDownload={(a) => void handleDownload(a)}
          onDelete={handleDelete}
          onRetry={refetch}
        />
        {!error && (
          <UploadControl
            isUploading={isUploading}
            uploadProgress={uploadProgress}
            onFile={(file) => void handleFile(file)}
          />
        )}
      </div>
    </section>
  );
}
