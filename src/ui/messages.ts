const MESSAGES: Record<string, string> = {
  'too-large': 'O arquivo passa de 10 MB. Envie uma versão menor.',
  unsupported: 'Use uma imagem JPG, PNG ou WebP, ou um PDF. No iPhone, tire a foto pelo app ou salve a imagem como JPG.',
  'pdf-password': 'Este PDF tem senha. Salve uma cópia sem senha e tente de novo.',
  unreadable: 'Não consegui ler o texto. O arquivo está guardado aqui: preencha os campos à mão.',
  expired: 'A conexão com o Google expirou. Conecte de novo.',
  forbidden: 'O Google não liberou a pasta do app. Conecte de novo e marque a permissão do Drive.',
  'drive-off': 'O Google Drive ainda não foi ativado no projeto do app. O responsável precisa ativar a Google Drive API e esperar alguns minutos.',
  'no-return': 'O Google não devolveu o seu login ao app. Toque em Entrar com Google de novo.',
  quota: 'Seu Google Drive está cheio. Libere espaço e sincronize de novo.',
  offline: 'Sem internet. Tudo continua salvo neste aparelho.',
  cancelled: 'A janela do Google foi fechada antes de terminar.',
  'popup-blocked': 'O navegador bloqueou a janela do Google. Use a opção sem janela.',
  'recent-login': 'Por segurança, o Google pede um login novo. Conecte de novo e repita.',
  'erase-incomplete': 'Outro aparelho ainda está enviando dados. Feche o app nele e repita.',
  'drive-denied': 'Marque a permissão do Google Drive para guardar seus dados.',
  'wrong-secret': 'Senha incorreta. Confira e tente de novo.',
  corrupted: 'Este conteúdo está danificado e não pôde ser aberto.',
  'vault-mismatch': 'Já existe outro cofre no seu Drive. Saia da conta neste aparelho e entre de novo para usá-lo.',
  'invalid-backup': 'Este arquivo não é um backup do Contaprova.',
  'wrong-account': 'Você entrou com outra conta Google. Use a mesma conta deste cofre.',
}
export const messageFor = (error: unknown) => {
  const { code = '', detail } = (error ?? {}) as { code?: string; detail?: string }
  return MESSAGES[code] ?? `Algo deu errado. Tente de novo.${detail ? ` Código: ${detail}.` : ''}`
}
export const isConfigured = () => !!import.meta.env.VITE_FIREBASE_API_KEY
