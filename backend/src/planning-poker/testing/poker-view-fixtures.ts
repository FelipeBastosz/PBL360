import { PokerRoundStatus } from '../domain/entities/poker-round';
import type {
  CompletedRound,
  PokerStudent,
  RoundView,
  StudentPokerState,
  StudentRoundView,
  TutorPokerState,
} from '../application/services/poker-views';
import { aPoker } from './poker-fixtures';

export const aPokerStudent = (overrides: Partial<PokerStudent> = {}): PokerStudent => ({
  id: 's1',
  name: 'Ana',
  initials: 'A',
  hasPhoto: false,
  seatNumber: 1,
  ...overrides,
});

export const aRoundView = (overrides: Partial<RoundView> = {}): RoundView => ({
  roundId: 'r1',
  number: 1,
  status: PokerRoundStatus.VOTING,
  evaluated: aPokerStudent(),
  table: [],
  expectedVoters: 1,
  votedSeats: [],
  reveal: null,
  ...overrides,
});

export const aStudentRoundView = (overrides: Partial<StudentRoundView> = {}): StudentRoundView => ({
  ...aRoundView(),
  isEvaluated: false,
  myVote: null,
  mySeat: null,
  ...overrides,
});

export const aCompletedRound = (overrides: Partial<CompletedRound> = {}): CompletedRound => ({
  student: aPokerStudent({ id: 's2', name: 'Bia', initials: 'B', seatNumber: 2 }),
  average: 8,
  finalGrade: 9,
  adjusted: true,
  ...overrides,
});

export const aTutorState = (overrides: Partial<TutorPokerState> = {}): TutorPokerState => ({
  poker: aPoker({ id: 'p1', queue: [] }),
  participants: [],
  absentees: [],
  queue: [],
  completed: [],
  current: null,
  ...overrides,
});

export const aStudentState = (overrides: Partial<StudentPokerState> = {}): StudentPokerState => ({
  poker: aPoker({ id: 'p1', queue: [] }),
  participants: [],
  absentees: [],
  queue: [],
  completed: [],
  isParticipant: false,
  current: null,
  ...overrides,
});
