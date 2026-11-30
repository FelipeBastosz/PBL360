import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useSessionAttachments } from '@/hooks/useSessionAttachments';
import { useToast } from '@/hooks/useToast';
import { evaluationService } from '@/services/evaluation.service';
import type { SessionAttachment, SessionAttachmentCategory } from '@/types/session';
import { cn } from '@/utils/cn';
import { normalizeSessionRole } from '@/utils/sessionRoles';
import { SessionAttachmentSection, type AttachmentSectionCopy } from './SessionAttachmentSection';

type SessionAttachmentsProps = {
  sessionId: string;
  canUpload?: boolean;
  className?: string;
};

type CategoryMessages = {
  uploaded: string;
  deleted: string;
  downloadFailed: string;
};

const TABLE_REPORT_COPY: AttachmentSectionCopy = {
  titleId: 'session-table-reports-title',
  title: 'Relatório de Mesa',
  singularLabel: 'relatório',
  pluralLabel: 'relatórios',
  emptyMessage: 'Nenhum relatório anexado ainda.',
  uploadButtonLabel: 'Adicionar Relatório',
  inputAriaLabel: 'Relatório de Mesa PDF',
  deleteConfirmText: 'Excluir este relatório?',
};

const SESSION_DOCUMENT_COPY: AttachmentSectionCopy = {
  titleId: 'session-attachments-title',
  title: 'Anexos da Sessão',
  singularLabel: 'arquivo',
  pluralLabel: 'arquivos',
  emptyMessage: 'Nenhum documento anexado ainda.',
  uploadButtonLabel: 'Adicionar Documento',
  inputAriaLabel: 'Documento PDF',
  deleteConfirmText: 'Excluir este documento?',
};

const CATEGORY_MESSAGES: Record<SessionAttachmentCategory, CategoryMessages> = {
  RELATORIO_MESA: {
    uploaded: 'Relatório anexado.',
    deleted: 'Relatório excluído.',
    downloadFailed: 'Não foi possível baixar o relatório.',
  },
  ANEXO_SESSAO: {
    uploaded: 'Documento anexado.',
    deleted: 'Documento excluído.',
    downloadFailed: 'Não foi possível baixar o documento.',
  },
};

function useIsTableSecretary(sessionId: string, isStudent: boolean) {
  const [secretarySessionId, setSecretarySessionId] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId || !isStudent) return;
    let active = true;
    evaluationService
      .getSelfAssessment?.(sessionId)
      ?.then((res) => {
        if (active) {
          setSecretarySessionId(
            normalizeSessionRole(res?.papel) === 'SECRETARIO_MESA' ? sessionId : null,
          );
        }
      })
      ?.catch(() => {
        if (active) setSecretarySessionId(null);
      });
    return () => {
      active = false;
    };
  }, [sessionId, isStudent]);

  return Boolean(sessionId && isStudent && secretarySessionId === sessionId);
}

function useAttachmentActions(sessionId: string) {
  const { notify } = useToast();
  const { user } = useAuth();
  const isTableSecretary = useIsTableSecretary(sessionId, user?.tipo === 'ALUNO');
  const { attachments, isLoading, uploadingCategories, downloadingIds, upload, download, remove } =
    useSessionAttachments(sessionId);
  const report = (error: string | null, success: string) =>
    notify(error ? { tone: 'error', message: error } : { tone: 'success', message: success });

  return {
    attachments,
    isLoading,
    uploadingCategories,
    downloadingIds,
    isTableSecretary,
    canDeleteTableReport: () => isTableSecretary,
    canDeleteDocument: (attachment: SessionAttachment) =>
      user?.tipo === 'PROFESSOR' || attachment.enviadoPor.id === user?.id,
    handleFile: async (file: File | undefined, category: SessionAttachmentCategory) => {
      if (file) report(await upload(file, category), CATEGORY_MESSAGES[category].uploaded);
    },
    handleDownload: (attachment: SessionAttachment, category: SessionAttachmentCategory) =>
      download(attachment).catch(() =>
        notify({ tone: 'error', message: CATEGORY_MESSAGES[category].downloadFailed }),
      ),
    handleDelete: async (attachment: SessionAttachment, category: SessionAttachmentCategory) =>
      report(await remove(attachment), CATEGORY_MESSAGES[category].deleted),
  };
}

export function SessionAttachments({
  sessionId,
  canUpload = false,
  className,
}: SessionAttachmentsProps) {
  const {
    attachments,
    isLoading,
    uploadingCategories,
    downloadingIds,
    isTableSecretary,
    canDeleteTableReport,
    canDeleteDocument,
    handleFile,
    handleDownload,
    handleDelete,
  } = useAttachmentActions(sessionId);

  const tableReports = attachments.filter((item) => item.categoria === 'RELATORIO_MESA');
  const sessionDocuments = attachments.filter((item) => item.categoria !== 'RELATORIO_MESA');
  const canUploadTableReport =
    canUpload && !isLoading && isTableSecretary && tableReports.length === 0;

  return (
    <div className={cn('flex min-w-0 flex-col gap-4', className)}>
      <SessionAttachmentSection
        copy={TABLE_REPORT_COPY}
        attachments={tableReports}
        isLoading={isLoading}
        isUploading={uploadingCategories.RELATORIO_MESA}
        downloadingIds={downloadingIds}
        canUpload={canUploadTableReport}
        canDelete={canDeleteTableReport}
        onFile={(file) => void handleFile(file, 'RELATORIO_MESA')}
        onDownload={(item) => void handleDownload(item, 'RELATORIO_MESA')}
        onDelete={(item) => handleDelete(item, 'RELATORIO_MESA')}
      />
      <SessionAttachmentSection
        copy={SESSION_DOCUMENT_COPY}
        attachments={sessionDocuments}
        isLoading={isLoading}
        isUploading={uploadingCategories.ANEXO_SESSAO}
        downloadingIds={downloadingIds}
        canUpload={canUpload}
        canDelete={canDeleteDocument}
        onFile={(file) => void handleFile(file, 'ANEXO_SESSAO')}
        onDownload={(item) => void handleDownload(item, 'ANEXO_SESSAO')}
        onDelete={(item) => handleDelete(item, 'ANEXO_SESSAO')}
      />
    </div>
  );
}
