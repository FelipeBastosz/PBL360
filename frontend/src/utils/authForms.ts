import type { RegisterPayload, UserTypePayload } from '@/types/auth';
import {
  validateCode,
  validateEmail,
  validateInstitutionalEmail,
  validateName,
  validateNewPassword,
  validatePasswordConfirmation,
  validatePhoto,
  validateRegistrationNumber,
  validateRequiredPassword,
} from './validation';

type Errors<T> = Partial<Record<keyof T, string>>;

export type LoginFormValues = { email: string; senha: string };
export type EmailFormValues = { email: string };
export type CodeFormValues = { codigo: string };
export type NewPasswordFormValues = { senha: string; confirmacao: string };
export type RegisterFormValues = {
  tipo: UserTypePayload;
  nome: string;
  email: string;
  matricula: string;
  foto: File | null;
  senha: string;
  confirmacao: string;
  termosAceitos: boolean;
};

export function validateLoginForm(values: LoginFormValues): Errors<LoginFormValues> {
  return { email: validateEmail(values.email), senha: validateRequiredPassword(values.senha) };
}

export function validateEmailForm(values: EmailFormValues): Errors<EmailFormValues> {
  return { email: validateEmail(values.email) };
}

export function validateCodeForm(values: CodeFormValues): Errors<CodeFormValues> {
  return { codigo: validateCode(values.codigo) };
}

export function validateNewPasswordForm(
  values: NewPasswordFormValues,
): Errors<NewPasswordFormValues> {
  return {
    senha: validateNewPassword(values.senha),
    confirmacao: validatePasswordConfirmation(values.senha, values.confirmacao),
  };
}

const STUDENT_EMAIL_DOMAIN = '@discente.uefs.br';
const REGISTRATION_NUMBER = /^\d{8}$/;

function validateRegisterEmail(values: RegisterFormValues): string | undefined {
  const baseError = validateInstitutionalEmail(values.email);
  if (baseError || values.tipo !== 'ALUNO') return baseError;

  const normalizedEmail = values.email.trim().toLowerCase();
  if (!normalizedEmail.endsWith(STUDENT_EMAIL_DOMAIN)) {
    return 'Alunos devem usar o e-mail institucional @discente.uefs.br.';
  }

  const registration = values.matricula.trim();
  if (
    REGISTRATION_NUMBER.test(registration) &&
    normalizedEmail !== `${registration}${STUDENT_EMAIL_DOMAIN}`
  ) {
    return 'O e-mail do aluno deve corresponder à matrícula informada (<matrícula>@discente.uefs.br).';
  }

  return undefined;
}

export function validateRegisterForm(values: RegisterFormValues): Errors<RegisterFormValues> {
  const isStudent = values.tipo === 'ALUNO';
  return {
    nome: validateName(values.nome),
    email: validateRegisterEmail(values),
    matricula:
      isStudent || values.matricula.trim()
        ? validateRegistrationNumber(values.matricula)
        : undefined,
    foto: isStudent || values.foto ? validatePhoto(values.foto) : undefined,
    ...validateNewPasswordForm(values),
    termosAceitos: values.termosAceitos
      ? undefined
      : 'O cadastro só pode ser realizado se você marcar que leu e concorda com os Termos de Uso e Política de Privacidade.',
  };
}

export function toRegisterPayload(
  values: RegisterFormValues,
  versaoTermo: string,
): RegisterPayload {
  const matricula = values.matricula.trim();
  return {
    nome: values.nome.trim(),
    email: values.email.trim().toLowerCase(),
    senha: values.senha,
    tipo: values.tipo,
    versaoTermo,
    aceitaTermos: values.termosAceitos,
    ...(matricula && { matricula }),
    ...(values.foto && { foto: values.foto }),
  };
}
