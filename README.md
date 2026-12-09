# PBL360

Monorepo do PBL360, com uma API em **NestJS + TypeORM + PostgreSQL** e uma SPA em **React + TypeScript + TailwindCSS**.

**Aplicação em produção:** [pbl360.vercel.app](https://pbl360.vercel.app)

## Sumário

- [Stack e ferramentas](#stack-e-ferramentas)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Pré-requisitos](#pré-requisitos)
- [Instalação passo a passo](#instalação-passo-a-passo)
- [Comandos disponíveis](#comandos-disponíveis)
- [Banco de dados](#banco-de-dados)
- [Testes](#testes)
- [Qualidade de código](#qualidade-de-código)
- [Fluxo de contribuição](#fluxo-de-contribuição)
- [Convenções](#convenções)
- [Problemas comuns](#problemas-comuns)
- [Documentação complementar](#documentação-complementar)
- [Licença](#licença)

## Stack e ferramentas

| Camada         | Tecnologia                             | Uso no projeto                               |
| -------------- | -------------------------------------- | -------------------------------------------- |
| Backend        | NestJS                                 | API REST (Clean Architecture + DDD)          |
| ORM            | TypeORM                                | Mapeamento das entidades e migrations        |
| Banco de dados | PostgreSQL 17                          | Persistência, rodando via Docker             |
| Frontend       | React + TypeScript                     | SPA                                          |
| Build do front | Vite                                   | Dev server e build de produção               |
| Estilo         | TailwindCSS                            | Estilização dos componentes                  |
| Testes E2E     | Playwright (front) e NestJS + Postgres | Testes ponta a ponta das duas aplicações     |
| Qualidade      | ESLint, Prettier, Husky, lint-staged   | Lint, formatação e hooks de git              |
| CI             | GitHub Actions                         | Lint, testes e build a cada push e PR        |
| Infra local    | Docker Compose, Adminer                | Subir o banco e inspecioná-lo pelo navegador |

## Estrutura do repositório

    PBL360/
    ├── CONVENTIONS.md             # idioma, commits, branches, limites de tamanho
    ├── .github/workflows/ci.yml   # CI: lint + testes + build a cada push/PR
    ├── .husky/                    # hooks de git (commit-msg, pre-commit, pre-push)
    ├── backend/                   # API NestJS (Clean Architecture + DDD)
    ├── frontend/                  # SPA React + Vite + TailwindCSS
    ├── docker/postgres/init/      # scripts SQL executados na criação do banco
    ├── docker-compose.yml         # PostgreSQL + Adminer
    └── package.json               # scripts do monorepo, husky e lint-staged

## Pré-requisitos

| Ferramenta     | Versão                               | Como conferir            | Download                                          |
| -------------- | ------------------------------------ | ------------------------ | ------------------------------------------------- |
| Node.js        | 22 LTS (mínimo 20.19, veja `.nvmrc`) | `node -v`                | [nodejs.org](https://nodejs.org/)                 |
| npm            | vem junto com o Node                 | `npm -v`                 |                                                   |
| Git            | qualquer versão recente              | `git --version`          | [git-scm.com](https://git-scm.com/)               |
| Docker         | qualquer versão recente              | `docker -v`              | [docker.com](https://www.docker.com/get-started/) |
| Docker Compose | v2 (comando `docker compose`)        | `docker compose version` | já vem com o Docker Desktop                       |

Dica: com o [nvm](https://github.com/nvm-sh/nvm) instalado, basta rodar `nvm use` na raiz do projeto.

## Instalação passo a passo

### 1. Clonar o repositório

    git clone <url-do-repositorio>
    cd PBL360

### 2. Instalar as dependências

    npm run install:all

Instala as dependências da raiz, do backend e do frontend, e também os hooks do Husky.

### 3. Criar os arquivos de ambiente

    cp .env.example .env
    cp backend/.env.example backend/.env
    cp frontend/.env.example frontend/.env

| Arquivo         | Para que serve                                  |
| --------------- | ----------------------------------------------- |
| `.env`          | Credenciais e portas do PostgreSQL e do Adminer |
| `backend/.env`  | Configuração da API (conexão com o banco etc.)  |
| `frontend/.env` | Configuração da SPA (URL da API etc.)           |

### 4. Subir o banco de dados

    npm run db:up
    docker compose ps

O Adminer fica em http://localhost:8080.

### 5. Rodar as aplicações (em terminais separados)

    npm run dev:backend      # API em http://localhost:3000/api
    npm run dev:frontend     # SPA em http://localhost:5173

### 6. Verificar

- Abra http://localhost:5173 e veja se a SPA carrega.
- Abra http://localhost:3000/api e veja se a API responde.

Se algo não subir, veja [Problemas comuns](#problemas-comuns), [backend/README.md](backend/README.md#setup-passo-a-passo) e [frontend/README.md](frontend/README.md#setup-passo-a-passo).

## Comandos disponíveis

| Comando                        | O que faz                                              |
| ------------------------------ | ------------------------------------------------------ |
| `npm run install:all`          | Instala dependências da raiz, do backend e do frontend |
| `npm run db:up`                | Sobe o PostgreSQL e o Adminer via Docker Compose       |
| `npm run db:down`              | Derruba os containers (os dados são mantidos)          |
| `npm run db:reset`             | Derruba os containers **e apaga o volume** de dados    |
| `npm run dev:backend`          | API em modo watch                                      |
| `npm run dev:frontend`         | Dev server do Vite                                     |
| `npm run lint`                 | ESLint no backend e no frontend                        |
| `npm run format`               | Prettier no backend e no frontend                      |
| `npm run test`                 | Testes unitários do backend e do frontend              |
| `npm run test:e2e:backend`     | Testes E2E do backend (NestJS contra PostgreSQL real)  |
| `npm run test:e2e:frontend`    | Testes E2E do frontend com Playwright (headless)       |
| `npm run test:e2e:frontend:ui` | Interface visual do Playwright (UI Mode)               |
| `npm run prepare`              | Reinstala os hooks do Husky                            |

## Banco de dados

| Serviço    | Porta padrão | Descrição                                     |
| ---------- | ------------ | --------------------------------------------- |
| `postgres` | `5432`       | PostgreSQL 17 (volume `pbl360-postgres-data`) |
| `adminer`  | `8080`       | Cliente web para inspecionar o banco          |

Credenciais e portas vêm do `.env` da raiz. Arquivos `.sql` em `docker/postgres/init/` são executados **uma única vez**, na primeira criação do volume. Para rodá-los de novo, use `npm run db:reset` (apaga os dados locais).

## Testes

Toda feature entra com teste, unitário ou e2e.

| Aplicação | Unitário                   | E2E                          |
| --------- | -------------------------- | ---------------------------- |
| Backend   | ao lado do código testado  | `backend/test/`              |
| Frontend  | ao lado do arquivo testado | `frontend/e2e/` (Playwright) |

## Qualidade de código

| Etapa        | O que acontece                                                                   |
| ------------ | -------------------------------------------------------------------------------- |
| `commit-msg` | Valida o formato da mensagem de commit                                           |
| `pre-commit` | `lint-staged`: arquivos _staged_ passam por `eslint --fix` e `prettier --write`  |
| `pre-push`   | `eslint` e `prettier --check` nas duas aplicações; se falhar, o push é abortado  |
| CI           | A cada push e PR: lint, formatação, testes (unitários e e2e), type-check e build |

## Fluxo de contribuição

1. Pegue (ou crie) uma issue no GitHub.
2. Crie a branch a partir da `main`: `git checkout -b feat/#50-create-evaluation-module`
3. Desenvolva com testes e rode `npm run lint` e `npm run test`.
4. Faça commits no padrão: `feat(#50): create evaluation module`
5. Faça o push, abra um pull request e espere a CI ficar verde antes do merge.

## Convenções

O detalhe completo está em **[CONVENTIONS.md](CONVENTIONS.md)**.

**Idioma:** código, comentários e commits em **inglês**; contrato da API, documentação e textos de tela em **português**.

**Commits:** `<tipo>(#<issue>): <mensagem>`, no imperativo e sem ponto final.

**Branches:** `<tipo>/#<issue>-<descrição-em-inglês>`. A `main` é protegida.

|                    | Backend | Frontend |
| ------------------ | ------- | -------- |
| Linhas por função  | 20      | 50       |
| Linhas por arquivo | 200     | 250      |

## Problemas comuns

| Sintoma                                        | Solução                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| `port is already allocated` ao rodar `db:up`   | Pare o serviço que usa a porta 5432/8080 ou mude a porta no `.env` |
| API não conecta no banco                       | `docker compose ps` e confira se `backend/.env` bate com `.env`    |
| Scripts de `docker/postgres/init/` não rodaram | `npm run db:reset` (apaga os dados locais)                         |
| Commit abortado pelo hook                      | Use o formato `<tipo>(#<issue>): <mensagem>`                       |
| Push abortado                                  | `npm run format` e `npm run lint`, corrija e tente de novo         |
| Hooks não executam                             | `npm run prepare`                                                  |
| Erro de versão do Node                         | `nvm use` ou instale o Node 22 LTS                                 |

## Documentação complementar

| Documento                                            | Conteúdo                                       |
| ---------------------------------------------------- | ---------------------------------------------- |
| [CONVENTIONS.md](CONVENTIONS.md)                     | Idioma, commits, branches e limites de tamanho |
| [backend/README.md](backend/README.md)               | Setup da API, migrations, testes               |
| [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md)   | Clean Architecture, DDD e código limpo no back |
| [frontend/README.md](frontend/README.md)             | Setup da SPA, variáveis de ambiente            |
| [frontend/ARCHITECTURE.md](frontend/ARCHITECTURE.md) | Organização de componentes e código limpo      |

## Licença

Este projeto está sob a licença descrita no arquivo [LICENSE](LICENSE).
