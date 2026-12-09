import { User } from '@/users/domain/entities/user.entity';
import { UserType } from '@/users/domain/enums/user-type.enum';
import { buildPhoto, pngPhotoBytes } from '@/users/testing/photo-fixtures';
import { UserTypePayload } from '../../application/dtos/user-type-payload.enum';
import type { RegisterUserDto } from '../../application/dtos/register-user.dto';
import type { VerifyEmailCodeDto } from '../../application/dtos/verify-email-code.dto';
import {
  toRegisterResponse,
  toRegisterUserInput,
  toSessionResponse,
  toPasswordResetTokenResponse,
  toValidatePasswordResetCodeInput,
  toUserResponse,
  toVerifyEmailCodeInput,
} from './auth.mapper';

describe('auth.mapper', () => {
  const student = (): User => {
    const user = User.create({
      name: 'Ana Souza',
      email: '20240001@discente.uefs.br',
      passwordHash: 'hashed',
      type: UserType.STUDENT,
      registrationNumber: '20240001',
      photo: buildPhoto(),
    });
    user.activate();

    return user;
  };

  it('translates the Portuguese payload into the domain input', () => {
    const dto: RegisterUserDto = {
      nome: 'Ana Souza',
      email: '20240001@discente.uefs.br',
      senha: 'senha-secreta',
      tipo: UserTypePayload.ALUNO,
      versaoTermo: '1.2',
      aceitaTermos: true,
      matricula: '20240001',
    };
    const photo = pngPhotoBytes();

    expect(toRegisterUserInput(dto, photo)).toEqual({
      name: 'Ana Souza',
      email: '20240001@discente.uefs.br',
      password: 'senha-secreta',
      type: UserType.STUDENT,
      acceptedTermVersion: '1.2',
      acceptsTerms: true,
      registrationNumber: '20240001',
      photo,
    });
  });

  it('maps a tutor payload onto the domain tutor type', () => {
    const dto = {
      nome: 'Carlos Mendes',
      email: 'carlos@uefs.br',
      senha: 'senha-secreta',
      tipo: UserTypePayload.PROFESSOR,
      versaoTermo: '1.2',
      aceitaTermos: true,
    } as RegisterUserDto;

    expect(toRegisterUserInput(dto)).toMatchObject({
      type: UserType.TUTOR,
      registrationNumber: null,
      photo: null,
    });
  });

  it('translates the verification payload into the domain input', () => {
    const dto: VerifyEmailCodeDto = {
      usuarioId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      email: '20240001@discente.uefs.br',
      codigo: '123456',
    };

    expect(toVerifyEmailCodeInput(dto)).toEqual({
      userId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      email: '20240001@discente.uefs.br',
      code: '123456',
    });
  });

  it('maps password reset payloads and token expiry to the API contract', () => {
    const expiresAt = new Date('2026-10-01T10:00:00.000Z');

    expect(
      toValidatePasswordResetCodeInput({ email: 'ana@example.com', codigo: '123456' }),
    ).toEqual({ email: 'ana@example.com', code: '123456' });
    expect(toPasswordResetTokenResponse({ value: 'reset-token', expiresAt })).toEqual({
      token: 'reset-token',
      expiraEm: expiresAt,
    });
  });

  it('never exposes the password hash', () => {
    expect(toUserResponse(student())).not.toHaveProperty('passwordHash');
  });

  it('answers with the Portuguese field names', () => {
    const expiresAt = new Date('2026-09-20T12:00:00.000Z');
    const response = toSessionResponse({
      user: student(),
      accessToken: { value: 'jwt-token', expiresAt },
    });

    expect(response).toEqual({
      token: 'jwt-token',
      expiraEm: expiresAt,
      usuario: {
        id: undefined,
        nome: 'Ana Souza',
        email: '20240001@discente.uefs.br',
        tipo: UserTypePayload.ALUNO,
        matricula: '20240001',
        possuiFoto: true,
        ativo: true,
        criadoEm: undefined,
      },
    });
  });

  it('answers the registration with the id needed by the verification route', () => {
    const pending = User.create({
      name: 'Ana Souza',
      email: '20240001@discente.uefs.br',
      passwordHash: 'hashed',
      type: UserType.STUDENT,
      registrationNumber: '20240001',
      photo: buildPhoto(),
    });
    pending.id = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';

    const response = toRegisterResponse(pending, 'Cadastro realizado.');

    expect(response).toMatchObject({
      mensagem: 'Cadastro realizado.',
      usuarioId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      usuario: { id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', ativo: false },
    });
    expect(response).not.toHaveProperty('token');
  });
});
