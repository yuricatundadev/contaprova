# Publicar o Contaprova

O GitHub testa e monta o app a cada mudança na `main` e grava o resultado na branch **`hospedagem`**. A Hostinger publica essa branch. Nenhuma senha da hospedagem fica no GitHub.

## 1. Hostinger
1. Crie ou escolha um site do tipo **PHP/HTML personalizado**, com o domínio do app e SSL ativo. A pasta `public_html` precisa estar **vazia**. Não use a pasta de outro site.
2. No painel do site, abra **Avançado > Git**, conecte sua conta do GitHub e escolha `yuricatundadev/contaprova`, branch **`hospedagem`** e pasta `public_html`.
3. Confirme que a publicação automática está ligada.
4. Abra o endereço. A demonstração já funciona, mesmo sem o Firebase.

O Contaprova precisa ficar na raiz do domínio ou de um subdomínio, como `contaprova.seudominio.com.br`. Não funciona em subpasta.

## 2. Firebase, no plano gratuito Spark
1. Crie um projeto, sem Google Analytics.
2. Em **Authentication**, ative o Google e inclua o domínio do app nos domínios autorizados.
3. Em **Firestore**, crie o banco em `southamerica-east1` e cole o conteúdo de `firestore.rules` na aba Regras.
4. Em **Configurações do projeto**, registre um app da Web, **marcando também o Firebase Hosting**, e copie a configuração. Não é preciso publicar nada lá: ele só fornece as páginas de apoio do login.

## 3. Google Cloud, no mesmo projeto
1. Ative a **Google Drive API**.
2. Na tela de permissão OAuth, inclua `https://www.googleapis.com/auth/drive.appdata`, a política (`/#/privacidade`) e os termos (`/#/termos`). Depois, publique o app. Em modo de teste, só as contas cadastradas entram.
3. No cliente OAuth da Web, inclua a origem `https://SEU-DOMINIO` e o retorno `https://SEU-DOMINIO/__/auth/handler`.
4. Restrinja a chave de API ao domínio do app e às APIs Identity Toolkit, Token Service e Firestore.

## 4. Ligar tudo
No GitHub, em **Settings > Secrets and variables > Actions > Variables**, cadastre os nomes de `.env.example`. São valores públicos. Em `VITE_FIREBASE_AUTH_DOMAIN`, use **o domínio do app**, sem `https://`.

Depois, em **Actions > Publicar**, toque em **Run workflow**.

## 5. Abrir o seu painel
No Firestore, crie a coleção `admins` e um documento cujo ID é o seu UID, visto em Authentication. O atalho aparece em **Mais**.

## Antes de divulgar
- [ ] Conferir que `https://SEU-DOMINIO/.git/config` responde "proibido"
- [ ] Testar login, Drive, foto, compartilhamento e uso sem internet em Android, iPhone e computador
- [ ] Entrar com a mesma conta em dois aparelhos e conferir a sincronização
- [ ] Testar "Excluir conta e dados" com uma conta de teste
- [ ] Definir o e-mail público de privacidade
- [ ] Ativar "Private vulnerability reporting" no GitHub
- [ ] Consultar a marca no INPI e o endereço no Registro.br
- [ ] Pedir a um advogado a revisão da política e dos termos
