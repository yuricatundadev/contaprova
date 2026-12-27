# Contaprova: projeto completo

**Situação:** aprovado pelo Yuri em 27/12/2026, com nome e licença definidos por ele. Nada foi programado ainda.

> Controle seus gastos. Guarde seus comprovantes.

## 1. Para que serve

Guardar comprovantes e notas na hora em que acontecem, com o que foi, para quem foi e a que pertence, para encontrar e compartilhar em segundos. Em volta disso, o app controla os gastos do carro e da vida pessoal.

**Para quem:** primeiro o Yuri, que roda na Uber e na 99 com carro alugado. Depois, qualquer motorista ou pessoa que queira organizar pagamentos.

**Deu certo se:**
- guardar um comprovante leva menos de 30 segundos;
- achar um comprovante antigo leva menos de 10 segundos;
- uma pessoa sem conhecimento técnico entra e usa sozinha;
- o Yuri sabe quantas contas existem, quantas estão ativas e o que as pessoas acham.

**Deu errado se:** o Yuri passar a guardar dados financeiros de outras pessoas, um comprovante se perder sem aviso ou o app depender de serviço pago.

## 2. Decisões

### Pedidas pelo Yuri
- Código aberto, no GitHub dele, com visual profissional para o LinkedIn.
- Celular primeiro, bom também no computador, leve e instalável.
- Gratuito e sem API paga.
- Carro alugado ou próprio, e uso também por quem não é motorista.
- Um link que qualquer pessoa usa, com acesso por login.
- Contagem de usuários e avaliações, sem acesso aos dados financeiros.
- Proteção de dados e LGPD desde o início.
- Aba de ganhos diários para motoristas.
- Aba de relatórios em estilo painel, com gráficos, tabelas e vários períodos.
- Sugestões de economia a partir do padrão de consumo, ligadas a metas e investimento.
- Nome Contaprova e licença AGPL-3.0, com possibilidade de venda no futuro.

### Propostas deste documento, aprovadas junto com ele
1. **Entrar com Google**, sem criar mais uma senha de conta.
2. **Dados no Google Drive da própria pessoa**, em vez do Supabase de cada um.
3. **Firebase para contas, contagem e avaliações**, em vez do Supabase.
4. **Senha do cofre** separada do login, usada para criptografar.
5. **Sugestões por regras claras, calculadas no aparelho**, sem inteligência artificial paga.

## 3. Caminhos considerados

| Caminho | Vantagem | Desvantagem |
|---|---|---|
| Demonstração + instalação própria | Simples de construir | Pouca gente conseguiria instalar |
| **Um link, dados com a própria pessoa (escolhido)** | Uso imediato, sem banco central de dados financeiros | Exige sincronização e senha do cofre |
| Contas e dados no servidor do Yuri | Mais prático para o usuário | Responsabilidade pelos dados de todos e espaço dividido |

### O que o login muda
Quem faz login espera encontrar seus dados em outro aparelho. Para isso, eles precisam estar em algum lugar na internet:

- **Supabase de cada pessoa:** exige configuração técnica. Descartado.
- **Servidor do Yuri:** contraria a decisão de não ficar com os dados. Descartado.
- **Google Drive de cada pessoa: escolhido.** O mesmo login dá acesso a uma pasta reservada ao app. O app não enxerga os outros arquivos do Drive, e o espaço usado é o da própria pessoa.

### Por que Firebase
- O plano gratuito do Supabase permite dois projetos ativos, e o Yuri já usa os dois (`baia-conecta` e `rastreio-familia`).
- Projetos gratuitos do Supabase pausam após cerca de uma semana com pouca atividade.
- O login do Firebase pode pedir, na mesma janela, o acesso à pasta do app no Drive.

**Limite aceito:** é preciso ter conta Google. Login por e-mail fica fora da primeira versão, porque não daria acesso a um lugar da pessoa para guardar os dados.

## 4. Onde fica cada informação

| Informação | Aparelho | Drive da pessoa | Firebase do Yuri |
|---|---|---|---|
| Comprovantes, valores, carro, contatos, dados pessoais | Criptografado | Criptografado | **Nunca** |
| Senha do cofre e código de recuperação | Não são gravados | Não são gravados | **Nunca** |
| E-mail, nome e foto da conta Google | Sim | Não | Sim, pelo login |
| Data de criação da conta e do último uso | Não | Não | Sim |
| Avaliação e sugestão | Não | Não | Sim, se a pessoa enviar |

O painel do Yuri mostra números e avaliações, sem nomes. Como administrador do Firebase, porém, ele consegue ver os e-mails das contas no console. A política de privacidade dirá isso claramente.

## 5. Telas

```
┌───────────────────────────┐
│ Olá, Yuri        março ▾  │
│ Sobrou no mês             │
│ R$ 1.840,00               │
│ Ganhos 5.200 Gastos 3.360 │
├───────────────────────────┤
│ 🔍 Buscar comprovante     │
├───────────────────────────┤
│ A pagar                   │
│ Aluguel do carro  seg 650 │
├───────────────────────────┤
│ Últimos                   │
│ Posto Bahia   Carro   120 │
│ João Silva    Pessoal  80 │
├───────────────────────────┤
│Início Relat. (+) Trab.  ☰ │
└───────────────────────────┘
```
*Valores fictícios.*

1. **Apresentação:** explica o app e oferece "Entrar com Google" e "Ver demonstração". A demonstração usa dados fictícios e não pede login.
2. **Primeiro acesso:** aceite da política, senha do cofre, código de recuperação e uma pergunta: "Você trabalha com carro?". Quem responde não deixa de ver a área do carro, mas pode ativá-la depois.
3. **Início:** busca, resumo do mês, contas a pagar e últimos registros.
4. **Adicionar (+):** foto, arquivo, ganho ou registro sem comprovante.
5. **Conferência:** comprovante ao lado dos campos lidos. Campos incertos ficam destacados.
6. **Buscar:** texto livre e filtros por período, categoria, tipo e pessoa ou empresa.
7. **Relatórios:** painel, tabelas e sugestões de economia.
8. **Detalhe:** comprovante ampliado, dados, editar, compartilhar e excluir.
9. **Trabalho:** ganhos diários, carro, custos, abastecimentos e resultado. Para quem não trabalha com carro, este lugar da barra mostra "Buscar".
10. **Mais:** dados pessoais, categorias, sincronização, exportação, avaliação, privacidade e exclusão da conta.
11. **Painel do Yuri:** contas, contas ativas em 7 e 30 dias, nota média e sugestões.

No computador, a barra inferior vira menu lateral, e a lista aparece ao lado do detalhe. O app terá temas claro e escuro. Antes das telas definitivas, o Yuri verá uma proposta visual.

## 6. Como funciona

### Guardar um comprovante
1. A pessoa tira uma foto, escolhe uma imagem ou PDF, ou usa "Compartilhar" no app do banco.
2. O app corrige a rotação e reduz a imagem. O PDF é mantido como veio.
3. O texto é lido no próprio aparelho: direto do PDF quando houver texto, ou por reconhecimento de imagem.
4. O app sugere tipo, data, valor, pessoa ou empresa e categoria.
5. A pessoa confere e escreve a referência, como "aluguel, semana 12".
6. O app criptografa e salva no aparelho, mesmo sem internet. Depois, envia ao Drive.

Regras:
- nada é salvo sem conferência;
- se a leitura falhar, o arquivo continua ali e os campos são preenchidos à mão;
- o app avisa quando parece haver duplicata, por arquivo idêntico ou por data, valor e destinatário iguais;
- aceita JPG, PNG, WebP e PDF de até 10 MB;
- **no iPhone**, o app não aparece no menu "Compartilhar" do banco. A pessoa salva o arquivo e o anexa pelo app.

### Compartilhar
O botão abre o menu do aparelho com o arquivo original e, se a pessoa quiser, um resumo em texto. Onde isso não funciona, o app baixa o arquivo. Nenhum link público é criado. Também é possível selecionar vários comprovantes e gerar um único PDF.

### Registros
Cada registro tem tipo (gasto, ganho ou transferência), valor, data, pessoa ou empresa, categoria, área (trabalho ou pessoal), forma de pagamento, referência, observação, carro opcional e zero ou mais comprovantes.

- **Transferência entre contas próprias** não entra em ganhos nem gastos. Pix para outra pessoa é gasto.
- Valores são guardados em centavos, para evitar erro de arredondamento.
- "Sobrou no mês" é a soma dos ganhos menos a dos gastos já pagos no mês. Contas a pagar não entram.

### Carro

| | Alugado | Próprio |
|---|---|---|
| Dados | Locadora, valor semanal, dia do pagamento, caução, início e fim | Quitado ou financiado, parcela, vencimento, parcelas pagas e restantes |
| Custos | Aluguel, combustível, multas, lavagem | Financiamento, combustível, seguro, IPVA, manutenção, multas, lavagem |

- Modelo, placa e quilometragem são opcionais. É possível ter mais de um carro e manter o histórico dos antigos.
- Aluguel e parcela geram contas a pagar. Ao anexar o comprovante, a conta fica como paga. Um valor diferente é aceito e não altera as próximas.
- O abastecimento registra valor, litros e quilometragem. Com dois tanques cheios seguidos, o app calcula km/l e custo por km.
- **Ganhos diários:** aplicativo e valor, com horas e quilômetros opcionais. Também é possível lançar o total da semana. Não há integração com Uber ou 99. Com horas e quilômetros, o app mostra ganho por hora e por km.

### Relatórios

```
┌───────────────────────────┐
│ Relatórios                │
│ Semana Quinz. [Mês] Trim. │
│ ‹ março ›  Tudo ▾         │
├───────────────────────────┤
│ Ganhos  Gastos   Sobrou   │
│ 12.000  10.400   1.600    │
├───────────────────────────┤
│ Para onde foi             │
│ Aluguel     ████████ 4.000│
│ Combustível ████████ 4.000│
│ Mercado     █████    2.400│
├───────────────────────────┤
│ Semana a semana  (gráfico)│
├───────────────────────────┤
│ 💡 Onde economizar        │
│ Combustível: até R$ 400   │
│ por mês      [Ver como]   │
└───────────────────────────┘
```
*Valores fictícios, em um mês com quatro pagamentos semanais.*

- **Períodos:** semana (segunda a domingo), quinzena (1 a 15 e 16 ao fim do mês), mês, trimestre, ano ou datas escolhidas.
- **Filtros:** tudo, trabalho ou pessoal, categoria, pessoa ou empresa e carro.
- **Painel:** ganhos, gastos e quanto sobrou; gastos por categoria; evolução no tempo; maiores estabelecimentos; e, para motoristas, quanto dos ganhos vai para o carro.
- **Interação:** tocar em uma barra filtra o painel e leva aos registros e comprovantes que formam aquele valor.
- **Tabelas:** por categoria, estabelecimento e período, com total, participação e variação. No celular, mostram o essencial. No computador, todas as colunas e a ordenação.
- **Comparação justa:** um período em andamento é comparado com a mesma quantidade de dias do anterior.
- Os valores entram na data do pagamento. Um mês com cinco aluguéis semanais mostra os cinco, com um aviso.
- **Exportação:** relatório em PDF, pronto para apresentar, e tabela em CSV.
- Todo gráfico tem o valor escrito e não depende só da cor.

### Categorias
O app sugere a categoria pelo nome do estabelecimento, como posto, mercado, padaria ou bar. Quando a pessoa corrige, ele lembra da escolha para aquele estabelecimento. Tudo fica no aparelho.

A análise usa **o estabelecimento e o total da nota**. Ler cada produto comprado fica para depois, porque a foto de cupom erra muito nesse nível.

### Onde economizar
As sugestões aparecem após quatro semanas de registros. Antes disso, o app mostra quanto falta. Cada uma traz o motivo, o valor estimado e os registros usados no cálculo.

| O app percebe | Exemplo de sugestão |
|---|---|
| Categoria ao menos 20% e R$ 50 acima da média dos três períodos anteriores | "Mercado subiu R$ 180 em relação à sua média." |
| Quatro ou mais compras pequenas no mês em padaria, bar ou lanche | "Foram 14 compras em padaria, somando R$ 210. Com 4 a menos, sobrariam cerca de R$ 60." |
| Postos com preços diferentes por litro | "No posto mais barato que você usa, a economia seria de R$ 90 no mês." |
| Consumo do carro piorou ao menos 10% | "O carro fez 9 km/l, contra 10,5 antes. Vale verificar pneus e manutenção." |
| Custos do carro cresceram em relação aos ganhos | "De cada R$ 100 ganhos, R$ 67 foram para o carro. Antes, eram R$ 58." |

- São exibidas no máximo três por vez, começando pela maior economia.
- A pessoa pode **virar meta**, **adiar** ou **não sugerir mais**. O tom informa, sem julgar.
- Remédios, consultas e escola não geram sugestão de corte.

### Metas e investimento
- Uma sugestão aceita vira meta, como "gastar até R$ 900 por semana com combustível". O app acompanha o resultado.
- A economia pode ter um destino: reserva, dívida, entrada de um carro ou outro objetivo.
- Um simulador mostra quanto a economia vira em 6, 12 e 24 meses. O rendimento começa em zero, e a pessoa digita a taxa que quiser, já que as taxas mudam.
- A tela lembra que quitar dívida cara e formar reserva costumam vir antes de investir.
- **O app não recomenda produto, banco, ação ou fundo.** Isso pode exigir habilitação profissional e criaria risco para o Yuri. A simulação avisa que não é promessa de ganho.

### Dados pessoais
Nome, telefone e cidade, todos opcionais e guardados só no cofre. O app não pede CPF, CNH, senha de banco nem dados de cartão.

### Backup e exportação
- Backup completo criptografado, que pode ser restaurado.
- Planilha CSV e comprovantes em ZIP, por período. O app avisa que esses arquivos saem sem criptografia.

## 7. Segurança

**Nenhum sistema é 100% à prova de invasão.** O objetivo é reduzir os riscos e garantir que uma falha no Firebase não exponha dados financeiros, porque eles não estão lá.

### Cofre
- Uma chave aleatória criptografa registros e arquivos com AES-256-GCM, usando a criptografia do próprio navegador e um valor inicial novo a cada gravação.
- Essa chave é protegida pela senha do cofre, com PBKDF2-SHA-256 e ao menos 600 mil repetições, e também pelo código de recuperação.
- A senha tem no mínimo 10 caracteres, e o app recusa as mais comuns.
- O cofre bloqueia após 5 minutos sem uso, com tempo ajustável, e ao sair da conta.
- Um arquivo recebido do banco com o cofre bloqueado é criptografado com a chave pública do cofre até o desbloqueio.
- **Sem a senha e sem o código, ninguém recupera os dados, nem o Yuri.** O app exige confirmar o código no primeiro acesso.

### Aplicação e repositório
- Regras do Firebase negam tudo por padrão. Cada conta grava só o próprio uso e a própria avaliação, em formato e tamanho limitados. Só o administrador lê o conjunto.
- A permissão de administrador é definida no servidor, nunca no código do app.
- A configuração pública do Firebase aparece no navegador por natureza e não é senha. Ela será restrita aos endereços do app. Quem protege os dados são as regras.
- Nenhum segredo vai para o GitHub. A verificação de segredos e de dependências roda a cada alteração.
- Política de conteúdo restritiva, sem anúncios nem rastreadores. Os arquivos de leitura de imagem são servidos pelo próprio app.
- Textos digitados ou lidos nunca são executados como código. O CSV neutraliza fórmulas.
- Registros de erro não incluem valores, nomes nem textos de comprovantes.

## 8. LGPD

- Política de privacidade e termos em linguagem simples, com data e versão. Eles dizem o que é coletado, para quê, por quanto tempo e com quem fica, incluindo o processamento pelo Google fora do Brasil.
- Só o necessário para a conta é obrigatório. **O registro do último uso é opcional** e pode ser desligado. A avaliação é voluntária.
- "Excluir conta" apaga a conta, o uso, a avaliação, os dados do aparelho e a pasta do app no Drive. Se uma etapa falhar, o app informa e permite tentar de novo.
- Haverá um canal de contato para privacidade. O Yuri precisa informar um e-mail público próprio para isso.
- Este projeto aplica boas práticas, mas não substitui a revisão de um advogado antes de uma divulgação ampla.

## 9. Contagem e avaliações

- **Contas criadas:** total de logins com aceite da política.
- **Ativas em 7 e 30 dias:** apenas quem permitiu registrar o uso. O app grava só a data, no máximo uma vez por dia. O painel avisa que o número real pode ser maior.
- **Avaliação:** nota de 1 a 5 e sugestão de até 1.000 caracteres, uma por conta e editável. O app convida após 10 registros, uma única vez, e a opção fica sempre no menu.
- Ao lado do campo haverá o aviso: "Não inclua dados pessoais ou financeiros".

## 10. Construção

- **App:** React, TypeScript e Vite, instalável como PWA. Tailwind para o visual.
- **No aparelho:** IndexedDB. PDF.js e Tesseract.js, carregados só na primeira leitura.
- **Contas e números:** Firebase Authentication e Firestore, no plano gratuito, sem cartão. Firestore em São Paulo.
- **Arquivos:** Google Drive, só com a permissão `drive.appdata`.
- **Publicação:** Vercel, no plano gratuito para uso não comercial. Se o app passar a gerar receita, a hospedagem deve ser revista.

### Sincronização
- O aparelho é a fonte de trabalho, e o app abre sem internet depois do primeiro acesso.
- Cada aparelho grava no Drive o próprio arquivo criptografado de registros. Ao sincronizar, o app lê os arquivos de todos os aparelhos e junta os registros. Assim, um aparelho não sobrescreve o arquivo do outro.
- Se o mesmo registro mudou em dois lugares, vale a alteração mais recente. Exclusões também são sincronizadas.
- Comprovantes são arquivos separados e não mudam depois de gravados.
- A permissão do Google dura cerca de uma hora. Depois, o app pode pedir um toque em "Sincronizar". A tela sempre mostra o que ainda não foi enviado.
- Se o Firebase estiver fora do ar, quem já entrou continua usando o app no aparelho.

### Testes obrigatórios
- **Cálculos:** resumo do mês, aluguel, parcelas, consumo, períodos, comparações, metas e simulador. Cada regra de economia é testada no limite em que deve ou não aparecer.
- **Leitura:** comprovantes fictícios de vários formatos. Nenhum documento real vai para o repositório.
- **Cofre:** senha errada, arquivo adulterado, recuperação e ausência de dados legíveis no aparelho e no Drive.
- **Regras do Firebase:** visitante, usuário comum tentando ler ou alterar dados de outro, usuário tentando virar administrador.
- **Sincronização:** dois aparelhos, sem internet, conflito, exclusão e envio interrompido.
- **Fluxo completo:** celular e computador, com verificação de acessibilidade.

## 11. Etapas

1. **Prova técnica:** login, pasta do Drive e leitura de comprovantes em Android, iPhone e computador. Se o login no app instalado falhar em algum deles, o desenho é revisto antes de seguir.
2. **Proposta visual** para aprovação.
3. **Comprovantes:** cofre, captura, conferência, busca e compartilhamento. O Yuri já consegue usar no aparelho.
4. **Sincronização, backup e restauração.**
5. **Carro, contas a pagar, ganhos e resumo.**
6. **Relatórios, sugestões de economia, metas e simulador.**
7. **Demonstração, avaliações, painel, política e exclusão da conta.**
8. **Revisão de segurança, README com imagens e material para o LinkedIn.** Só então ocorre a divulgação.

### Venda no futuro
- Contribuições de terceiros só entram com autorização para uso também em versão comercial. Sem isso, o Yuri não poderia vender o conjunto com outra licença.
- Dependências precisam ter licença compatível com a AGPL e com uma versão comercial.
- Antes da divulgação: consultar a marca no INPI e o endereço no Registro.br.
- Antes de gerar receita: trocar o plano gratuito da Vercel, que é só para uso não comercial.

### Fora da primeira versão
Lojas de aplicativos, conexão com bancos, integração com Uber e 99, login por e-mail, contas compartilhadas, declaração de imposto, leitura de cada produto da nota, recomendação de investimentos e inteligência artificial paga.

## 12. O que depende do Yuri

- Criar o repositório público no GitHub, conta `yuricatundadev`, pelo formulário que aparecerá na conversa.
- Criar ou autorizar o projeto no Firebase e a tela de login do Google.
- Conectar o repositório à Vercel.
- Informar um e-mail público para contato de privacidade.
- Testar em um celular real com comprovantes próprios, sem enviá-los ao repositório.
