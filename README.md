PBL360

Monorepo do PBL360, com uma API em NestJS + TypeORM + PostgreSQL e uma SPA em React + TypeScript + TailwindCSS.

Aplicação em produção: pbl360.vercel.app

Sumário

• Stack e ferramentas
• Estrutura do repositório
• Pré-requisitos
• Instalação passo a passo
• Comandos disponíveis
• Banco de dados
• Testes
• Qualidade de código
• Fluxo de contribuição
• Convenções
• Problemas comuns
• Documentação complementar

Stack e ferramentas

Camada	Tecnologia	Uso no projeto
Backend	NestJS	API REST (Clean Architecture + DDD)
ORM	TypeORM	Mapeamento das entidades e migrations
Banco de dados	PostgreSQL 17	Persistência, rodando via Docker
Frontend	React + TypeScript	SPA
Build do front	Vite	Dev server e build de produção
Estilo	TailwindCSS	Estilização dos componentes
Testes E2E	Playwright (front) e NestJS + Postgres	Testes ponta a ponta das duas aplicações
Qualidade	ESLint, Prettier, Husky, lint-staged	Lint, formatação e hooks de git
CI	GitHub Actions	Lint, testes e build a cada push e PR
Infra local	Docker Compose, Adminer	Subir o banco e inspecioná-lo pelo navegador

Estrutura do repositório

PBL360/
├── CONVENTIONS.md             # idioma, commits, branches, limites de tamanho
├── .github/workflows/ci.yml   # CI: lint + testes + build a cada push/PR
├── .husky/                    # hooks de git (commit-msg, pre-commit, pre-push)
├── backend/                   # API NestJS (Clean Architecture + DDD)
├── frontend/                  # SPA React + Vite + TailwindCSS
├── docker/postgres/init/      # scripts SQL executados na criação do banco
├── docker-compose.yml         # PostgreSQL + Adminer
└── package.json               # scripts do monorepo, husky e lint-staged

Pré-requisitos

Instale antes de começar:

Ferramenta	Versão	Como conferir	Download
Node.js	22 LTS (mínimo 20.19, veja .nvmrc)	node -v	nodejs.org
npm	vem junto com o Node	npm -v
Git	qualquer versão recente	git --version	git-scm.com
Docker	qualquer versão recente	docker -v	docker.com
Docker Compose	v2 (comando docker compose)	docker compose version	já vem com o Docker Desktop

Dica: com o nvm instalado, basta rodar nvm use na raiz do projeto para usar a versão do .nvmrc.

Recomendado no editor (VS Code): extensões ESLint, Prettier e Tailwind CSS IntelliSense.

Instalação passo a passo

1. Clonar o repositório

git clone <url-do-repositorio>
cd PBL360

2. Instalar as dependências

npm run install:all

Esse comando instala as dependências da raiz, do backend e do frontend. Ele também instala os hooks do Husky (script prepare).

3. Criar os arquivos de ambiente

cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
Arquivo	Para que serve
.env	Credenciais e portas do PostgreSQL e do Adminer
backend/.env	Configuração da API (conexão com o banco etc.)
frontend/.env	Configuração da SPA (URL da API etc.)

Os valores padrão dos .env.example já funcionam para desenvolvimento local.

4. Subir o banco de dados

npm run db:up

Confira se os containers estão de pé:

docker compose ps

O Adminer fica em http://localhost:8080.

5. Rodar as aplicações

Em dois terminais separados:

# terminal 1
npm run dev:backend      # API em http://localhost:3000/api
# terminal 2
npm run dev:frontend     # SPA em http://localhost:5173

6. Verificar

• Abra http://localhost:5173 e veja se a SPA carrega.
• Abra http://localhost:3000/api e veja se a API responde.

Se algo não subir, veja Problemas comuns ou o passo a passo detalhado em
backend/README.md e
frontend/README.md.

Comandos disponíveis

Todos rodam a partir da raiz.

Instalação e banco

Comando	O que faz
npm run install:all	Instala dependências da raiz, do backend e do frontend
npm run db:up	Sobe o PostgreSQL e o Adminer via Docker Compose
npm run db:down	Derruba os containers (os dados são mantidos)
npm run db:reset	Derruba os containers e apaga o volume de dados

Desenvolvimento

Comando	O que faz
npm run dev:backend	API em modo watch
npm run dev:frontend	Dev server do Vite

Qualidade e testes

Comando	O que faz
npm run lint	ESLint no backend e no frontend
npm run format	Prettier no backend e no frontend
npm run test	Testes unitários do backend e do frontend
npm run test:e2e:backend	Testes E2E do backend (NestJS contra PostgreSQL real)
npm run test:e2e:frontend	Testes E2E do frontend com Playwright (headless)
npm run test:e2e:frontend:ui	Interface visual do Playwright (UI Mode)
npm run prepare	Reinstala os hooks do Husky

Banco de dados

O docker-compose.yml sobe dois serviços:

Serviço	Porta padrão	Descrição
postgres	5432	PostgreSQL 17 (volume pbl360-postgres-data)
adminer	8080	Cliente web para inspecionar o banco

Credenciais e portas vêm do .env da raiz (veja .env.example).

Arquivos .sql colocados em docker/postgres/init/ são executados uma única vez, na primeira criação do volume. Para rodá-los de novo, use npm run db:reset (isso apaga todos os dados locais).

Migrations do TypeORM: veja backend/README.md.

Testes

Toda feature entra com teste, unitário ou e2e.

Aplicação	Unitário	E2E
Backend	ao lado do código testado	backend/test/
Frontend	ao lado do arquivo testado	frontend/e2e/ (Playwright)

Os testes E2E do backend precisam do banco rodando (npm run db:up).

Qualidade de código

O repositório não depende de disciplina manual: formatação e lint são automáticos.

Etapa	O que acontece
commit-msg	Valida o formato da mensagem de commit
pre-commit	Roda lint-staged: só os arquivos staged passam por eslint --fix e prettier --write
pre-push	Roda eslint e prettier --check nas duas aplicações; se algo estiver fora do padrão, o push é abortado
CI	A cada push e PR, em qualquer branch (detalhes abaixo)

CI (GitHub Actions):

• backend: lint, checagem de formatação, testes unitários com cobertura, testes e2e (contra um PostgreSQL real) e build;
• frontend: lint, checagem de formatação, type-check, testes e build.

Fluxo de contribuição

1. Pegue (ou crie) uma issue no GitHub.
2. Atualize a main e crie a branch:
git checkout main
git pull
git checkout -b feat/#50-create-evaluation-module
3. Desenvolva com testes.
4. Rode localmente antes de subir:
npm run lint
npm run test
5. Faça commits no padrão:
git commit -m "feat(#50): create evaluation module"
6. Faça o push e abra um pull request para a main.
7. Espere a CI ficar verde e a revisão aprovar antes do merge.

Convenções

O detalhe completo está em CONVENTIONS.md. O essencial:

Idioma: código, comentários e commits em inglês; contrato da API (rotas, campos do JSON, mensagens), documentação e textos de tela em português. No backend, a tradução acontece na borda, no DTO e no controller.

Commits: em inglês, no formato <tipo>(#<issue>): <mensagem>, no imperativo e sem ponto final.

feat(#50): create a new module
fix(#72): prevent duplicate enrollment on concurrent requests

Branches: <tipo>/#<issue>-<descrição-em-inglês>, ex.: feat/#50-create-evaluation-module. A main é protegida: toda mudança entra por pull request com a CI verde.

Limites de tamanho (verificados pelo ESLint, então quebram o push e a CI):

	Backend	Frontend
Linhas por função	20	50
Linhas por arquivo	200	250

Problemas comuns

Sintoma	Causa provável	Solução
port is already allocated ao rodar db:up	Porta 5432 ou 8080 já em uso	Pare o serviço que usa a porta ou mude a porta no .env
API não conecta no banco	Container parado ou .env diferente	docker compose ps e confira se backend/.env bate com .env
Scripts de docker/postgres/init/ não rodaram	O volume já existia	npm run db:reset (apaga os dados locais)
Commit abortado pelo hook	Mensagem fora do padrão	Use <tipo>(#<issue>): <mensagem>
Push abortado	Lint ou formatação com erro	npm run format e npm run lint, corrija e tente de novo
Hooks não executam	Husky não instalado	npm run prepare
Erro de versão do Node	Node abaixo de 20.19	nvm use ou instale o Node 22 LTS

Documentação complementar

Documento	Conteúdo
CONVENTIONS.md	Idioma, commits, branches e limites de tamanho
backend/README.md	Setup da API, migrations, testes
backend/ARCHITECTURE.md	Clean Architecture, DDD e código limpo no back
frontend/README.md	Setup da SPA, variáveis de ambiente
frontend/ARCHITECTURE.md	Organização de componentes e código limpo