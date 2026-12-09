import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiError';
import { authService } from '@/services/auth.service';
import { commitmentTermsService } from '@/services/commitmentTerms.service';
import { renderApp, studentUser } from '@/testing/renderApp';

vi.mock('@/services/auth.service');

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

type User = ReturnType<typeof renderApp>['user'];

const photo = new File(['png'], 'ana.png', { type: 'image/png' });

const registered = {
  mensagem: 'Cadastro realizado.',
  usuarioId: studentUser.id,
  usuario: { ...studentUser, email: '20240001@discente.uefs.br', ativo: false },
};

async function fillCommonFields(user: User, email: string) {
  await user.type(await screen.findByLabelText('Nome completo'), 'Ana Souza');
  await user.type(screen.getByLabelText('Email Institucional'), email);
  await user.type(screen.getByLabelText('Senha'), 'senha-secreta');
  await user.type(screen.getByLabelText('Confirmar a Senha'), 'senha-secreta');
  await user.click(
    screen.getByRole('checkbox', {
      name: /eu li e concordo com os termos de uso e política de privacidade/i,
    }),
  );
}

describe('RegisterPage', () => {
  it('names the profile being registered in the header', async () => {
    renderApp('/cadastro?perfil=professor');

    expect(await screen.findByRole('heading', { name: 'Criar conta' })).toBeInTheDocument();
    expect(screen.getByText('Cadastro de professor')).toBeInTheDocument();
  });

  it('marks registration number and photo as optional only for professors', async () => {
    renderApp('/cadastro?perfil=professor');

    expect(await screen.findByLabelText('Matrícula (opcional)')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Adicionar foto de perfil (opcional)' }),
    ).toBeInTheDocument();
  });

  it('asks students for registration number and photo', async () => {
    renderApp('/cadastro?perfil=aluno');

    expect(await screen.findByLabelText('Matrícula')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar foto de perfil' })).toBeInTheDocument();
  });

  it('blocks a non-institutional e-mail', async () => {
    const { user } = renderApp('/cadastro?perfil=professor');

    await fillCommonFields(user, 'ana@gmail.com');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(
      screen.getByText('Use seu e-mail institucional (@uefs.br ou @discente.uefs.br).'),
    ).toBeInTheDocument();
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('registers a student and moves on to the e-mail confirmation', async () => {
    vi.mocked(authService.register).mockResolvedValue(registered);
    const { user } = renderApp('/cadastro?perfil=aluno');

    await fillCommonFields(user, '20240001@discente.uefs.br');
    await user.type(screen.getByLabelText('Matrícula'), '2024a0001');
    await user.upload(screen.getByLabelText('Foto de perfil'), photo);
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByRole('heading', { name: 'Confirmar e-mail' })).toBeInTheDocument();
    expect(authService.register).toHaveBeenCalledWith({
      nome: 'Ana Souza',
      email: '20240001@discente.uefs.br',
      senha: 'senha-secreta',
      tipo: 'ALUNO',
      versaoTermo: '1.2',
      aceitaTermos: true,
      matricula: '20240001',
      foto: photo,
    });
    expect(screen.getByText(/enviado para 20240001@discente\.uefs\.br/)).toBeInTheDocument();
  });

  it('blocks a student whose e-mail prefix does not match registration and clears the error on edit', async () => {
    const { user } = renderApp('/cadastro?perfil=aluno');

    await fillCommonFields(user, '20249999@discente.uefs.br');
    await user.type(screen.getByLabelText('Matrícula'), '20240001');
    await user.upload(screen.getByLabelText('Foto de perfil'), photo);
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(
      screen.getByText(
        'O e-mail do aluno deve corresponder à matrícula informada (<matrícula>@discente.uefs.br).',
      ),
    ).toBeInTheDocument();
    expect(authService.register).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Matrícula'));
    await user.type(screen.getByLabelText('Matrícula'), '20249999');

    expect(
      screen.queryByText(
        'O e-mail do aluno deve corresponder à matrícula informada (<matrícula>@discente.uefs.br).',
      ),
    ).not.toBeInTheDocument();
  });

  it('registers a professor without registration number nor photo', async () => {
    vi.mocked(authService.register).mockResolvedValue(registered);
    const { user } = renderApp('/cadastro?perfil=professor');

    await fillCommonFields(user, 'carlos@uefs.br');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByRole('heading', { name: 'Confirmar e-mail' })).toBeInTheDocument();
    expect(authService.register).toHaveBeenCalledWith({
      nome: 'Ana Souza',
      email: 'carlos@uefs.br',
      senha: 'senha-secreta',
      tipo: 'PROFESSOR',
      versaoTermo: '1.2',
      aceitaTermos: true,
    });
  });

  it('sends the optional registration number and photo of a professor', async () => {
    vi.mocked(authService.register).mockResolvedValue(registered);
    const { user } = renderApp('/cadastro?perfil=professor');

    await fillCommonFields(user, 'carlos@uefs.br');
    await user.type(screen.getByLabelText('Matrícula (opcional)'), '19990001');
    await user.upload(screen.getByLabelText('Foto de perfil'), photo);
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    await screen.findByRole('heading', { name: 'Confirmar e-mail' });
    expect(authService.register).toHaveBeenCalledWith(
      expect.objectContaining({ matricula: '19990001', foto: photo }),
    );
  });

  it('still validates a registration number a professor chose to fill', async () => {
    const { user } = renderApp('/cadastro?perfil=professor');

    await fillCommonFields(user, 'carlos@uefs.br');
    await user.type(screen.getByLabelText('Matrícula (opcional)'), '1999');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(screen.getByText('A matrícula deve conter exatamente 8 dígitos.')).toBeInTheDocument();
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('previews the chosen photo and lets the student replace it', async () => {
    const { user } = renderApp('/cadastro?perfil=aluno');

    await user.upload(await screen.findByLabelText('Foto de perfil'), photo);

    const button = await screen.findByRole('button', { name: 'Trocar foto de perfil' });

    await waitFor(() =>
      expect(button.querySelector('img')).toHaveAttribute('src', expect.stringMatching(/^data:/)),
    );
  });

  it('asks the student for a photo before submitting', async () => {
    const { user } = renderApp('/cadastro?perfil=aluno');

    await fillCommonFields(user, 'ana@discente.uefs.br');
    await user.type(screen.getByLabelText('Matrícula'), '20240001');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(screen.getByText('Envie uma foto sua.')).toBeInTheDocument();
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('refuses a photo in an unsupported format', async () => {
    const { user } = renderApp('/cadastro?perfil=aluno');
    const svg = new File(['<svg/>'], 'ana.svg', { type: 'image/svg+xml' });

    await fillCommonFields(user, 'ana@discente.uefs.br');
    await user.type(screen.getByLabelText('Matrícula'), '20240001');
    fireEvent.change(screen.getByLabelText('Foto de perfil'), { target: { files: [svg] } });
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(screen.getByText('A foto deve ser uma imagem JPEG, PNG ou WebP.')).toBeInTheDocument();
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('shows the API conflict message', async () => {
    vi.mocked(authService.register).mockRejectedValue(
      new ApiError(409, ['Já existe uma conta cadastrada com este e-mail.']),
    );
    const { user } = renderApp('/cadastro?perfil=professor');

    await fillCommonFields(user, 'carlos@uefs.br');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Já existe uma conta cadastrada com este e-mail.',
    );
  });

  it('blocks registration when terms checkbox is not checked and displays notice only upon submit attempt', async () => {
    const { user } = renderApp('/cadastro?perfil=professor');

    await user.type(await screen.findByLabelText('Nome completo'), 'Ana Souza');
    await user.type(screen.getByLabelText('Email Institucional'), 'carlos@uefs.br');
    await user.type(screen.getByLabelText('Senha'), 'senha-secreta');
    await user.type(screen.getByLabelText('Confirmar a Senha'), 'senha-secreta');

    const submitButton = screen.getByRole('button', { name: 'Criar conta' });
    expect(
      screen.queryByText(/o cadastro só pode ser realizado se você marcar que leu e concorda/i),
    ).not.toBeInTheDocument();

    await user.click(submitButton);

    expect(
      await screen.findByText(
        /o cadastro só pode ser realizado se você marcar que leu e concorda/i,
      ),
    ).toBeInTheDocument();
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('renders unified terms and privacy checkbox with notice appearing upon submit attempt and plain email', async () => {
    const { user } = renderApp('/cadastro?perfil=professor');

    expect(
      screen.queryByText(/o cadastro só pode ser realizado se você marcar que leu e concorda/i),
    ).not.toBeInTheDocument();

    const checkbox = screen.getByRole('checkbox', {
      name: /eu li e concordo com os termos de uso e política de privacidade/i,
    });
    expect(checkbox).toBeInTheDocument();
    expect(checkbox).not.toBeChecked();

    const submitButton = screen.getByRole('button', { name: 'Criar conta' });

    await user.click(
      screen.getByRole('button', { name: 'Termos de Uso e Política de Privacidade' }),
    );
    expect(
      screen.getByRole('heading', { name: 'Termos de Uso e Política de Privacidade' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/é uma aplicação web experimental, sem fins lucrativos/i),
    ).toBeInTheDocument();
    expect(await screen.findByText(/contato\.pbl360@gmail\.com/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /contato\.pbl360@gmail\.com/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(
      screen.queryByRole('heading', { name: 'Termos de Uso e Política de Privacidade' }),
    ).not.toBeInTheDocument();

    await user.click(submitButton);
    expect(
      await screen.findByText(
        /o cadastro só pode ser realizado se você marcar que leu e concorda/i,
      ),
    ).toBeInTheDocument();

    await user.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(
      screen.queryByText(/o cadastro só pode ser realizado se você marcar que leu e concorda/i),
    ).not.toBeInTheDocument();
  });

  it('reloads current term, unchecks acceptance and updates displayed version on 409 term conflict', async () => {
    vi.spyOn(commitmentTermsService, 'getCurrentTerm')
      .mockResolvedValueOnce({
        versao: '1.2',
        titulo: 'Termos v1.2',
        texto: '### 1. Regras v1.2\n\nTexto da versão 1.2.',
      })
      .mockResolvedValueOnce({
        versao: '1.3',
        titulo: 'Termos v1.3',
        texto: '### 1. Regras v1.3\n\nTexto atualizado da versão 1.3.',
      });
    vi.mocked(authService.register)
      .mockRejectedValueOnce(
        new ApiError(409, ['A versão dos termos enviada não corresponde à versão vigente.']),
      )
      .mockResolvedValueOnce(registered);

    const { user } = renderApp('/cadastro?perfil=professor');
    await fillCommonFields(user, 'carlos@uefs.br');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(
      await screen.findByText(/os termos de uso e política de privacidade foram atualizados/i),
    ).toBeInTheDocument();
    const checkbox = screen.getByRole('checkbox', {
      name: /eu li e concordo com os termos de uso e política de privacidade/i,
    });
    expect(checkbox).not.toBeChecked();

    await user.click(
      screen.getByRole('button', { name: 'Termos de Uso e Política de Privacidade' }),
    );
    expect(await screen.findByText(/texto atualizado da versão 1\.3/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fechar' }));

    await user.click(checkbox);
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByRole('heading', { name: 'Confirmar e-mail' })).toBeInTheDocument();
    expect(authService.register).toHaveBeenLastCalledWith(
      expect.objectContaining({
        versaoTermo: '1.3',
        aceitaTermos: true,
      }),
    );
  });

  it('disables submit without fallback when loading terms fails and enables after retry', async () => {
    vi.spyOn(commitmentTermsService, 'getCurrentTerm')
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        versao: '1.2',
        titulo: 'Termos v1.2',
        texto: '### 1. Regras v1.2\n\nTermos carregados na nova tentativa.',
      });

    const { user } = renderApp('/cadastro?perfil=professor');

    expect(
      await screen.findByText(
        /não foi possível carregar os termos de uso e política de privacidade/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Criar conta' })).toBeEnabled();
    });
  });
});
