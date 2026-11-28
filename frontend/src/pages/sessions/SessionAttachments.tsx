import { useAuth } from '@/hooks/useAuth';
import { useSessionAttachments } from '@/hooks/useSessionAttachments';
import { useToast } from '@/hooks/useToast';
import type { SessionAttachment, SessionAttachmentCategory } from '@/types/session';
import { SessionAttachmentSection, type AttachmentSectionCopy } from './SessionAttachmentSection';

type SessionAttachmentsProps = {
  sessionId: string;
  canUpload?: boolean;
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

function useAttachmentActions(sessionId: string) {
  const { notify } = useToast();
  const { user } = useAuth();
  const { attachments, isLoading, uploadingCategory, upload, download, remove } =
    useSessionAttachments(sessionId);
  const report = (error: string | null, success: string) =>
    notify(error ? { tone: 'error', message: error } : { tone: 'success', message: success });

  return {
    attachments,
    isLoading,
    uploadingCategory,
    canDelete: (attachment: SessionAttachment) =>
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

export function SessionAttachments({ sessionId, canUpload = false }: SessionAttachmentsProps) {
  const {
    attachments,
    isLoading,
    uploadingCategory,
    canDelete,
    handleFile,
    handleDownload,
    handleDelete,
  } = useAttachmentActions(sessionId);

  const tableReports = attachments.filter((item) => item.categoria === 'RELATORIO_MESA');
  const sessionDocuments = attachments.filter((item) => item.categoria !== 'RELATORIO_MESA');

  return (
    <div className="flex flex-col gap-4">
      <SessionAttachmentSection
        copy={TABLE_REPORT_COPY}
        attachments={tableReports}
        isLoading={isLoading}
        isUploading={uploadingCategory === 'RELATORIO_MESA'}
        canUpload={canUpload}
        canDelete={canDelete}
        onFile={(file) => void handleFile(file, 'RELATORIO_MESA')}
        onDownload={(item) => void handleDownload(item, 'RELATORIO_MESA')}
        onDelete={(item) => handleDelete(item, 'RELATORIO_MESA')}
      />
      <SessionAttachmentSection
        copy={SESSION_DOCUMENT_COPY}
        attachments={sessionDocuments}
        isLoading={isLoading}
        isUploading={uploadingCategory === 'ANEXO_SESSAO'}
        canUpload={canUpload}
        canDelete={canDelete}
        onFile={(file) => void handleFile(file, 'ANEXO_SESSAO')}
        onDownload={(item) => void handleDownload(item, 'ANEXO_SESSAO')}
        onDelete={(item) => handleDelete(item, 'ANEXO_SESSAO')}
      />
    </div>
  );
}
