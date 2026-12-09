import { UserType } from '@/users/domain/enums/user-type.enum';
import type { AddTutorToRoomUseCase } from '../../application/use-cases/add-tutor-to-room.use-case';
import type { ListRoomTutorsUseCase } from '../../application/use-cases/list-room-tutors.use-case';
import type { RemoveTutorFromRoomUseCase } from '../../application/use-cases/remove-tutor-from-room.use-case';
import type { TransferRoomOwnershipUseCase } from '../../application/use-cases/transfer-room-ownership.use-case';
import { RoomTutorsController } from './room-tutors.controller';

const setup = () => {
  const list = {
    execute: jest
      .fn()
      .mockResolvedValue([
        { id: 't1', name: 'Ana', email: 'ana@example.test', isResponsible: true },
      ]),
  };
  const add = { execute: jest.fn() };
  const remove = { execute: jest.fn() };
  const transfer = { execute: jest.fn().mockResolvedValue({ id: 'r1', tutorId: 't2' }) };
  const controller = new RoomTutorsController(
    list as unknown as ListRoomTutorsUseCase,
    add as unknown as AddTutorToRoomUseCase,
    remove as unknown as RemoveTutorFromRoomUseCase,
    transfer as unknown as TransferRoomOwnershipUseCase,
  );
  return { controller, list, add, remove, transfer };
};

describe('RoomTutorsController', () => {
  it('lists the room tutors for the member', async () => {
    const { controller, list } = setup();
    const member = { id: 't1', type: UserType.TUTOR };

    await expect(controller.listTutors('r1', member)).resolves.toEqual([
      { id: 't1', nome: 'Ana', email: 'ana@example.test', responsavel: true },
    ]);
    expect(list.execute).toHaveBeenCalledWith({ roomId: 'r1', member });
  });

  it('adds a tutor to the room', async () => {
    const { controller, add } = setup();

    await expect(controller.addTutor('r1', { professorId: 't2' }, 't1')).resolves.toEqual({
      mensagem: 'Professor associado à sala com sucesso.',
    });
    expect(add.execute).toHaveBeenCalledWith({
      roomId: 'r1',
      authenticatedTutorId: 't1',
      tutorId: 't2',
    });
  });

  it('removes a tutor from the room', async () => {
    const { controller, remove } = setup();

    await expect(controller.removeTutor('r1', 't2', 't1')).resolves.toEqual({
      mensagem: 'Professor removido da sala com sucesso.',
    });
    expect(remove.execute).toHaveBeenCalledWith({
      roomId: 'r1',
      authenticatedTutorId: 't1',
      tutorId: 't2',
    });
  });

  it('transfers the room ownership', async () => {
    const { controller, transfer } = setup();

    await expect(controller.transferOwnership('r1', { professorId: 't2' }, 't1')).resolves.toEqual({
      id: 'r1',
      professorResponsavelId: 't2',
    });
    expect(transfer.execute).toHaveBeenCalledWith({
      roomId: 'r1',
      authenticatedTutorId: 't1',
      newOwnerId: 't2',
    });
  });
});
