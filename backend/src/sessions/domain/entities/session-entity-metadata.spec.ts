import { getMetadataArgsStorage } from 'typeorm';
import { RoomStudent } from '@/rooms/domain/entities/room-student.entity';
import { Attendance } from './attendance.entity';
import { SessionGeneralEvaluation } from './session-general-evaluation.entity';
import { SessionRoleAssignment } from './session-role.entity';

describe('session and room entity metadata', () => {
  const storage = getMetadataArgsStorage();
  const columnNames = (target: object) =>
    storage.columns
      .filter((column) => column.target === target)
      .map((column) => column.propertyName);
  const tableNames = (target: object) =>
    storage.tables.filter((table) => table.target === target).map((table) => table.name);
  const uniqueNames = (target: object) =>
    storage.uniques.filter((unique) => unique.target === target).map((unique) => unique.name);
  const checkExpressions = (target: object) =>
    storage.checks.filter((check) => check.target === target).map((check) => check.expression);

  describe('attendance', () => {
    it('maps attendances to the attendances table', () => {
      expect(tableNames(Attendance)).toEqual(['attendances']);
    });

    it('declares the attendance identity with seat columns', () => {
      expect(columnNames(Attendance)).toEqual(
        expect.arrayContaining(['sessionId', 'studentId', 'status', 'seatNumber', 'justification']),
      );
    });

    it('guards seat numbers with excused-absence invariants', () => {
      expect(checkExpressions(Attendance)).toEqual(
        expect.arrayContaining([
          'seat_number IS NULL OR seat_number >= 1',
          expect.stringContaining("status IN ('PRESENT', 'LATE')"),
          expect.stringContaining("status = 'EXCUSED'"),
        ]),
      );
    });
  });

  describe('session roles', () => {
    it('maps role assignments to the session_roles table', () => {
      expect(tableNames(SessionRoleAssignment)).toEqual(['session_roles']);
    });

    it('declares the role assignment columns', () => {
      expect(columnNames(SessionRoleAssignment)).toEqual(
        expect.arrayContaining(['sessionId', 'studentId', 'role', 'roleScore']),
      );
    });

    it('bounds role scores with a check constraint', () => {
      expect(checkExpressions(SessionRoleAssignment)[0]).toContain('role_score');
    });

    it('keeps each role unique within a session', () => {
      expect(uniqueNames(SessionRoleAssignment)).toContain('uq_session_roles_session_role');
    });
  });

  describe('general evaluations', () => {
    it('maps general evaluations to the session_general_evaluations table', () => {
      expect(tableNames(SessionGeneralEvaluation)).toEqual(['session_general_evaluations']);
    });

    it('keeps one general evaluation per session author', () => {
      expect(uniqueNames(SessionGeneralEvaluation)).toContain(
        'uq_session_general_evaluations_session_author',
      );
    });

    it('declares the general evaluation columns', () => {
      expect(columnNames(SessionGeneralEvaluation)).toEqual(
        expect.arrayContaining(['sessionId', 'text', 'createdBy', 'updatedBy']),
      );
    });
  });

  describe('room membership', () => {
    it('maps room memberships to the room_students table', () => {
      expect(tableNames(RoomStudent)).toEqual(['room_students']);
    });

    it('declares the room membership key columns', () => {
      expect(columnNames(RoomStudent)).toEqual(
        expect.arrayContaining(['roomId', 'studentId', 'joinedAt']),
      );
    });
  });
});
