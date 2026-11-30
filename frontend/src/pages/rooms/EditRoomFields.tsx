import { useState } from 'react';
import { CheckIcon, DocumentDuplicateIcon } from '@heroicons/react/24/outline';
import { TextField } from '@/components/ui/TextField';
import type { useForm } from '@/hooks/useForm';
import type { Room } from '@/types/room';
import type { EditRoomFormValues } from '@/utils/editRoomForm';
import { buildRoomInviteUrl } from '@/utils/urlBuilder';

function CopyField({
  label,
  value,
  displayValue,
}: {
  label: string;
  value: string;
  displayValue?: string;
}) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <TextField
      label={label}
      value={displayValue ?? value}
      onChange={() => {}}
      disabled
      endAdornment={
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copiar ${label}`}
          className="rounded-md p-1.5 text-brand-accent hover:bg-subtle"
        >
          {copied ? (
            <CheckIcon className="size-5 text-success" />
          ) : (
            <DocumentDuplicateIcon className="size-5" />
          )}
        </button>
      }
    />
  );
}

function RoomInviteFields({ roomCode }: { roomCode: string }) {
  const inviteUrl = buildRoomInviteUrl(roomCode);
  const displayUrl = inviteUrl.replace(/^https?:\/\//, '');

  return (
    <>
      <div className="my-1 h-px w-full bg-subtle" />
      <CopyField label="Código de Acesso" value={roomCode} />
      <CopyField label="Link de Convite" value={inviteUrl} displayValue={displayUrl} />
    </>
  );
}

export function EditRoomFields({
  room,
  disciplina,
  form,
}: {
  room: Room;
  disciplina: string;
  form: ReturnType<typeof useForm<EditRoomFormValues>>;
}) {
  return (
    <div className="flex flex-col gap-5">
      <TextField
        label="Código da Disciplina"
        value={room.codigoDisciplina}
        disabled
        onChange={() => {}}
      />
      <TextField label="Nome da Disciplina" value={disciplina} disabled onChange={() => {}} />
      <TextField
        label="Turma"
        placeholder="ex.: TP01"
        value={form.values.turma}
        onChange={(v) => form.setValue('turma', v)}
        error={form.errors.turma}
      />
      <TextField
        label="Semestre"
        placeholder="ex.: 2026.2"
        value={form.values.semestre}
        onChange={(v) => form.setValue('semestre', v)}
        error={form.errors.semestre}
      />
      <RoomInviteFields roomCode={room.codigoSala} />
    </div>
  );
}
