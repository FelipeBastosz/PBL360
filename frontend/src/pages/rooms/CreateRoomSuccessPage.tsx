import { useLocation, Navigate, useNavigate } from 'react-router-dom';
import { FlowShell } from '@/components/layout/FlowShell';
import { Button } from '@/components/ui/Button';
import { CopyValue } from '@/components/ui/CopyValue';
import { SuccessState } from '@/components/ui/SuccessState';
import { UserMenuButton } from '@/components/layout/UserMenu';
import { useAuth } from '@/hooks/useAuth';
import { useShareInvite } from '@/hooks/useShareInvite';
import { ROUTES } from '@/routes/paths';
import { buildRoomInviteUrl } from '@/utils/urlBuilder';

function SuccessInfoCard({ roomCode }: { roomCode: string }) {
  const inviteUrl = buildRoomInviteUrl(roomCode);
  const displayUrl = inviteUrl.replace(/^https?:\/\//, '');

  return (
    <div className="flex flex-col gap-3 rounded-[10px] bg-subtle p-4 text-left">
      <CopyValue label="Código" value={roomCode} isCode />
      <CopyValue label="Link" value={inviteUrl} displayValue={displayUrl} />
    </div>
  );
}

type SuccessActionsProps = { roomId: string; roomName: string; roomCode: string };

function SuccessActions({ roomId, roomName, roomCode }: SuccessActionsProps) {
  const navigate = useNavigate();
  const shareInvite = useShareInvite();

  return (
    <div className="mt-5 flex w-full flex-col gap-3">
      <Button onClick={() => navigate(`/turmas/${roomId}/problemas`)}>Ir para a turma</Button>
      <Button variant="outline" onClick={() => shareInvite({ roomName, roomCode })}>
        Compartilhar link
      </Button>
    </div>
  );
}

export default function CreateRoomSuccessPage() {
  const location = useLocation();
  const { user } = useAuth();
  const room = location.state?.room;

  if (!room) {
    return <Navigate to={ROUTES.rooms} replace />;
  }

  const roomCode = room.roomCode || room.codigoSala;
  const roomName = room.nome || room.name;

  return (
    <FlowShell
      title="Turma criada"
      backTo={ROUTES.rooms}
      size="medium"
      trailing={<UserMenuButton user={user} className="ring-2 ring-brand-on-primary/20" />}
    >
      <SuccessState
        title="Turma criada com sucesso!"
        description={`Você criou a turma: ${roomName}`}
        action={
          <>
            <SuccessInfoCard roomCode={roomCode} />
            <SuccessActions roomId={room.id} roomName={roomName} roomCode={roomCode} />
          </>
        }
      />
    </FlowShell>
  );
}
