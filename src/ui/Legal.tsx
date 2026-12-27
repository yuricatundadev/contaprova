import { Page } from './common'

export const POLICY_VERSION = '2026-12-27'
const CONTACT = import.meta.env.VITE_PRIVACY_EMAIL as string | undefined
const Contact = () => (CONTACT ? <a href={`mailto:${CONTACT}`}>{CONTACT}</a> : <a href="https://github.com/yuricatundadev/contaprova/issues">página do projeto no GitHub</a>)

export const Legal = ({ kind, back = '#/' }: { kind: 'privacidade' | 'termos'; back?: string }) => (kind === 'privacidade' ? (
  <Page title="Política de privacidade" back={back}><article className="legal">
    <p>Versão de 27/12/2026. Responsável: Yuri Catunda.</p>
    <h2>O que fica só com você</h2>
    <p>Comprovantes, valores, nomes, dados do carro, metas e dados pessoais do perfil são criptografados no seu aparelho, com a senha do seu cofre. A cópia criptografada vai para uma pasta reservada ao app no seu próprio Google Drive. O responsável não recebe esses dados e não tem como abri-los.</p>
    <h2>O que o responsável recebe</h2>
    <ul>
      <li><strong>Conta:</strong> e-mail, nome e foto que o Google informa no login, a data de criação da conta e a versão desta política que você aceitou. Servem para fazer o login funcionar e contar quantas contas existem.</li>
      <li><strong>Data do último uso:</strong> só se você permitir. Serve para saber quantas pessoas usam o app. Você pode desligar em “Mais”.</li>
      <li><strong>Avaliação:</strong> nota e sugestão, só se você enviar. Serve para melhorar o app.</li>
    </ul>
    <p>O e-mail das contas é visível ao responsável no console do Firebase. O painel de números não mostra nomes nem e-mails.</p>
    <h2>Com quem e onde</h2>
    <p>O login e esses três dados ficam no Firebase, serviço do Google. Parte do processamento pode acontecer fora do Brasil. O app é hospedado na Hostinger, que recebe dados técnicos de acesso, como o endereço IP. Não há anúncios, rastreadores nem venda de dados.</p>
    <h2>Bases legais</h2>
    <p>A conta é tratada para executar o serviço que você pediu. O registro de uso e a avaliação dependem do seu consentimento, que pode ser retirado quando quiser.</p>
    <h2>Por quanto tempo</h2>
    <p>Enquanto a conta existir. Ao usar “Excluir conta e dados”, em “Mais”, são apagados a conta, o registro de uso, a avaliação, os dados deste aparelho e a pasta do app no seu Drive. Cópias que você exportou e dados em outros aparelhos precisam ser apagados por você.</p>
    <h2>Seus direitos</h2>
    <p>Você pode confirmar, acessar, corrigir, levar e apagar seus dados, além de retirar o consentimento. Quase tudo está em “Mais”. Para o restante, fale por <Contact />. Você também pode procurar a Autoridade Nacional de Proteção de Dados (ANPD).</p>
    <h2>Segurança</h2>
    <p>Nenhum sistema é totalmente à prova de invasão. Use uma senha de cofre que você não usa em outro lugar e guarde o código de recuperação. Sem os dois, ninguém consegue recuperar seus registros.</p>
  </article></Page>
) : (
  <Page title="Termos de uso" back={back}><article className="legal">
    <p>Versão de 27/12/2026.</p>
    <p>O Contaprova é gratuito e tem código aberto, com a licença AGPL-3.0. É oferecido como está, sem garantia de funcionamento contínuo.</p>
    <ul>
      <li>Você é responsável pela senha do cofre, pelo código de recuperação e pelos backups. Sem senha e sem código, os dados não podem ser recuperados.</li>
      <li>Confira sempre os dados lidos do comprovante. A leitura automática pode errar.</li>
      <li>Relatórios, sugestões de economia e simulações são informativos. Não são consultoria financeira, contábil ou jurídica nem recomendação de investimento.</li>
      <li>Guarde o documento original quando a lei ou um contrato exigir.</li>
      <li>Guarde apenas documentos que você pode manter e compartilhar.</li>
      <li>O app não tem vínculo com Google, Uber, 99, bancos ou locadoras.</li>
    </ul>
    <p>Dúvidas: <Contact />.</p>
  </article></Page>
))
