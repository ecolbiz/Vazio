# CLAUDE.md — Contexto do projeto Audio-log

Use este arquivo para se situar rapidamente ao retomar o projeto.

---

## O que é

**Audio-log** é uma plataforma SaaS multiempresa para gravação de áudio em campo, transcrição automática por IA e revisão estruturada de dados em painel web. Permite que equipes gravem chamadas/visitas/atendimentos no celular, transcrevam automaticamente e enviem os dados estruturados para sistemas externos via webhook.

Dono do projeto: Eduardo (ecolbiz / eduardo.silva2532@gmail.com). Ele é o SUPER_ADMIN da plataforma (`@colbizsv.com`).

---

## Estrutura de pastas

```
Audio-log/
├── api/                        Node.js + Express + Prisma + PostgreSQL
│   ├── prisma/schema.prisma    Modelo de dados (fonte da verdade do banco)
│   ├── src/
│   │   ├── config.js           Variáveis de ambiente (provider global, chaves)
│   │   ├── controllers/        audioController, authController, companyController,
│   │   │                       keywordSetController, settingsController,
│   │   │                       statsController, transcriptionController, userController
│   │   ├── middlewares/        auth.js, adminOnly.js, superAdminOnly.js
│   │   ├── routes/index.js     Todas as rotas da API
│   │   ├── services/           transcriptionService.js, normalizationService.js,
│   │   │                       webhookService.js
│   │   └── utils/              prisma.js, crypto.js, companyConfig.js
│   └── .env                    Variáveis reais (não commitar)
├── web/                        React + Vite (painel web)
│   └── src/
│       ├── App.jsx             Roteamento por role
│       ├── components/         Nav.jsx, TranscriptionModal.jsx
│       ├── lib/api.js          Helper apiFetch
│       └── pages/              AudioList, Transcripts, Settings, Users,
│                               Companies, SuperAdminDashboard, SuperAdminSettings, Login
└── mobile/AudioLog/            React Native + Expo
    └── app/(tabs)/             index.tsx (gravação), two.tsx (lista de gravações)
```

---

## Modelo de dados (Prisma)

### Company
- `id`, `name`, `active`
- `providerMode` — `"platform"` (usa .env) | `"own"` (usa chaves próprias no banco)
- `transcriptionProvider` — `"groq"` | `"openai"` (usado quando `providerMode = "own"`)
- `groqKey`, `openaiKey` — chaves criptografadas com AES-256-GCM (`ENCRYPTION_KEY`)

### User
- `role`: `USER` | `ADMIN` | `SUPER_ADMIN`
- `active` — ao desativar, o `@` do email é trocado por `#` para liberar o email; reativar exige novo email
- `companyId` — nulo apenas para SUPER_ADMIN

### Audio
- `companyId` — sempre preenchido; queries filtram por empresa, exceto para SUPER_ADMIN

### Transcription
- `fields` (JSON) — campos extraídos do CPC
- `auditedAt`, `auditedByUserId` — travamento após auditoria

### KeywordSet (CPC — Conjunto de Palavras-Chave)
- Template de extração de dados com campos tipados. **CPC** é a sigla usada em toda a plataforma.
- `companyId`, `keywords` (JSON array de objetos com `name`, `type`, etc.)
- `webhook` (JSON) — config de envio externo
- Tipos de campo: `String`, `Integer`, `Decimal`, `Date`, `Time`, `Datetime`, `Dropdown`, `StartTime`, `EndTime`
- `StartTime` / `EndTime`: campos preenchidos automaticamente com os horários do cronômetro (sessão de trabalho) — sem chamada à IA

---

## Roles e acesso

| Role | Acesso |
|---|---|
| `USER` | Suas gravações e transcrições |
| `ADMIN` | Todas as gravações da empresa, CPCs, usuários, configurações da empresa |
| `SUPER_ADMIN` | Todas as empresas, dashboard global, config da plataforma |

SUPER_ADMIN nunca tem `companyId` e não vê as rotas de usuário comum (redirecionado para `/dashboard`).

---

## Provedores de IA

Dois modos por empresa:

1. **Plataforma** (`providerMode = "platform"`) — usa o provedor e as chaves do `.env` da API
2. **Próprio** (`providerMode = "own"`) — usa `transcriptionProvider` + chaves criptografadas da própria empresa no banco

A função `getEffectiveConfig(companyId)` em `utils/companyConfig.js` resolve qual config usar em runtime.

| Função | Groq | OpenAI |
|---|---|---|
| Transcrição | `whisper-large-v3-turbo` | `whisper-1` |
| Normalização | `llama-3.3-70b-versatile` | `gpt-4o-mini` |

---

## Decisões de arquitetura tomadas

- **Isolamento por empresa**: todas as queries filtram `companyId` do JWT. SUPER_ADMIN bypassa.
- **Email masking na desativação**: `@` → `#`. Ao reativar, novo email é obrigatório e validado.
- **Auditoria imutável**: após `auditedAt` ser preenchido, campos e CPC ficam bloqueados para edição.
- **Provedor por empresa**: chaves de API ficam criptografadas no banco (AES-256-GCM). A ENCRYPTION_KEY está no `.env` da API.
- **Webhook por CPC**: cada KeywordSet tem um webhook configurável com template JSON, autenticação e headers.
- **TranscriptionModal**: após salvar, sincroniza `fields` e `transcription` no estado local antes de auditar — evita que o cURL mostre dados desatualizados.

---

## Padrões de código

- **API**: controllers finos, lógica de negócio em services. Sem classes, só exports de funções.
- **Web**: componentes funcionais React com estilos inline (objeto `styles`/`s` no final do arquivo). Sem CSS externo, sem bibliotecas de UI.
- **Mobile**: Expo Router (arquivo `app/(tabs)/`). Estilos com `StyleSheet.create`.
- **Nenhum comentário de código** exceto onde o motivo é não-óbvio.
- **Sem tratamento de erro desnecessário**: validação só nas bordas do sistema (input do usuário, APIs externas).

---

## Variáveis de ambiente (`api/.env`)

```env
PORT=3000
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/audiolog"
JWT_SECRET="change-me"
TRANSCRIPTION_PROVIDER="groq"
GROQ_API_KEY="gsk_..."
OPENAI_API_KEY="sk-..."
ENCRYPTION_KEY="64-chars-hex"   # gere com: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## Como rodar localmente

```bash
# API
cd api && npm run dev          # http://localhost:3000

# Web
cd web && npm run dev          # http://localhost:5173

# Mobile
cd mobile/AudioLog && npx expo start
```

Banco: `postgresql://postgres:postgres@localhost:5432/audiolog`

---

## Estado atual (última sessão)

Funcionalidades implementadas e estáveis:
- Sistema multiempresa completo (isolamento por `companyId`)
- SUPER_ADMIN com dashboard de stats, gestão de empresas, configurações da plataforma
- Configuração de provedor por empresa (Plataforma / Próprio + chaves criptografadas)
- Desativação/reativação de usuários com mascaramento de email
- Transcrição e normalização com provedor efetivo por empresa
- Modal de transcrição com sync de estado, resultado do webhook, CurlModal
- Gravações: ocultar/desocultar, filtro de ocultas
- CPCs com tipos de campo, máscaras, webhook por CPC
- Mobile: lista de CPCs do usuário como guia durante gravação
