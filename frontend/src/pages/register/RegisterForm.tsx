import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { LEGAL_TERMS_AND_PRIVACY_TITLE } from '@/content/legal';
import type { FieldErrors } from '@/hooks/useForm';
import type { CurrentCommitmentTerm } from '@/services/commitmentTerms.service';
import type { RegisterFormValues } from '@/utils/authForms';
import { RegisterFields } from './RegisterFields';
import { RegisterTermsModal, TermsCheckbox } from './RegisterTermsSection';

type RegisterFormProps = {
  values: RegisterFormValues;
  errors: FieldErrors<RegisterFormValues>;
  onChange: <K extends keyof RegisterFormValues>(field: K, value: RegisterFormValues[K]) => void;
  onSubmit: () => void;
  isLoading: boolean;
  errorMessages?: string[];
  currentTerm?: CurrentCommitmentTerm | null;
  isTermLoading?: boolean;
  termError?: string | null;
  onRetryTerm?: () => void;
};

export function RegisterForm(props: RegisterFormProps) {
  const [legalDoc, setLegalDoc] = useState<string | null>(null);
  const submitDisabled =
    Boolean(props.isTermLoading) || !props.currentTerm || Boolean(props.termError);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    props.onSubmit();
  }

  return (
    <>
      <form noValidate onSubmit={handleSubmit} className="stagger-in flex flex-col gap-5">
        <RegisterFields
          values={props.values}
          errors={props.errors}
          onChange={props.onChange}
          errorMessages={props.errorMessages}
        />
        <TermsCheckbox
          checked={props.values.termosAceitos}
          onChange={(checked) => props.onChange('termosAceitos', checked)}
          error={props.errors.termosAceitos}
          onOpenTerms={() => setLegalDoc(LEGAL_TERMS_AND_PRIVACY_TITLE)}
          termError={props.termError}
          onRetryTerm={props.onRetryTerm}
        />
        <div className="mt-2 flex w-full flex-col gap-3 sm:mx-auto sm:max-w-sm">
          <Button type="submit" isLoading={props.isLoading} disabled={submitDisabled}>
            Criar conta
          </Button>
        </div>
      </form>
      <RegisterTermsModal
        legalDoc={legalDoc}
        onClose={() => setLegalDoc(null)}
        currentTerm={props.currentTerm}
        isTermLoading={props.isTermLoading}
        termError={props.termError}
        onRetryTerm={props.onRetryTerm}
      />
    </>
  );
}

export default RegisterForm;
