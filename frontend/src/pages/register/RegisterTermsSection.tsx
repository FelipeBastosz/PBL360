import { TermLoadError, TermsAndPrivacyContent } from '@/components/layout/TermsAndPrivacyContent';
import { LegalDocumentModal } from '@/components/ui/LegalDocumentModal';
import type { CurrentCommitmentTerm } from '@/services/commitmentTerms.service';

type TermsCheckboxProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  onOpenTerms: () => void;
  currentVersion?: string;
  termError?: string | null;
  onRetryTerm?: () => void;
};

function TermsNotice({ message }: { message?: string }) {
  return (
    <div className="rounded-xl border border-danger/30 bg-danger-soft p-2.5 text-left text-xs text-danger animate-shake">
      <span className="font-semibold">Aviso:</span>{' '}
      {message ??
        'O cadastro só pode ser realizado se você marcar que leu e concorda com os Termos de Uso e Política de Privacidade.'}
    </div>
  );
}

export function TermsCheckbox({
  checked,
  onChange,
  error,
  onOpenTerms,
  currentVersion,
  termError,
  onRetryTerm,
}: TermsCheckboxProps) {
  return (
    <div className="flex flex-col gap-2 text-left">
      {termError ? <TermLoadError message={termError} onRetry={onRetryTerm} /> : null}
      {error ? <TermsNotice message={error} /> : null}
      <label className="flex cursor-pointer select-none items-start gap-3 text-xs text-muted">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 size-4 cursor-pointer rounded border-border text-brand-accent focus:ring-brand-accent"
        />
        <span>
          Eu li e concordo com os{' '}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onOpenTerms();
            }}
            className="font-semibold text-brand-accent underline underline-offset-2 hover:text-brand-accent"
          >
            Termos de Uso e Política de Privacidade
          </button>
          {currentVersion ? ` (v${currentVersion})` : ''}.
        </span>
      </label>
    </div>
  );
}

type RegisterTermsModalProps = {
  legalDoc: string | null;
  onClose: () => void;
  currentTerm?: CurrentCommitmentTerm | null;
  isTermLoading?: boolean;
  termError?: string | null;
  onRetryTerm?: () => void;
};

export function RegisterTermsModal({
  legalDoc,
  onClose,
  currentTerm,
  isTermLoading,
  termError,
  onRetryTerm,
}: RegisterTermsModalProps) {
  return (
    <LegalDocumentModal
      isOpen={legalDoc !== null}
      title={legalDoc ?? ''}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <TermsAndPrivacyContent
        term={currentTerm ?? null}
        isLoading={isTermLoading}
        error={termError}
        onRetry={onRetryTerm}
        requireLiveTerm
      />
    </LegalDocumentModal>
  );
}
