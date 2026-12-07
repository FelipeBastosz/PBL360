import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, ManyToMany } from 'typeorm';
import { UserType } from '../enums/user-type.enum';
import { InvalidUserError } from '../errors/invalid-user.error';
import type { NewUser } from './new-user';
import type { UserPhoto } from './user-photo.entity';
import { Room } from '@/rooms/domain/entities/room.entity';

const TUTOR_EMAIL = /^[^@\s]+@uefs\.br$/i;

const STUDENT_EMAIL = /^[^@\s]+@discente\.uefs\.br$/i;

const REGISTRATION_NUMBER = /^\d{8}$/;

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 160, unique: true })
  email: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash: string;

  @Column({
    name: 'registration_number',
    type: 'varchar',
    length: 20,
    nullable: true,
    unique: true,
  })
  registrationNumber: string | null;

  @Column({ type: 'enum', enum: UserType, enumName: 'user_type' })
  type: UserType;

  @Column({ type: 'boolean', default: false })
  active: boolean;

  @Column({ name: 'token_version', type: 'int', default: 0 })
  tokenVersion: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToMany(() => Room, (room) => room.tutors)
  rooms: Room[];

  hasPhoto: boolean;

  pendingPhoto: UserPhoto | null = null;

  static create(props: NewUser): User {
    const user = new User();
    user.name = props.name.trim();
    user.email = props.email.trim().toLowerCase();
    user.passwordHash = props.passwordHash;
    user.type = props.type;
    user.registrationNumber = props.registrationNumber?.trim() || null;
    user.pendingPhoto = props.photo ?? null;
    user.hasPhoto = user.pendingPhoto !== null;
    user.active = false;
    user.tokenVersion = 0;
    user.assertIsValid();

    return user;
  }

  private assertIsValid(): void {
    this.assertEmailMatchesType();

    if (this.registrationNumber !== null && !REGISTRATION_NUMBER.test(this.registrationNumber)) {
      throw new InvalidUserError('A matrícula deve conter exatamente 8 dígitos.');
    }

    if (this.isStudent()) {
      this.assertStudentProfileIsComplete();
    }
  }

  private assertEmailMatchesType(): void {
    if (this.isTutor() && !TUTOR_EMAIL.test(this.email)) {
      throw new InvalidUserError('Professores devem usar o e-mail institucional @uefs.br.');
    }

    if (this.isStudent() && !STUDENT_EMAIL.test(this.email)) {
      throw new InvalidUserError('Alunos devem usar o e-mail institucional @discente.uefs.br.');
    }
  }

  private assertStudentProfileIsComplete(): void {
    if (this.registrationNumber === null) {
      throw new InvalidUserError('A matrícula é obrigatória para alunos.');
    }

    if (this.email !== `${this.registrationNumber}@discente.uefs.br`) {
      throw new InvalidUserError(
        'O e-mail do aluno deve corresponder à matrícula informada (<matrícula>@discente.uefs.br).',
      );
    }

    if (!this.hasPhoto) {
      throw new InvalidUserError('A foto é obrigatória para alunos.');
    }
  }

  isTutor(): boolean {
    return this.type === UserType.TUTOR;
  }

  isStudent(): boolean {
    return this.type === UserType.STUDENT;
  }

  isPendingVerification(): boolean {
    return !this.active;
  }

  activate(): void {
    this.active = true;
  }

  deactivate(): void {
    this.active = false;
    this.revokeSessions();
  }

  changePassword(passwordHash: string): void {
    this.passwordHash = passwordHash;
    this.revokeSessions();
  }

  rename(newName: string): void {
    const trimmed = newName?.trim();
    if (!trimmed || trimmed.length < 3 || trimmed.length > 120) {
      throw new InvalidUserError('O nome deve ter entre 3 e 120 caracteres.');
    }
    this.name = trimmed;
  }

  private revokeSessions(): void {
    this.tokenVersion = (this.tokenVersion ?? 0) + 1;
  }
}
