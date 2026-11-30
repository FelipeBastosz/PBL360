import { type FormEvent, useState } from 'react';
import { CheckCircleIcon } from '@heroicons/react/24/outline';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import type { ProblemDelivery } from '@/types/problem';
import { validateDeliveryUrl } from '@/utils/problemDelivery';
import { DeliveryInfo } from './DeliveryInfo';

type StudentDeliveryPanelProps = {
  delivery: ProblemDelivery | null;
  isSubmitting: boolean;
  submitError: string | null;
  onSubmit: (url: string) => Promise<boolean>;
  onClearSubmitError: () => void;
};

function CurrentDelivery({ delivery }: { delivery: ProblemDelivery | null }) {
  if (!delivery) {
    return (
      <p className="text-sm text-muted">
        <span className="font-semibold text-ink">Pendente.</span> Você ainda não enviou o link da
        sua entrega.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1.5 rounded-xl bg-subtle/60 p-3">
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-success">
        <CheckCircleIcon className="size-5" aria-hidden />
        Entregue
      </span>
      <DeliveryInfo delivery={delivery} />
    </div>
  );
}

export function StudentDeliveryPanel({
  delivery,
  isSubmitting,
  submitError,
  onSubmit,
  onClearSubmitError,
}: StudentDeliveryPanelProps) {
  const [url, setUrl] = useState('');
  const [fieldError, setFieldError] = useState<string>();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const invalid = validateDeliveryUrl(url);
    setFieldError(invalid);
    if (invalid || isSubmitting) return;
    if (await onSubmit(url)) setUrl('');
  }

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3">
      <CurrentDelivery delivery={delivery} />
      <TextField
        label={delivery ? 'Novo link da entrega' : 'Link da entrega'}
        type="url"
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="https://drive.google.com/..."
        value={url}
        onChange={(value) => {
          setUrl(value);
          setFieldError(undefined);
          onClearSubmitError();
        }}
        error={fieldError}
        hint="Link HTTPS, como uma pasta do Google Drive ou um repositório do GitHub. Libere o acesso para o professor."
        disabled={isSubmitting}
      />
      {submitError && <Alert tone="error">{submitError}</Alert>}
      <Button type="submit" isLoading={isSubmitting} disabled={isSubmitting}>
        {delivery ? 'Atualizar meu link' : 'Enviar meu link'}
      </Button>
      <p className="text-center text-xs text-muted">
        A entrega é individual: enviar ou trocar o seu link não altera a entrega dos colegas.
      </p>
    </form>
  );
}
