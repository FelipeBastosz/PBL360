import { useRef, useState } from 'react';
import { ChevronDownIcon, PaperClipIcon, PlusIcon } from '@heroicons/react/24/outline';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { CARD_CLASS } from '@/components/ui/cardStyles';
import { Spinner } from '@/components/ui/Spinner';
import { useAuth } from '@/hooks/useAuth';
import { useProblemAttachments } from '@/hooks/useProblemAttachments';
import { useToast } from '@/hooks/useToast';
import type { ProblemAttachment } from '@/types/problem';
import { cn } from '@/utils/cn';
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
    <ul className="flex max-h-72 flex-col gap-3 overflow-y-auto pr-1">
      {attachments.map((attachment) => (
        <SessionAttachmentRow
          key={attachment.id}
          attachment={attachment}
          canDelete={canDelete(attachment)}
          isDownloading={downloadingId === attachment.id}
          showSize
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

function AccordionTrigger({
  isOpen,
  summary,
  onToggle,
}: {
  isOpen: boolean;
  summary: string;
  onToggle: () => void;
}) {
  return (
    <h2 id="problem-attachments-title" className="m-0">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls="problem-attachments-panel"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-subtle/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-accent"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-accent">
            <PaperClipIcon className="size-5" aria-hidden />
          </span>
          <span className="truncate text-base font-bold text-ink">Arquivos do Problema</span>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-sm text-muted">
          <span>{summary}</span>
          <ChevronDownIcon
            className={cn('size-5 transition-transform duration-200', isOpen && 'rotate-180')}
            aria-hidden
          />
        </span>
      </button>
    </h2>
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
  const [isOpen, setIsOpen] = useState(false);
  const actions = useSectionActions(roomId, problemId);

  if (!roomId || !problemId) return null;

  const summary = actions.isLoading
    ? 'Carregando...'
    : actions.error
      ? 'Erro ao carregar'
      : countLabel(actions.attachments.length, 'arquivo', 'arquivos');

  return (
    <section aria-labelledby="problem-attachments-title" className={CARD_CLASS}>
      <AccordionTrigger
        isOpen={isOpen}
        summary={summary}
        onToggle={() => setIsOpen((open) => !open)}
      />
      <div
        id="problem-attachments-panel"
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
          isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          {isOpen && (
            <div className="flex animate-fade-up flex-col gap-3 border-t border-border-subtle p-4 [animation-duration:180ms]">
              <AttachmentsBody
                isLoading={actions.isLoading}
                error={actions.error}
                attachments={actions.attachments}
                downloadingId={actions.downloadingId}
                canDelete={actions.canDelete}
                onDownload={(a) => void actions.handleDownload(a)}
                onDelete={actions.handleDelete}
                onRetry={actions.refetch}
              />
              {!actions.error && (
                <UploadControl
                  isUploading={actions.isUploading}
                  uploadProgress={actions.uploadProgress}
                  onFile={(file) => void actions.handleFile(file)}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
