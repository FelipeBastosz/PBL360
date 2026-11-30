import { useState, useEffect, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FlowShell } from '@/components/layout/FlowShell';
import { UserMenuButton } from '@/components/layout/UserMenu';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { useAuth } from '@/hooks/useAuth';
import { useForm } from '@/hooks/useForm';
import { useToast } from '@/hooks/useToast';
import { ROUTES } from '@/routes/paths';
import { roomService } from '@/services/room.service';
import type { Room } from '@/types/room';
import { validateEditRoomForm } from '@/utils/editRoomForm';
import { EditRoomFields } from './EditRoomFields';

function parseRoomName(fullName: string) {
  const parts = fullName.split(' - ');
  if (parts.length > 1) {
    const turma = parts.pop() || '';
    return { disciplina: parts.join(' - '), turma };
  }
  return { disciplina: fullName, turma: '' };
}

function EditRoomForm({ room }: { room: Room }) {
  const navigate = useNavigate();
  const { notify } = useToast();
  const { disciplina, turma } = parseRoomName(room.nome);

  const form = useForm({ turma, semestre: room.semestre }, validateEditRoomForm);

  const { run, isLoading, error } = useAsyncAction(async () => {
    const payload = {
      nome: `${disciplina.trim()} - ${form.values.turma.trim()}`,
      semestre: form.values.semestre.trim(),
    };
    await roomService.update(room.id, payload);
    notify({ tone: 'success', message: 'Turma atualizada com sucesso!' });
    navigate(ROUTES.manageRooms);
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (form.validateAll()) run();
  }

  return (
    <form onSubmit={handleSubmit} className="stagger-in flex flex-col gap-5">
      {error && (
        <div className="animate-shake">
          <Alert tone="error">{error.message}</Alert>
        </div>
      )}

      <EditRoomFields room={room} disciplina={disciplina} form={form} />

      <div className="mt-4 flex w-full flex-col gap-3 sm:mx-auto sm:max-w-sm">
        <Button type="submit" isLoading={isLoading}>
          Salvar alterações
        </Button>
        <Button variant="link" onClick={() => navigate(-1)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

export default function EditRoomPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [room, setRoom] = useState<Room | null>(null);

  const { run: fetchRoom, isLoading, error } = useAsyncAction(roomService.getById);

  useEffect(() => {
    if (id)
      fetchRoom(id).then((res) => {
        if (res.ok) setRoom(res.data);
      });
  }, [id, fetchRoom]);

  return (
    <FlowShell
      title="Editar turma"
      subtitle="Dados da disciplina"
      backTo={ROUTES.manageRooms}
      size="wide"
      trailing={<UserMenuButton user={user} className="ring-2 ring-brand-on-primary/20" />}
    >
      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner className="size-8 text-brand-accent" />
        </div>
      ) : error ? (
        <Alert tone="error">{error.message}</Alert>
      ) : room ? (
        <EditRoomForm room={room} />
      ) : null}
    </FlowShell>
  );
}
