# Segurança

## Relatar uma falha
Use **Security > Report a vulnerability** neste repositório. Não abra uma issue pública e não envie comprovantes reais.

## O que o projeto protege
- Registros e arquivos: AES-256-GCM, com valor inicial novo a cada gravação e contexto autenticado.
- Chave do cofre: protegida pela senha e pelo código de recuperação, com PBKDF2-SHA-256 e 600 mil repetições.
- Firebase: regras negam tudo por padrão e são testadas em `tests/firestore.rules.test.ts`.
- Drive: o app só pede `drive.appdata`, a pasta reservada a ele.

## O que ele não protege
- Aparelho com vírus ou extensão maliciosa enquanto o cofre está aberto.
- Senha fraca ou compartilhada.
- Arquivos que a pessoa exporta sem criptografia.
- Informações visíveis sem abrir o cofre: quantidade, tamanho e horário dos registros.
