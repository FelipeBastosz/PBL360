import { UserTypePayload } from '../../application/dtos/user-type-payload.enum';
import type { LoginUseCase } from '../../application/use-cases/login.use-case';
import type { RegisterUserUseCase } from '../../application/use-cases/register-user.use-case';
import type { RequestPasswordResetUseCase } from '../../application/use-cases/request-password-reset.use-case';
import type { ResendVerificationCodeUseCase } from '../../application/use-cases/resend-verification-code.use-case';
import type { ResetPasswordUseCase } from '../../application/use-cases/reset-password.use-case';
import type { ValidatePasswordResetCodeUseCase } from '../../application/use-cases/validate-password-reset-code.use-case';
import type { VerifyEmailCodeUseCase } from '../../application/use-cases/verify-email-code.use-case';
import { buildActiveStudent, buildStudent } from '../../testing/auth-fixtures';
import { AuthController } from './auth.controller';

const expiresAt = new Date('2026-10-01T10:00:00.000Z');

const executing = (result: unknown) => ({ execute: jest.fn().mockResolvedValue(result) });

const setup = () => {
  const registerUser = executing(buildStudent());
  const login = executing({ user: buildActiveStudent(), accessToken: { value: 'jwt', expiresAt } });
  const verifyEmailCode = executing({
    user: buildActiveStudent(),
    accessToken: { value: 'verified-jwt', expiresAt },
  });
  const resendVerificationCode = executing(undefined);
  const requestPasswordReset = executing(undefined);
  const validatePasswordResetCode = executing({ value: 'reset-token', expiresAt });
  const resetPassword = executing(undefined);
  const controller = new AuthController(
    registerUser as unknown as RegisterUserUseCase,
    login as unknown as LoginUseCase,
    verifyEmailCode as unknown as VerifyEmailCodeUseCase,
    resendVerificationCode as unknown as ResendVerificationCodeUseCase,
    requestPasswordReset as unknown as RequestPasswordResetUseCase,
    validatePasswordResetCode as unknown as ValidatePasswordResetCodeUseCase,
    resetPassword as unknown as ResetPasswordUseCase,
  );
  return {
    controller,
    registerUser,
    login,
    verifyEmailCode,
    resendVerificationCode,
    requestPasswordReset,
    validatePasswordResetCode,
    resetPassword,
  };
};

describe('AuthController', () => {
  it('answers a registration with email verification instructions', async () => {
    const { controller, registerUser } = setup();
    const result = await controller.register(
      {
        nome: 'Ana Souza',
        email: 'ana@example.com',
        senha: 'senha-secreta',
        tipo: UserTypePayload.ALUNO,
        versaoTermo: '1.2',
        aceitaTermos: true,
      },
      { buffer: Buffer.from('photo') },
    );

    expect(registerUser.execute).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ana@example.com', acceptsTerms: true }),
    );
    expect(result.mensagem).toContain('código de verificação');
    expect(result.usuarioId).toBe('user-1');
  });

  it('returns the session response on sign in', async () => {
    const { controller, login } = setup();

    await expect(
      controller.signIn({ email: 'ana@example.com', senha: 'secret' }),
    ).resolves.toMatchObject({
      token: 'jwt',
      expiraEm: expiresAt,
      usuario: { nome: 'Ana Souza' },
    });
    expect(login.execute).toHaveBeenCalledWith({ email: 'ana@example.com', password: 'secret' });
  });

  it('returns the activated session for a verified email code', async () => {
    const { controller, verifyEmailCode } = setup();

    await expect(
      controller.verifyCode({ usuarioId: 'user-1', email: 'ana@example.com', codigo: '123456' }),
    ).resolves.toMatchObject({ mensagem: 'Conta ativada com sucesso.', token: 'verified-jwt' });
    expect(verifyEmailCode.execute).toHaveBeenCalledWith({
      userId: 'user-1',
      email: 'ana@example.com',
      code: '123456',
    });
  });

  it('resends the verification code with a privacy-safe response', async () => {
    const { controller, resendVerificationCode } = setup();

    await expect(controller.resendCode({ email: 'ana@example.com' })).resolves.toHaveProperty(
      'mensagem',
      'Se houver uma conta pendente de verificação com este e-mail, enviamos um novo código.',
    );
    expect(resendVerificationCode.execute).toHaveBeenCalledWith({ email: 'ana@example.com' });
  });

  it('requests password recovery with a privacy-safe response', async () => {
    const { controller, requestPasswordReset } = setup();

    await expect(
      controller.requestPasswordResetCode({ email: 'ana@example.com' }),
    ).resolves.toHaveProperty(
      'mensagem',
      'Se houver uma conta com este e-mail, enviamos um código de recuperação de senha.',
    );
    expect(requestPasswordReset.execute).toHaveBeenCalledWith({ email: 'ana@example.com' });
  });

  it('exchanges a valid reset code for a reset token', async () => {
    const { controller, validatePasswordResetCode } = setup();

    await expect(
      controller.validateResetCode({ email: 'ana@example.com', codigo: '123456' }),
    ).resolves.toEqual({ token: 'reset-token', expiraEm: expiresAt });
    expect(validatePasswordResetCode.execute).toHaveBeenCalledWith({
      email: 'ana@example.com',
      code: '123456',
    });
  });

  it('confirms the password redefinition', async () => {
    const { controller, resetPassword } = setup();

    await expect(
      controller.redefinePassword({ token: 'reset-token', novaSenha: 'nova-senha' }),
    ).resolves.toEqual({ mensagem: 'Senha redefinida com sucesso.' });
    expect(resetPassword.execute).toHaveBeenCalledWith({
      resetToken: 'reset-token',
      newPassword: 'nova-senha',
    });
  });
});
