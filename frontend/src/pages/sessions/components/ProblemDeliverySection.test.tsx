import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiError';
import { problemService } from '@/services/problem.service';
import { roomService } from '@/services/room.service';
import type { ProblemDelivery } from '@/types/problem';
import type { RoomStudent } from '@/types/room';
import { ProblemDeliverySection } from './ProblemDeliverySection';

vi.mock('@/services/problem.service', () => ({
  problemService: { listDeliveries: vi.fn(), registerDelivery: vi.fn() },
}));
vi.mock('@/services/room.service', () => ({
  roomService: { listStudents: vi.fn() },
}));

const aStudent = (id: string, nome: string): RoomStudent => ({
  id,
  nome,
  email: `${id}@discente.uefs.br`,
  matricula: null,
  dataEntrada: '2026-11-01T10:00:00.000Z',
});

const aDelivery = (overrides: Partial<ProblemDelivery> = {}): ProblemDelivery => ({
  id: 'delivery-1',
  url: 'https://drive.google.com/drive/folders/ana',
  enviadoPor: { id: 'student-1', nome: 'Ana Souza' },
  enviadoEm: '2026-11-20T13:00:00.000Z',
  ...overrides,
});

const NEW_LINK = 'https://github.com/uefs/entrega-ana';

function renderSection(isProfessor = false) {
  render(
    <ProblemDeliverySection roomId="room-1" problemId="problem-1" isProfessor={isProfessor} />,
  );
}

async function openSection(summary: RegExp) {
  const trigger = await screen.findByRole('button', { name: summary });
  await userEvent.click(trigger);
  return trigger;
}

describe('ProblemDeliverySection for students', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(problemService.listDeliveries).mockResolvedValue({
      minhaEntregaId: null,
      entregas: [],
    });
  });

  it('shows the student as pending and validates the link before sending', async () => {
    renderSection();
    await openSection(/Entrega do Problema.*Pendente/i);

    expect(screen.getByText(/ainda não enviou o link/i)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Link da entrega'), 'http://drive.google.com/x');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar meu link' }));

    expect(await screen.findByText(/Use um link HTTPS válido/i)).toBeInTheDocument();
    expect(problemService.registerDelivery).not.toHaveBeenCalled();
    expect(roomService.listStudents).not.toHaveBeenCalled();
  });

  it('shows Entregue only after the API confirms and blocks repeated sends meanwhile', async () => {
    let confirm: (delivery: ProblemDelivery) => void = () => undefined;
    vi.mocked(problemService.registerDelivery).mockReturnValue(
      new Promise((resolve) => {
        confirm = resolve;
      }),
    );
    renderSection();
    const trigger = await openSection(/Pendente/i);

    await userEvent.type(screen.getByLabelText('Link da entrega'), NEW_LINK);
    await userEvent.click(screen.getByRole('button', { name: 'Enviar meu link' }));

    expect(screen.getByRole('button', { name: 'Enviar meu link' })).toBeDisabled();
    expect(screen.queryByText('Entregue', { selector: 'span' })).not.toBeInTheDocument();

    confirm(aDelivery({ id: 'delivery-2', url: NEW_LINK }));

    expect(await screen.findByRole('link', { name: NEW_LINK })).toHaveAttribute('href', NEW_LINK);
    expect(trigger).toHaveAccessibleName(/Entregue/);
    expect(screen.getByText(/Enviado em 20\/11\/2026/)).toBeInTheDocument();
    expect(screen.getByLabelText('Novo link da entrega')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Atualizar meu link' })).toBeEnabled();
    expect(problemService.registerDelivery).toHaveBeenCalledTimes(1);
  });

  it('keeps the current delivery when the update fails and lets the student retry', async () => {
    const current = aDelivery();
    vi.mocked(problemService.listDeliveries).mockResolvedValue({
      minhaEntregaId: current.id,
      entregas: [current],
    });
    vi.mocked(problemService.registerDelivery)
      .mockRejectedValueOnce(new ApiError(0, ['Não foi possível conectar ao servidor.']))
      .mockResolvedValueOnce(aDelivery({ id: 'delivery-2', url: NEW_LINK }));
    renderSection();
    await openSection(/Entregue/i);

    await userEvent.type(screen.getByLabelText('Novo link da entrega'), NEW_LINK);
    await userEvent.click(screen.getByRole('button', { name: 'Atualizar meu link' }));

    expect(await screen.findByText('Não foi possível conectar ao servidor.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: current.url })).toBeInTheDocument();
    expect(screen.getByLabelText('Novo link da entrega')).toHaveValue(NEW_LINK);

    await userEvent.click(screen.getByRole('button', { name: 'Atualizar meu link' }));

    expect(await screen.findByRole('link', { name: NEW_LINK })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: current.url })).not.toBeInTheDocument();
    expect(screen.queryByText('Não foi possível conectar ao servidor.')).not.toBeInTheDocument();
  });

  it('clears the previous API error as soon as the student edits the link', async () => {
    vi.mocked(problemService.registerDelivery).mockRejectedValueOnce(
      new ApiError(0, ['Não foi possível conectar ao servidor.']),
    );
    renderSection();
    await openSection(/Pendente/i);

    const field = screen.getByLabelText('Link da entrega');
    await userEvent.type(field, NEW_LINK);
    await userEvent.click(screen.getByRole('button', { name: 'Enviar meu link' }));
    expect(await screen.findByText('Não foi possível conectar ao servidor.')).toBeInTheDocument();

    await userEvent.clear(field);
    await userEvent.type(field, 'http://drive.google.com/x');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar meu link' }));

    expect(await screen.findByText(/Use um link HTTPS válido/i)).toBeInTheDocument();
    expect(screen.queryByText('Não foi possível conectar ao servidor.')).not.toBeInTheDocument();
  });

  it('shows the load error with a retry action', async () => {
    vi.mocked(problemService.listDeliveries)
      .mockRejectedValueOnce(new ApiError(500, ['Erro interno no servidor.']))
      .mockResolvedValueOnce({ minhaEntregaId: null, entregas: [] });
    renderSection();
    await openSection(/Erro ao carregar/i);

    expect(screen.getByText('Erro interno no servidor.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByLabelText('Link da entrega')).toBeInTheDocument();
  });
});

describe('ProblemDeliverySection for professors', () => {
  const ana = aStudent('student-1', 'Ana Souza');
  const bruno = aStudent('student-2', 'Bruno Lima');
  const carla = aStudent('student-3', 'Carla Dias');

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists who delivered with the link and who is still pending', async () => {
    const delivery = aDelivery();
    vi.mocked(problemService.listDeliveries).mockResolvedValue({
      minhaEntregaId: null,
      entregas: [delivery],
    });
    vi.mocked(roomService.listStudents).mockResolvedValue([ana, bruno, carla]);
    renderSection(true);
    await openSection(/1\/3 entregues/i);

    const delivered = screen.getByRole('list', { name: 'Alunos que entregaram' });
    expect(within(delivered).getByText('Ana Souza')).toBeInTheDocument();
    expect(within(delivered).getByRole('link', { name: delivery.url })).toHaveAttribute(
      'href',
      delivery.url,
    );
    const pending = screen.getByRole('list', { name: 'Alunos com entrega pendente' });
    expect(
      within(pending)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Bruno Lima', 'Carla Dias']);
    expect(screen.queryByLabelText('Link da entrega')).not.toBeInTheDocument();
  });

  it('shows every student pending when nobody delivered yet', async () => {
    vi.mocked(problemService.listDeliveries).mockResolvedValue({
      minhaEntregaId: null,
      entregas: [],
    });
    vi.mocked(roomService.listStudents).mockResolvedValue([ana, bruno]);
    renderSection(true);
    await openSection(/0\/2 entregues/i);

    expect(screen.getByText('Nenhum aluno enviou a entrega ainda.')).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Alunos com entrega pendente' })).getAllByRole(
        'listitem',
      ),
    ).toHaveLength(2);
  });

  it('tells the professor when the room has no students', async () => {
    vi.mocked(problemService.listDeliveries).mockResolvedValue({
      minhaEntregaId: null,
      entregas: [],
    });
    vi.mocked(roomService.listStudents).mockResolvedValue([]);
    renderSection(true);
    await openSection(/0\/0 entregues/i);

    expect(screen.getByText('Nenhum aluno na turma ainda.')).toBeInTheDocument();
  });

  it('tells the professor when every student already delivered', async () => {
    const anaDelivery = aDelivery();
    const brunoDelivery = aDelivery({
      id: 'delivery-2',
      url: 'https://github.com/uefs/entrega-bruno',
      enviadoPor: { id: bruno.id, nome: bruno.nome },
    });
    vi.mocked(problemService.listDeliveries).mockResolvedValue({
      minhaEntregaId: null,
      entregas: [anaDelivery, brunoDelivery],
    });
    vi.mocked(roomService.listStudents).mockResolvedValue([ana, bruno]);
    renderSection(true);
    await openSection(/2\/2 entregues/i);

    expect(screen.getByText('Todos os alunos enviaram a entrega.')).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Alunos que entregaram' })).getAllByRole('listitem'),
    ).toHaveLength(2);
  });
});
