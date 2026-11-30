import { useRef } from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import type { SessionAttachment } from '@/types/session';
import { countLabel } from '@/utils/countLabel';
import { SessionAttachmentRow } from './SessionAttachmentRow';

export type AttachmentSectionCopy = {
  titleId: string;
  title: string;
  singularLabel: string;
  pluralLabel: string;
  emptyMessage: string;
  uploadButtonLabel: string;
  inputAriaLabel: string;
  deleteConfirmText: string;
};

type SessionAttachmentSectionProps = {
  copy: AttachmentSectionCopy;
  attachments: SessionAttachment[];
  isLoading: boolean;
  isUploading: boolean;
  downloadingIds?: ReadonlySet<string>;
  canUpload: boolean;
  canDelete: (attachment: SessionAttachment) => boolean;
  onFile: (file: File | undefined) => void;
  onDownload: (attachment: SessionAttachment) => void;
  onDelete: (attachment: SessionAttachment) => Promise<void>;
};

function AttachmentList({
  attachments,
  emptyMessage,
  deleteConfirmText,
  downloadingIds,
  canDelete,
  onDownload,
  onDelete,
}: {
  attachments: SessionAttachment[];
  emptyMessage: string;
  deleteConfirmText: string;
  downloadingIds?: ReadonlySet<string>;
  canDelete: (attachment: SessionAttachment) => boolean;
  onDownload: (attachment: SessionAttachment) => void;
  onDelete: (attachment: SessionAttachment) => Promise<void>;
}) {
  if (!attachments.length) {
    return <p className="py-2 text-center text-sm text-muted">{emptyMessage}</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {attachments.map((attachment) => (
        <SessionAttachmentRow
          key={attachment.id}
          attachment={attachment}
          canDelete={canDelete(attachment)}
          deleteConfirmText={deleteConfirmText}
          isDownloading={Boolean(downloadingIds?.has(attachment.id))}
          onDownload={() => onDownload(attachment)}
          onDelete={() => onDelete(attachment)}
        />
      ))}
    </ul>
  );
}

function UploadControl({
  buttonLabel,
  inputAriaLabel,
  isUploading,
  onFile,
}: {
  buttonLabel: string;
  inputAriaLabel: string;
  isUploading: boolean;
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
        aria-label={inputAriaLabel}
        onChange={(event) => {
          onFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <Button onClick={() => inputRef.current?.click()} isLoading={isUploading}>
        <PlusIcon className="size-5" strokeWidth={2.5} aria-hidden />
        {buttonLabel}
      </Button>
      <p className="text-center text-xs text-muted">Apenas PDF, de até 10 MB.</p>
    </>
  );
}

export function SessionAttachmentSection({
  copy,
  attachments,
  isLoading,
  isUploading,
  downloadingIds,
  canUpload,
  canDelete,
  onFile,
  onDownload,
  onDelete,
}: SessionAttachmentSectionProps) {
  return (
    <section aria-labelledby={copy.titleId} className="flex min-w-0 flex-col gap-3">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={copy.titleId} className="text-lg font-semibold text-brand-accent">
          {copy.title}
        </h2>
        <span className="text-sm text-muted">
          {countLabel(attachments.length, copy.singularLabel, copy.pluralLabel)}
        </span>
      </header>
      <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-elevated p-4 shadow-[0_1px_2px_rgb(0_0_0/0.08)]">
        {isLoading ? (
          <Spinner className="mx-auto size-6 text-brand-accent" />
        ) : (
          <AttachmentList
            attachments={attachments}
            emptyMessage={copy.emptyMessage}
            deleteConfirmText={copy.deleteConfirmText}
            downloadingIds={downloadingIds}
            canDelete={canDelete}
            onDownload={onDownload}
            onDelete={onDelete}
          />
        )}
        {canUpload && (
          <UploadControl
            buttonLabel={copy.uploadButtonLabel}
            inputAriaLabel={copy.inputAriaLabel}
            isUploading={isUploading}
            onFile={onFile}
          />
        )}
      </div>
    </section>
  );
}
