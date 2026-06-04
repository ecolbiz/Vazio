# AudioLog

Plataforma SaaS multiempresa para gravação de áudio em campo, transcrição automática via IA e revisão estruturada de dados em painel web.

## Objetivo

Permitir que empresas gravem chamadas, visitas ou atendimentos no celular, transcrevam automaticamente o conteúdo e extraiam campos estruturados (data, cliente, atividade, valores etc.) para revisão e auditoria — com envio automático para sistemas externos via webhook.

O sistema é comercializado no modelo SaaS: cada empresa tem seus próprios usuários, CPCs e gravações totalmente isolados. O super-administrador da plataforma gerencia todas as empresas e pode configurar o provedor de IA por empresa.

---

## Arquitetura

```
Audio-log/
├── api/        Node.js + Express + Prisma + PostgreSQL
├── web/        React + Vite  (painel de revisão e administração)
└── mobile/     React Native + Expo  (gravação em campo)
```

---

## Funcionalidades

### Mobile (Expo)
- Login com e-mail e senha
- Gravação de áudio (expo-av) com envio imediato para a API
- Lista de gravações pessoais com status de transcrição
- Badge "Auditado" e botão "Ocultar" para gravações já revisadas
- Toggle para exibir gravações ocultas
- Guia de CPCs associados ao usuário (palavras-chave a mencionar durante a gravação)

### Web — Usuário / Admin
- **Gravações**: lista pessoal com player, status, filtro de ocultas, botão Desocultar
- **Modal de transcrição**: edição de campos estruturados, seleção de CPC, normalização por IA, auditoria, envio via webhook com resultado exibido em tela
- **Transcrições** (admin): visão consolidada de todos os registros com filtros de auditoria
- **Configurações** (admin): CPCs com tipos de campo e webhook, e configuração do provedor de IA da empresa
- **Usuários** (admin): cadastro, edição, desativação/reativação, associação de CPCs

### Web — Super-Admin
- **Dashboard**: estatísticas por empresa e por período (dia/semana/mês/trimestre/semestre/ano) com gráfico de evolução de uso
- **Empresas**: criação de empresas com primeiro admin, ativação/desativação, lista de usuários por empresa
- **Configurações**: provedor global da plataforma, status das chaves de API, configuração de provedor por empresa (Plataforma ou Próprio com chaves individuais)

### API (Node.js + Express)
- Autenticação JWT (7 dias), payload inclui `companyId` e `role`
- Upload e transcrição assíncrona de áudios
- Extração de campos estruturados por palavras-chave do CPC
- Normalização de campos via LLM (Groq ou OpenAI)
- Despacho de dados para webhooks externos com template configurável
- Controle de acesso: `USER`, `ADMIN`, `SUPER_ADMIN`
- Isolamento total por empresa: todas as queries filtram `companyId`
- Auditoria completa (audit/unaudit) com registro de usuário e timestamp

---

## Modelo multiempresa e roles

| Role | Acesso |
|---|---|
| `USER` | Suas próprias gravações e transcrições |
| `ADMIN` | Toda a empresa: gravações, transcrições, CPCs, usuários, configurações |
| `SUPER_ADMIN` | Todas as empresas: dashboard, gestão, configuração da plataforma |

- SUPER_ADMIN não pertence a nenhuma empresa e tem telas próprias
- Ao **desativar** um usuário, o `@` do e-mail é substituído por `#` (libera o endereço para reuso)
- Para **reativar**, é obrigatório informar um novo e-mail que não esteja em uso

---

## Provedores de IA

Cada empresa pode usar o provedor da plataforma ou configurar o próprio:

| Função | Groq | OpenAI |
|---|---|---|
| Transcrição de áudio | `whisper-large-v3-turbo` | `whisper-1` |
| Normalização de campos | `llama-3.3-70b-versatile` | `gpt-4o-mini` |

**Modo Plataforma** — usa as chaves do `.env` da API (padrão).  
**Modo Próprio** — a empresa define suas próprias chaves, armazenadas criptografadas no banco (AES-256-GCM).

O provedor padrão da plataforma é **Groq** (mais rápido e gratuito para volumes moderados).

---

## Modelo de dados

| Modelo | Descrição |
|---|---|
| `Company` | Empresa assinante com modo de provedor e chaves criptografadas |
| `User` | Usuários com perfil `USER`, `ADMIN` ou `SUPER_ADMIN`, vinculados a uma empresa |
| `Audio` | Arquivo de áudio, tamanho, status de transcrição, flag `hidden`, `companyId` |
| `Transcription` | Texto completo, campos extraídos (JSON), CPC vinculado, dados de auditoria |
| `KeywordSet` (CPC) | Conjunto de palavras-chave tipadas com webhook configurável, por empresa |
| `UserKeywordSet` | Associação N:N entre usuários e CPCs |
| `AuditLog` | Log de criação, edição e exclusão com `oldValue`/`newValue` |

### Tipos de campo nos CPCs
`String` · `Integer` · `Decimal` · `Date` · `Time` · `Datetime` · `Dropdown`

---

## Fluxo principal

```
1. Usuário faz login no app mobile
2. Consulta os CPCs atribuídos como guia para o que mencionar
3. Grava o áudio (chamada, visita, atendimento)
4. O áudio é enviado para POST /api/audios
5. A API transcreve com Whisper (provedor efetivo da empresa)
6. Os campos são extraídos por palavras-chave do CPC associado
7. No painel web, o revisor abre a transcrição, corrige campos e normaliza via IA
8. Marca como "Audit Feito" — gravação fica bloqueada para edição
9. Opcionalmente envia os dados para um sistema externo via webhook configurado no CPC
```

---

## Instalação e configuração

### Pré-requisitos
- Node.js 20+
- PostgreSQL 16+

```bash
# macOS com Homebrew
brew install node postgresql@16
brew services start postgresql@16
```

### Banco de dados

```bash
createdb audiolog_dev
```

### API

```bash
cd api
cp .env.example .env   # edite as variáveis abaixo
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run dev            # sobe em http://localhost:3000
```

#### Variáveis de ambiente (`api/.env`)

```env
PORT=3000
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/audiolog_dev"
JWT_SECRET="troque-este-segredo"

# Provedor global: "groq" (padrão) ou "openai"
TRANSCRIPTION_PROVIDER=groq
GROQ_API_KEY="gsk_..."
OPENAI_API_KEY="sk-..."     # necessário apenas se usar openai

# Chave de criptografia para as chaves de API das empresas no banco
# Gere com: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
ENCRYPTION_KEY="64-chars-hex"
```

### Web

```bash
cd web
npm install
npm run dev   # sobe em http://localhost:5173
```

### Mobile

```bash
cd mobile/AudioLog
npm install
npx expo start
```

Escaneie o QR code com o app **Expo Go** (iOS/Android) ou rode em emulador.

---

## Endpoints — Usuário e Admin

### Auth
| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/auth/register` | Cadastro |
| POST | `/api/auth/login` | Login → JWT |
| GET | `/api/auth/me` | Dados do usuário logado |

### Áudios
| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/audios` | Upload de áudio |
| GET | `/api/audios/mine` | Gravações do usuário (`?showHidden=true`) |
| DELETE | `/api/audios/:id` | Remove gravação (não auditada) |
| PATCH | `/api/audios/:id/hide` | Oculta gravação |
| PATCH | `/api/audios/:id/unhide` | Desoculta gravação |

### Transcrição
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/audios/:id/transcription` | Lê transcrição |
| PATCH | `/api/audios/:id/transcription` | Salva campos editados |
| POST | `/api/audios/:id/transcription/apply` | Aplica CPC e extrai campos |
| POST | `/api/audios/:id/transcription/normalize` | Normaliza campos via IA |
| POST | `/api/audios/:id/transcription/audit` | Marca como auditado |
| DELETE | `/api/audios/:id/transcription/audit` | Remove auditoria |
| POST | `/api/audios/:id/transcription/dispatch` | Envia via webhook |

### CPCs (admin)
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/keyword-sets` | Lista todos |
| GET | `/api/keyword-sets/mine` | Lista associados ao usuário logado |
| POST | `/api/keyword-sets` | Cria CPC |
| PATCH | `/api/keyword-sets/:id` | Atualiza CPC |
| DELETE | `/api/keyword-sets/:id` | Remove CPC |

### Usuários (admin)
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/admin/users` | Lista usuários da empresa |
| POST | `/api/admin/users` | Cria usuário |
| PATCH | `/api/admin/users/:id` | Atualiza / desativa / reativa |
| DELETE | `/api/admin/users/:id` | Remove usuário |
| PUT | `/api/admin/users/:id/keyword-sets` | Define CPCs do usuário |

### Configurações
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/settings` | Configurações do provedor (inclui config da empresa para ADMIN) |
| PATCH | `/api/settings/provider` | Altera provedor global (SUPER_ADMIN) |
| PATCH | `/api/settings/company` | Altera modo/provedor/chaves da empresa (ADMIN) |
| GET | `/api/settings/openai-credits` | Consulta créditos OpenAI |

### Admin — gravações
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/admin/audios` | Busca todas as gravações da empresa (`?q=&audited=yes\|no`) |
| PATCH | `/api/admin/audios/:id` | Atualiza campos estruturados |

---

## Endpoints — Super-Admin

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/super-admin/stats` | Estatísticas por empresa e período |
| GET | `/api/super-admin/companies` | Lista todas as empresas |
| POST | `/api/super-admin/companies` | Cria empresa + primeiro admin |
| PATCH | `/api/super-admin/companies/:id` | Atualiza nome ou status da empresa |
| GET | `/api/super-admin/companies/:id/users` | Lista usuários de uma empresa |
| GET | `/api/super-admin/companies/:id/config` | Lê config de provedor da empresa |
| PATCH | `/api/super-admin/companies/:id/config` | Atualiza provedor/chaves de uma empresa |

---

## Webhook

Cada CPC pode ter um webhook configurado com:
- URL e método HTTP (POST, PUT, PATCH)
- Autenticação: Bearer, Basic ou API Key
- Headers extras (JSON)
- Template do body em JSON com tokens `{{NOME_DO_CAMPO}}`

Tokens especiais disponíveis no template:

| Token | Descrição |
|---|---|
| `{{NOME_DO_CAMPO}}` | Qualquer campo extraído do CPC |
| `{{__audioId__}}` | ID interno do áudio |
| `{{__recordedAt__}}` | Data/hora da gravação |
| `{{__recordedBy__}}` | Nome do usuário que gravou |
| `{{__auditedAt__}}` | Data/hora da auditoria |
| `{{__auditedBy__}}` | Nome do auditor |
