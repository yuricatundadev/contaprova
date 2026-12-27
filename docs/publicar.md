# Publicar o Contaprova

Tudo cabe nos planos gratuitos. O da Vercel é só para uso não comercial.

## 1. Vercel
1. Em **Add New > Project**, importe o repositório.
2. Publique e anote o endereço, por exemplo `contaprova.vercel.app`. A demonstração já funciona.

## 2. Firebase
1. Crie um projeto no plano Spark, sem Google Analytics.
2. Em **Authentication**, ative o Google e inclua o endereço da Vercel nos domínios autorizados.
3. Em **Firestore**, crie o banco em `southamerica-east1` e cole o conteúdo de `firestore.rules` na aba Regras.
4. Em **Configurações do projeto**, registre um app da Web e copie a configuração.

## 3. Google Cloud, no mesmo projeto
1. Ative a **Google Drive API**.
2. Na tela de permissão OAuth, inclua `https://www.googleapis.com/auth/drive.appdata`, a política (`/#/privacidade`) e os termos (`/#/termos`). Depois, publique o app. Em modo de teste, só as contas cadastradas entram.
3. No cliente OAuth da Web, inclua a origem `https://SEU-ENDERECO` e o retorno `https://SEU-ENDERECO/__/auth/handler`.
4. Restrinja a chave de API ao endereço do app e às APIs Identity Toolkit, Token Service e Firestore.

## 4. Ligar tudo
1. Em `vercel.json`, troque `PROJETO-FIREBASE` pelo ID do projeto.
2. Na Vercel, cadastre as variáveis de `.env.example`. Em `VITE_FIREBASE_AUTH_DOMAIN`, use **o endereço da Vercel**, sem `https://`.
3. Publique de novo e entre com sua conta.

## 5. Abrir o seu painel
No Firestore, crie a coleção `admins` e um documento cujo ID é o seu UID, visto em Authentication. O atalho aparece em **Mais**.

## Antes de divulgar
- [ ] Testar login, Drive, foto, compartilhamento e uso sem internet em Android, iPhone e computador
- [ ] Entrar com a mesma conta em dois aparelhos e conferir a sincronização
- [ ] Testar "Excluir conta e dados" com uma conta de teste
- [ ] Definir o e-mail público de privacidade
- [ ] Ativar "Private vulnerability reporting" no GitHub
- [ ] Consultar a marca no INPI e o endereço no Registro.br
- [ ] Pedir a um advogado a revisão da política e dos termos
