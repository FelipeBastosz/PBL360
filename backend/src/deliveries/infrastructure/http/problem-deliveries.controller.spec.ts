import { stub } from '@/shared/testing/stub';
import { UserType } from '@/users/domain/enums/user-type.enum';
import type { ListProblemDeliveriesUseCase } from '../../application/use-cases/list-problem-deliveries.use-case';
import type { RegisterProblemDeliveryUseCase } from '../../application/use-cases/register-problem-delivery.use-case';
import { ProblemDeliveriesController } from './problem-deliveries.controller';

describe('ProblemDeliveriesController', () => {
  const submittedAt = new Date('2026-10-14T12:00:00.000Z');
  const delivery = {
    id: 'delivery-1',
    url: 'https://example.com/entrega',
    submittedBy: { id: 'student-1', name: 'Ana' },
    submittedAt,
  };
  const response = {
    id: 'delivery-1',
    url: 'https://example.com/entrega',
    enviadoPor: { id: 'student-1', nome: 'Ana' },
    enviadoEm: submittedAt,
  };
  let register: { execute: jest.Mock };
  let list: { execute: jest.Mock };
  let controller: ProblemDeliveriesController;

  beforeEach(() => {
    register = { execute: jest.fn() };
    list = { execute: jest.fn() };
    controller = new ProblemDeliveriesController(
      stub<RegisterProblemDeliveryUseCase>(register),
      stub<ListProblemDeliveriesUseCase>(list),
    );
  });

  describe('register', () => {
    beforeEach(() => register.execute.mockResolvedValue(delivery));

    it('returns the registered delivery in the response format', async () => {
      await expect(
        controller.register('room-1', 'problem-1', { url: delivery.url }, 'student-1'),
      ).resolves.toEqual(response);
    });

    it('registers the delivery for the authenticated student', async () => {
      await controller.register('room-1', 'problem-1', { url: delivery.url }, 'student-1');

      expect(register.execute.mock.calls).toEqual([
        [{ roomId: 'room-1', problemId: 'problem-1', studentId: 'student-1', url: delivery.url }],
      ]);
    });
  });

  describe('list', () => {
    const member = { id: 'student-1', type: UserType.STUDENT };

    it('returns the deliveries together with the id of the requester delivery', async () => {
      list.execute.mockResolvedValue({ myDeliveryId: 'delivery-1', deliveries: [delivery] });

      await expect(controller.list('room-1', 'problem-1', member)).resolves.toEqual({
        minhaEntregaId: 'delivery-1',
        entregas: [response],
      });
    });

    it('lists the deliveries on behalf of the authenticated member', async () => {
      list.execute.mockResolvedValue({ myDeliveryId: null, deliveries: [] });

      await controller.list('room-1', 'problem-1', member);

      expect(list.execute.mock.calls).toEqual([
        [{ roomId: 'room-1', problemId: 'problem-1', member }],
      ]);
    });
  });
});
