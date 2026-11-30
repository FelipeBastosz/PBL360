import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

export type ReportExportFormat = 'PDF' | 'XLSX';

type ReportExportActionsProps = {
  onExport?: (format: ReportExportFormat) => void;
  isExportingPDF?: boolean;
  isExportingExcel?: boolean;
  className?: string;
};

export function ReportExportActions({
  onExport,
  isExportingPDF = false,
  isExportingExcel = false,
  className,
}: ReportExportActionsProps) {
  const isAnyExporting = isExportingPDF || isExportingExcel;

  return (
    <div className={cn('flex flex-col gap-3 sm:grid sm:grid-cols-2 sm:gap-4', className)}>
      <Button
        type="button"
        variant="primary"
        isLoading={isExportingPDF}
        disabled={isAnyExporting}
        onClick={() => onExport?.('PDF')}
      >
        Exportar em PDF
      </Button>
      <Button
        type="button"
        variant="primary"
        isLoading={isExportingExcel}
        disabled={isAnyExporting}
        onClick={() => onExport?.('XLSX')}
      >
        Exportar em Excel
      </Button>
    </div>
  );
}
