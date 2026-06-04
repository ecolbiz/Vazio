# AudioLog

Plataforma para gravação de áudio em campo, transcrição automática via IA e revisão estruturada de dados em dashboard web.

## Objetivo

Permitir que equipes gravem chamadas, visitas ou atendimentos no celular, transcrevam automaticamente o conteúdo e extraiam campos estruturados (data, cliente, atividade, valores etc.) para revisão e auditoria — com envio automático para sistemas externos via webhook.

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

### Web (React + Vite)
- **Gravações**: lista pessoal com player, status, filtro de ocultas, abertura do modal de transcrição
- **Modal de transcrição**: edição de campos estruturados, seleção de CPC, normalização por IA, auditoria e envio via webhook
- **Log de transcrições** (admin): visão consolidada de todos os registros com filtros de auditoria
- **Configurações** (admin): gerenciamento de CPCs (conjuntos de palavras-chave) com tipos de campo, webhook por CPC
- **Usuários** (admin): cadastro, edição, troca de senha, definição de perfil e associação de CPCs

### API (Node.js + Express)
- Autenticação JWT (7 dias)
- Upload e transcrição assíncrona de áudios
- Extração de campos estruturados por palavras-chave
- Normalização de campos via LLM (Groq ou OpenAI)
- Despacho de dados para webhooks externos com template configurável
- Controle de acesso: perfis `USER` e `ADMIN`
- Auditoria completa (audit/unaudit) com registro de usuário e timestamp

---

## Provedores de IA

O sistema suporta dois provedores, configuráveis via variável de ambiente:

| Função | Groq | OpenAI |
|---|---|---|
| Transcrição de áudio | `whisper-large-v3-turbo` | `whisper-1` |
| Normalização de campos | `llama-3.3-70b-versatile` | `gpt-4o-mini` |

O provedor padrão é **Groq** (mais rápido e gratuito para volumes moderados).  
Para usar OpenAI, defina `TRANSCRIPTION_PROVIDER=openai` no `.env`.

https://platform.openai.com/api-keys
https://console.groq.com/keys user eduardo.silva2532@gmail.com
---

## Modelo de dados

| Modelo | Descrição |
|---|---|
| `User` | Usuários autenticados com perfil `USER` ou `ADMIN` |
| `Audio` | Arquivo de áudio, status de transcrição, flag `hidden` |
| `Transcription` | Texto completo, campos extraídos (JSON), CPC vinculado, dados de auditoria |
| `KeywordSet` (CPC) | Conjunto de palavras-chave tipadas com webhook configurável |
| `UserKeywordSet` | Associação N:N entre usuários e CPCs |
| `AuditLog` | Log de criação, edição e exclusão com `oldValue`/`newValue` |

### Tipos de campo suportados nos CPCs
`String` · `Integer` · `Decimal` · `Date` · `Time` · `Datetime` · `Dropdown`

---

## Fluxo principal

```
1. Usuário faz login no app mobile
2. Grava o áudio (chamada, visita, atendimento)
3. O áudio é enviado para POST /api/audios
4. A API transcreve com Whisper (Groq ou OpenAI)
5. Os campos são extraídos por palavras-chave do CPC associado
6. No painel web, o revisor abre a transcrição, corrige campos e normaliza via IA
7. Marca como "Audit Feito" — gravação fica bloqueada para edição
8. Opcionalmente envia os dados para um sistema externo via webhook configurado no CPC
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

# Provedor de IA: "groq" (padrão) ou "openai"
TRANSCRIPTION_PROVIDER=groq
GROQ_API_KEY="gsk_..."
OPENAI_API_KEY="sk-..."     # necessário apenas se usar openai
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

## Endpoints principais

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
| PATCH | `/api/audios/:id/hide` | Oculta gravação auditada |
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
| GET | `/api/admin/users` | Lista usuários |
| POST | `/api/admin/users` | Cria usuário |
| PATCH | `/api/admin/users/:id` | Atualiza usuário |
| DELETE | `/api/admin/users/:id` | Remove usuário |
| PUT | `/api/admin/users/:id/keyword-sets` | Define CPCs do usuário |

### Admin
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/admin/audios` | Busca todas as gravações (`?q=&audited=yes\|no`) |
| PATCH | `/api/admin/audios/:id` | Atualiza campos estruturados |

---

## Webhook

Cada CPC pode ter um webhook configurado com:
- URL e método HTTP
- Autenticação: Bearer, Basic ou API Key
- Headers extras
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
