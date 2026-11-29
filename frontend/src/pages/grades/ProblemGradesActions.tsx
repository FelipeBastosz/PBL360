import { Button } from '@/components/ui/Button';

type ProblemGradesActionsProps = {
  onOpenGeneralModal: () => void;
  isExportingPDF?: boolean;
  isExportingExcel?: boolean;
  onExport?: (formato: 'PDF' | 'XLSX') => void;
};

export function ProblemGradesActions({
  onOpenGeneralModal,
  isExportingPDF = false,
  isExportingExcel = false,
  onExport,
}: ProblemGradesActionsProps) {
  const isAnyExporting = isExportingPDF || isExportingExcel;

  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        variant="outline"
        onClick={onOpenGeneralModal}
        className="h-12 w-full rounded-2xl border-brand-accent bg-elevated font-semibold text-brand-accent hover:bg-brand-soft"
      >
        Feedback geral da turma
      </Button>

      <div className="flex flex-col gap-2.5 pt-1">
        <Button
          type="button"
          isLoading={isExportingPDF}
          disabled={isAnyExporting}
          onClick={() => onExport?.('PDF')}
          className="h-12 w-full rounded-2xl border border-brand-primary-border bg-brand-primary font-semibold text-brand-on-primary shadow-md transition disabled:cursor-not-allowed disabled:opacity-60"
        >
          Exportar em PDF
        </Button>
        <Button
          type="button"
          isLoading={isExportingExcel}
          disabled={isAnyExporting}
          onClick={() => onExport?.('XLSX')}
          className="h-12 w-full rounded-2xl border border-brand-primary-border bg-brand-primary font-semibold text-brand-on-primary shadow-md transition disabled:cursor-not-allowed disabled:opacity-60"
        >
          Exportar em Excel
        </Button>
      </div>
    </div>
  );
}
