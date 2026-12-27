# Prova técnica do Contaprova: plano de construção

> **Mudança em 27/12/2026:** a hospedagem passou da Vercel para a Hostinger. Onde este plano cita a Vercel ou `vercel.json`, valem [docs/publicar.md](../../publicar.md) e `public/.htaccess`.

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development ou superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** confirmar, em aparelhos reais, que login Google, pasta do app no Drive, leitura de comprovantes, instalação e compartilhamento funcionam antes de construir o app completo.

**Arquitetura:** app web estático com uma tela de diagnóstico. Leitura, login e Drive ficam em módulos separados, testados e reaproveitáveis. A tela é descartável. Não há cofre nesta etapa, por isso só entram **comprovantes fictícios**.

**Tecnologias:** React, TypeScript, Vite, Vitest, Testing Library, Playwright, vite-plugin-pwa, Firebase Authentication, Drive API v3, PDF.js, Tesseract.js.

**Projeto:** `docs/superpowers/specs/2026-12-27-contaprova-design.md`

## Regras gerais

- Nome: `Contaprova`. Frase: "Controle seus gastos. Guarde seus comprovantes."
- Licença AGPL-3.0. Dependências só com licença compatível também com uma futura versão comercial.
- Nenhuma API paga. Interface em português do Brasil.
- Única permissão extra do Google: `https://www.googleapis.com/auth/drive.appdata`.
- Arquivos: JPG, PNG, WebP e PDF, até 10 MB (10 * 1024 * 1024 bytes).
- Valores em centavos, como número inteiro. Datas no formato `AAAA-MM-DD`.
- Leitura feita no aparelho. Os arquivos do Tesseract e do PDF.js são servidos pelo próprio app e só carregam na primeira leitura.
- Nenhum documento real, segredo ou texto de comprovante no repositório ou em registros de erro.
- TypeScript em modo `strict`. Antes de cada commit: `npm run check` (lint, tipos e testes).

## Pontos de atenção na revisão

1. A pessoa desmarca a permissão do Drive no login: o app explica e oferece nova tentativa (Tarefa 4).
2. A permissão do Google expira durante o uso: o app pede nova conexão, sem erro genérico (Tarefa 3).
3. PDF digitalizado, sem texto: passa para o reconhecimento de imagem (Tarefa 2).
4. PDF protegido por senha ou foto HEIC do iPhone: mensagem clara, sem travar (Tarefa 2).
5. Comprovante com vários valores, como tarifa e total: o total é escolhido, ou o campo fica incerto (Tarefa 1).

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `src/receipts/parseReceiptText.ts` | Texto → campos sugeridos |
| `src/receipts/extractText.ts` | Arquivo → texto |
| `src/drive/appDataStore.ts` | Ler, gravar, listar e apagar na pasta do app |
| `src/auth/googleSession.ts` | Login e permissão do Drive |
| `src/config.ts` | Lê e valida a configuração pública |
| `src/diagnostics/DiagnosticsPage.tsx` | Tela de testes, descartável |
| `src/sw.ts` | Funcionamento offline e recebimento de arquivos |
| `vercel.json` | Endereços e cabeçalhos de segurança |
| `.github/workflows/ci.yml` | Verificações automáticas |

---

### Tarefa 1: Base do projeto e interpretação do texto

**Arquivos:** criar a base Vite `react-ts`, `LICENSE`, `README.md`, `.env.example`, `.gitignore`, `.github/workflows/ci.yml`, `src/receipts/parseReceiptText.ts` e seu teste `src/receipts/parseReceiptText.test.ts`.

**Entrega:**
```ts
export type Suggested<T> = { value: T | null; confident: boolean }
export type ReceiptKind = 'pix' | 'transferencia' | 'nota' | 'outro'
export type ParsedReceipt = {
  kind: ReceiptKind
  amountCents: Suggested<number>
  date: Suggested<string>
  counterparty: Suggested<string>
}
export function parseReceiptText(text: string): ParsedReceipt
```

- [ ] **1. Criar a base** com os scripts `dev`, `build`, `lint`, `typecheck`, `test` e `check`. `.gitignore` inclui `.env*`, exceto `.env.example`. `LICENSE` traz o texto oficial da AGPL-3.0.
- [ ] **2. Escrever os testes**
```ts
const pix = `Comprovante de Pix
Valor R$ 1.234,56
Data 05/03/2026 14:22
Origem
Nome Cliente Exemplo
Destino
Nome João da Silva Exemplo`

test('lê um Pix', () => {
  expect(parseReceiptText(pix)).toEqual({
    kind: 'pix',
    amountCents: { value: 123456, confident: true },
    date: { value: '2026-03-05', confident: true },
    counterparty: { value: 'João da Silva Exemplo', confident: true },
  })
})
test('prefere o valor total', () => {
  const r = parseReceiptText('NFC-e\nPOSTO EXEMPLO LTDA\nTarifa R$ 2,00\nDesconto R$ 5,00\nVALOR TOTAL R$ 120,00\n10/03/2026')
  expect(r.kind).toBe('nota')
  expect(r.amountCents).toEqual({ value: 12000, confident: true })
})
test('valores sem rótulo ficam incertos', () => {
  expect(parseReceiptText('R$ 10,00\nR$ 35,00').amountCents).toEqual({ value: 3500, confident: false })
})
test('entende mês por extenso', () => {
  expect(parseReceiptText('Realizado em 7 de março de 2026').date.value).toBe('2026-03-07')
  expect(parseReceiptText('07 MAR 2026').date.value).toBe('2026-03-07')
})
test('recusa data impossível', () => {
  expect(parseReceiptText('31/02/2026').date).toEqual({ value: null, confident: false })
})
test('texto vazio não quebra', () => {
  const none = { value: null, confident: false }
  expect(parseReceiptText('')).toEqual({ kind: 'outro', amountCents: none, date: none, counterparty: none })
})
```
- [ ] **3. Rodar** `npx vitest run src/receipts/parseReceiptText.test.ts`. Esperado: FALHA, função inexistente.
- [ ] **4. Implementar.** Valor: rótulos `valor total`, `total`, `valor pago`, `valor`, nessa ordem; sem rótulo, o maior valor, como incerto. Pessoa: nome após `Destino`, `Para`, `Recebedor` ou `Favorecido`, nunca o da origem. Em nota, a primeira linha com `LTDA`, `ME`, `EIRELI` ou `S.A.`.
- [ ] **5. Rodar** `npm run check`. Esperado: tudo aprovado.
- [ ] **6. Criar a verificação automática** em cada push e pull request: `npm ci`, `npm run check`, `npm run build`, `npm audit --audit-level=high` e Gitleaks. As ações usam permissão somente de leitura e versão fixada por SHA.
- [ ] **7. Commit:** `feat: base do projeto e leitura de campos do comprovante`

### Tarefa 2: Extração de texto no aparelho

**Arquivos:** criar `src/receipts/extractText.ts`, `src/receipts/extractText.test.ts`, `scripts/copy-ocr-assets.mjs`, `scripts/make-fixtures.mjs`, `tests/fixtures/` e `e2e/extract.spec.ts`.

**Entrega:**
```ts
export type ExtractErrorCode = 'too-large' | 'unsupported' | 'pdf-password' | 'unreadable'
export class ExtractError extends Error { constructor(readonly code: ExtractErrorCode) }
export type Extraction = { text: string; method: 'pdf-text' | 'ocr'; ms: number }
export type Engines = {
  pdfText(file: Blob): Promise<string>        // lança ExtractError('pdf-password')
  pdfToImages(file: Blob): Promise<Blob[]>    // até 3 páginas
  ocr(image: Blob): Promise<string>
}
export function extractText(file: File, engines?: Engines): Promise<Extraction>
```

- [ ] **1. Escrever os testes**, com `Engines` simulados:
  - `'PDF com texto não usa OCR'`: `method` é `'pdf-text'` e `ocr` não é chamado.
  - `'PDF digitalizado usa OCR'`: `pdfText` devolve `'  '`, `pdfToImages` devolve 2 imagens, `ocr` é chamado 2 vezes e os textos são unidos por `\n`.
  - `'imagem usa OCR'`: para JPG, PNG e WebP, `method` é `'ocr'`.
  - `'PDF com senha'`: rejeita com `code: 'pdf-password'`.
  - `'HEIC'`: tipo `image/heic` rejeita com `code: 'unsupported'`.
  - `'limite de tamanho'`: 10.485.760 bytes é aceito; 10.485.761 rejeita com `code: 'too-large'`.
  - `'OCR sem resultado'`: texto vazio rejeita com `code: 'unreadable'`.
- [ ] **2. Rodar** `npx vitest run src/receipts/extractText.test.ts`. Esperado: FALHA.
- [ ] **3. Implementar.** Menos de 20 caracteres visíveis no PDF conta como digitalizado. Os motores reais usam `import()`, e a imagem é reduzida para até 2.000 px no lado maior antes do OCR.
- [ ] **4. Servir os arquivos do OCR pelo app.** O script copia worker, núcleo e `@tesseract.js-data/por` para `public/ocr/`, que fica fora do Git, antes de `dev` e `build`.
- [ ] **5. Gerar amostras fictícias:** `pix-texto.pdf`, `pix-digitalizado.pdf` e `nota.png`, com os textos da Tarefa 1.
- [ ] **6. Testar no navegador** com Playwright: cada amostra gera o valor esperado (123456, 123456 e 12000), e nenhuma requisição sai do endereço do app.
- [ ] **7. Rodar** `npm run check && npx playwright test e2e/extract.spec.ts --trace off`. Esperado: tudo aprovado.
- [ ] **8. Commit:** `feat: leitura de PDF e imagem no aparelho`

### Tarefa 3: Pasta do app no Google Drive

**Arquivos:** criar `src/drive/appDataStore.ts` e `src/drive/appDataStore.test.ts`.

**Entrega:**
```ts
export type DriveErrorCode = 'expired' | 'forbidden' | 'quota' | 'offline' | 'unknown'
export class DriveError extends Error { constructor(readonly code: DriveErrorCode) }
export type DriveFile = { id: string; name: string; modifiedTime: string }
export interface AppDataStore {
  list(): Promise<DriveFile[]>
  put(name: string, data: Blob): Promise<DriveFile>  // cria ou substitui pelo nome
  get(id: string): Promise<Blob>
  remove(id: string): Promise<void>
}
export function createAppDataStore(getToken: () => string, fetchFn?: typeof fetch): AppDataStore
```

- [ ] **1. Escrever os testes**, com `fetchFn` simulado:
  - `'lista todas as páginas'`: segue `nextPageToken` e envia `spaces=appDataFolder` em cada página.
  - `'cria na pasta do app'`: sem arquivo de mesmo nome, faz `POST` com `parents: ['appDataFolder']`.
  - `'substitui pelo nome'`: com arquivo de mesmo nome, faz `PATCH` no `id` existente.
  - `'nome com aspas'`: `d'agua` é escapado na consulta como `d\'agua`.
  - `'traduz erros'`: 401 → `expired`; 403 com `storageQuotaExceeded` → `quota`; outro 403 → `forbidden`; falha de rede → `offline`; 500 → `unknown`.
  - `'não vaza a permissão'`: a mensagem do erro não contém o token.
- [ ] **2. Rodar** `npx vitest run src/drive`. Esperado: FALHA.
- [ ] **3. Implementar** com `fetch`, Drive API v3 e envio `multipart`, sem biblioteca do Google.
- [ ] **4. Rodar** `npm run check`. Esperado: tudo aprovado.
- [ ] **5. Commit:** `feat: armazenamento na pasta do app no Drive`

### Tarefa 4: Login com Google

**Arquivos:** criar `src/config.ts`, `src/auth/googleSession.ts` e seus testes; completar `.env.example`.

**Entrega:**
```ts
export type Session = { uid: string; email: string; driveToken: string }
export type AuthErrorCode = 'cancelled' | 'popup-blocked' | 'drive-denied' | 'offline' | 'unknown'
export class AuthError extends Error { constructor(readonly code: AuthErrorCode) }
export function signIn(mode: 'popup' | 'redirect'): Promise<Session | null> // null: saiu para o Google
export function finishRedirect(): Promise<Session | null>
export function signOut(): Promise<void>
```

- [ ] **1. Escrever os testes**, com o Firebase e a consulta de permissões simulados:
  - `'pede só a pasta do app'`: os escopos adicionados são exatamente `['https://www.googleapis.com/auth/drive.appdata']`.
  - `'permissão desmarcada'`: login concluído sem o escopo rejeita com `drive-denied`.
  - `'janela fechada'`: `auth/popup-closed-by-user` → `cancelled`.
  - `'janela bloqueada'`: `auth/popup-blocked` → `popup-blocked`.
  - `'volta do redirecionamento'`: `finishRedirect()` devolve a sessão; sem retorno pendente, devolve `null`.
  - `'não grava a permissão'`: após o login, `localStorage` e `sessionStorage` não contêm o token.
  - `'configuração ausente'`: `readConfig({})` lança erro com o nome da variável que falta.
- [ ] **2. Rodar** `npx vitest run src/auth src/config.test.ts`. Esperado: FALHA.
- [ ] **3. Implementar.** `readConfig(env): FirebaseOptions` lê `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` e `VITE_FIREBASE_APP_ID`. A permissão concedida é conferida em `https://oauth2.googleapis.com/tokeninfo`, por `POST`, sem o token no endereço.
- [ ] **4. Rodar** `npm run check`. Esperado: tudo aprovado.
- [ ] **5. Commit:** `feat: login Google com acesso à pasta do app`

### Tarefa 5: Tela de diagnóstico, instalação e recebimento de arquivos

**Arquivos:** criar `src/diagnostics/DiagnosticsPage.tsx` e seu teste, `src/sw.ts`, `src/share/inbox.ts`, ícones provisórios, `vercel.json` e `e2e/app.spec.ts`; alterar `src/App.tsx` e `vite.config.ts`.

**Usa:** `parseReceiptText`, `extractText`, `createAppDataStore`, `signIn`, `finishRedirect`.

**Entrega:** `takeSharedFiles(): Promise<File[]>` em `src/share/inbox.ts`, que devolve e apaga os arquivos recebidos.

- [ ] **1. Escrever os testes da tela:**
  - o aviso "Use apenas comprovantes fictícios nesta versão de teste." está sempre visível;
  - cada teste mostra `Não testado`, `Funcionou` ou `Falhou`, com tempo e código do erro;
  - `expired` mostra "Conexão com o Google expirou. Conecte de novo." e o botão `Conectar`;
  - `drive-denied` mostra "Marque a permissão do Google Drive para guardar seus dados." e `Tentar de novo`;
  - `pdf-password` mostra "Este PDF tem senha. Salve uma cópia sem senha e tente de novo.";
  - `Copiar resultado` não inclui e-mail, token nem texto do comprovante.
- [ ] **2. Rodar** `npx vitest run src/diagnostics`. Esperado: FALHA.
- [ ] **3. Implementar a tela** com os testes: entrar por janela, entrar por redirecionamento, gravar/ler/apagar `teste.txt` no Drive, ler comprovante, tirar foto (`capture="environment"`) e compartilhar arquivo (`navigator.canShare`, com download como alternativa).
- [ ] **4. Configurar a instalação.** Manifesto com nome, ícones de 192 e 512 px e `share_target` em `POST /receber`, campo `files`. O service worker guarda o arquivo e redireciona para `/?recebido=1`. O OCR não entra no download inicial.
- [ ] **5. Configurar a Vercel.** `/__/auth/*` aponta para o Firebase, para o redirecionamento funcionar no mesmo endereço. Cabeçalhos: CSP sem `unsafe-inline` em scripts, com `wasm-unsafe-eval` e só os endereços do Google necessários; `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`; `frame-ancestors 'none'`.
- [ ] **6. Testar no navegador:** o app abre sem internet após a primeira visita; um `POST /receber` entrega o arquivo uma única vez; não há rolagem horizontal em 360 px.
- [ ] **7. Rodar** `npm run check && npm run build && npx playwright test --trace off`. Esperado: tudo aprovado.
- [ ] **8. Commit:** `feat: tela de diagnóstico instalável`

### Tarefa 6: Publicação e teste em aparelhos reais

**Arquivos:** criar `docs/prova-tecnica-resultado.md`; alterar `README.md`.

**Depende do Yuri:** autorizar o Firebase, conectar o repositório à Vercel e testar nos aparelhos.

- [ ] **1. Firebase:** criar o projeto no plano gratuito, ativar o login Google e a Drive API, incluir a permissão `drive.appdata` e autorizar o endereço da Vercel e seu retorno `/__/auth/handler`. Restringir a chave pública a esse endereço.
- [ ] **2. Vercel:** conectar o repositório e cadastrar as quatro variáveis da Tarefa 4.
- [ ] **3. Testar e anotar** `Funcionou`, `Falhou` ou `Não testado`:

| Teste | Android instalado | iPhone instalado | Computador |
|---|---|---|---|
| Entrar por janela | | | |
| Entrar por redirecionamento | | | |
| Gravar, ler e apagar no Drive | | | |
| Ler PDF com texto | | | |
| Ler foto de nota fictícia impressa | | | |
| Receber arquivo pelo "Compartilhar" | | não se aplica | não se aplica |
| Compartilhar para outro app | | | |
| Abrir sem internet | | | |

- [ ] **4. Decidir.**
  - **Seguir:** cada aparelho tem ao menos um login que funciona, o Drive funciona nos três e o PDF com texto traz valor e data corretos.
  - **Rever o desenho com o Yuri:** login ou Drive falha em algum aparelho.
  - A leitura de foto não bloqueia: se levar mais de 15 segundos ou errar muito, o preenchimento manual ganha destaque.
- [ ] **5. Commit:** `docs: resultado da prova técnica`

---

## Roteiro das próximas etapas

Cada etapa terá o próprio plano, escrito com o que a anterior ensinar.

| Etapa | Entrega | Seções do projeto |
|---|---|---|
| 2 | Proposta visual, incluindo relatórios, para aprovação | 5 e 6 |
| 3 | Cofre, captura, conferência, busca e compartilhamento | 6 e 7 |
| 4 | Sincronização, backup e restauração | 6 e 10 |
| 5 | Ganhos, carro, contas a pagar e resumo | 6 |
| 6 | Relatórios, economia, metas e simulador | 6 |
| 7 | Demonstração, avaliações, painel, política e exclusão | 7, 8 e 9 |
| 8 | Revisão de segurança, README e material do LinkedIn | 7 e 11 |
