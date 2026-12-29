<p align="center"><img src="public/icone.svg" width="96" alt=""></p>
<h1 align="center">Contaprova</h1>
<p align="center">Controle seus gastos. Guarde seus comprovantes.</p>

![Tela inicial, registro com comprovante e relatórios](docs/imagens/telas.png)

Aplicativo gratuito e de código aberto para guardar notas e comprovantes, encontrar cada um em segundos e entender para onde o dinheiro vai. Feito primeiro para o celular e pensado para motoristas de aplicativo, mas serve para qualquer pessoa.

## O que ele faz

- **Lê o comprovante no próprio aparelho.** Foto, imagem ou PDF. Você confere antes de salvar.
- **Recebe direto do banco**, pelo botão "Compartilhar" do Android. No iPhone, o arquivo é anexado pelo app.
- **Encontra e compartilha** por nome, valor, mês ou referência. Vários comprovantes viram um PDF.
- **Cuida do carro**, alugado ou próprio: aluguel semanal, parcelas, combustível, consumo e custo por km.
- **Registra ganhos** por aplicativo, com valor por hora e por km.
- **Diz quanto você precisa ganhar** por dia, por hora e por km, com previsão de gastos da semana ao ano, e se uma corrida vale a pena.
- **Mostra relatórios** por semana, quinzena, mês, trimestre, ano ou datas livres.
- **Aponta onde economizar**, com o motivo e os registros usados na conta. Sem inteligência artificial paga.

## Privacidade

| Informação | Onde fica |
|---|---|
| Comprovantes, valores, carro e perfil | No aparelho e no Google Drive da própria pessoa, criptografados com AES-256-GCM |
| E-mail, nome e foto da conta | Firebase, pelo login do Google |
| Data do último uso e avaliação | Firebase, só com permissão |

A senha do cofre nunca sai do aparelho. **Sem ela e sem o código de recuperação, ninguém recupera os dados.** Veja [SECURITY.md](SECURITY.md).

## Rodar no seu computador

Requer Node.js 22 ou mais novo.

```bash
npm ci
npm run dev
```

A demonstração funciona sem configuração. Para ativar o login, siga [docs/publicar.md](docs/publicar.md).

| Comando | O que faz |
|---|---|
| `npm run check` | Padrão de código, tipos e testes |
| `npm run build && npm run e2e` | Testes no navegador, com a versão final |
| `npm run test:rules` | Regras do Firestore. Requer o emulador na porta 8080 |

## Tecnologias

React, TypeScript, Vite, Web Crypto, IndexedDB, Tesseract.js, PDF.js, Firebase e Google Drive API.

## Licença

[AGPL-3.0](LICENSE). Quem distribuir ou oferecer online uma versão modificada precisa abrir o código dela. Para contribuir, leia [CONTRIBUTING.md](CONTRIBUTING.md).
