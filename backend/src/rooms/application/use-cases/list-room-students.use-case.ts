import { Inject, Injectable } from '@nestjs/common';
import { UserType } from '@/users/domain/enums/user-type.enum';
import { RoomAccessService, type RoomMember } from '../services/room-access.service';
import { ROOM_REPOSITORY, type RoomRepository } from '../../domain/repositories/room.repository';

export interface ListedRoomStudent {
  id: string;
  name: string;
  email?: string;
  registrationNumber?: string | null;
  joinedAt: Date;
}

@Injectable()
export class ListRoomStudentsUseCase {
  constructor(
    @Inject(ROOM_REPOSITORY) private readonly rooms: RoomRepository,
    private readonly roomAccess: RoomAccessService,
  ) {}

  async execute(roomId: string, member: RoomMember): Promise<ListedRoomStudent[]> {
    await this.roomAccess.assertMemberCanAccessRoom(roomId, member);
    const students = await this.rooms.findStudents(roomId);

    if (member.type === UserType.STUDENT) {
      return students.map(({ id, name, joinedAt }) => ({ id, name, joinedAt }));
    }

    return students;
  }
}
