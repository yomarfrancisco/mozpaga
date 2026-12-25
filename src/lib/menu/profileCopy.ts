import type { AppLanguage } from '@/store/useAppLanguage'

export function profileCopy(language: AppLanguage) {
  const pt = language === 'pt'
  return {
    verified: pt ? 'Verificado' : 'Verified',
    notVerified: pt ? 'Não verificado' : 'Not verified',
    route: pt ? 'Rota' : 'Route',
    language: pt ? 'Idioma' : 'Language',
    activity: pt ? 'Actividade' : 'Activity',
    payments: pt ? 'Pagamentos' : 'Payments',
    earnings: pt ? 'Ganhos' : 'Earnings',
    proofPayment: pt ? 'Comprovativo de pagamento' : 'Proof of payment',
    proofEarnings: pt ? 'Comprovativo de ganhos' : 'Proof of earnings',
    download: pt ? 'Descarregar' : 'Download',
    earlierMonth: pt ? 'Mês anterior' : 'Earlier month',
    laterMonth: pt ? 'Mês seguinte' : 'Later month',
    weekdays: pt ? ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
    from: pt ? 'De' : 'From',
    to: pt ? 'Para' : 'To',
    todaysRate: pt ? 'Taxa de hoje' : 'Today’s rate',
    comingSoon: pt ? 'Em breve' : 'Coming soon',
    inUse: pt ? 'Em uso' : 'In use',
    logOut: pt ? 'Terminar sessão' : 'Log out',
    logOutAsk: pt ? 'Terminar sessão?' : 'Log out?',
    account: pt ? 'Conta' : 'Account',
    accounts: pt ? 'Contas' : 'Accounts',
    accountOptions: pt ? 'Opções da conta' : 'Account options',
    signOut: pt ? 'Terminar sessão' : 'Sign out',
    changePicture: pt ? 'Mudar fotografia' : 'Change picture',
    emailUs: pt ? 'Enviar email' : 'Email us',
    whatsappUs: pt ? 'WhatsApp' : 'WhatsApp us',
    developerDocs: pt ? 'Documentação' : 'Developer Docs',
    terms: pt ? 'Termos' : 'Terms of Service',
    privacy: pt ? 'Privacidade' : 'Privacy Policy',
    deleteAccount: pt ? 'Apagar conta' : 'Delete Account',
    deleteAsk: pt ? 'Apagar esta conta?' : 'Delete this account?',
    deleteBlockedPayment: pt ? 'Há um pagamento em curso.' : 'A payment is in progress.',
    deleteBlockedInvested: pt ? 'Ainda há dinheiro investido.' : 'Money is still invested.',
    deleteBlockedBoth: pt
      ? 'Há um pagamento em curso e ainda há dinheiro investido.'
      : 'A payment is in progress and money is still invested.',
    deleteNotOn: pt ? 'Ainda não é possível apagar a conta.' : 'Account deletion is not available yet.',
    pictureTooLarge: pt ? 'A imagem é demasiado grande. O máximo é 5 MB.' : 'Maximum file size is 5MB.',
    pictureType: pt ? 'Use JPEG, PNG, WebP ou HEIC.' : 'Please use JPEG, PNG, WebP, or HEIC.',
    pictureFailed: pt ? 'Não foi possível actualizar a fotografia.' : 'Could not update photo.',
    close: pt ? 'Fechar' : 'Close',
    cancel: pt ? 'Cancelar' : 'Cancel',
    disconnect: pt ? 'Desligar' : 'Disconnect',
    disconnectAsk: pt ? 'Desligar o Cursor?' : 'Disconnect Cursor?',
    connected: pt ? 'Ligado' : 'Connected',
    notConnected: pt ? 'Não ligado' : 'Not connected',
    waiting: pt ? 'A aguardar' : 'Waiting',
    connectTitle: pt ? 'Ligar o Cursor.' : 'Connect Cursor.',
    connectLine: pt
      ? 'Acompanha as taxas e põe o seu USDC a trabalhar, dentro dos seus limites.'
      : 'It watches rates and puts your USDC to work, within your limits.',
    pasteTitle: pt ? 'Agora cole no Cursor.' : 'Now paste it in Cursor.',
    pasteLine: pt ? 'Esta página actualiza quando ligar.' : 'This page updates when it connects.',
    connectedTitle: pt ? 'O Cursor está ligado.' : 'Cursor is\nconnected.',
    connectedLine: pt ? 'Pode ver as taxas e os seus pagamentos.' : 'It can see rates and your payments.',
    atWorkTitle: pt ? 'O Cursor está a trabalhar.' : 'Cursor is at work.',
    atWorkLine: pt
      ? 'Lê, e aloca dentro dos seus limites.'
      : 'It reads, and allocates within your limits.',
    read: pt ? 'Ler' : 'Read',
    readValue: pt ? 'Sim' : 'Yes',
    readHint: pt ? 'taxas, histórico' : 'rates, history',
    allocate: pt ? 'Alocar' : 'Allocate',
    allocateOff: pt ? 'Desligado' : 'Off',
    allocateHint: pt ? 'até desbloquear' : 'until unlocked',
    payouts: pt ? 'Pagamentos' : 'Payouts',
    payoutsNever: pt ? 'Nunca' : 'Never',
    payoutsHint: pt ? 'agentes não podem' : 'agents can’t',
    nextVault: pt ? 'A seguir, o seu cofre' : 'Next, your vault',
    openPhantom: pt ? 'Abrir na Phantom' : 'Open in Phantom',
    yourVault: pt ? 'O seu cofre' : 'Your vault',
    unlocked: pt ? 'Desbloqueado' : 'Unlocked',
    unlockedLine: pt ? 'O Cursor pode alocar o seu USDC.' : 'Cursor can allocate your USDC.',
    copyPrompt: pt ? 'Copiar pedido' : 'Copy prompt',
    copied: pt ? 'Copiado' : 'Copied',
    preparing: pt ? 'A preparar…' : 'Preparing…',
    unlockVault: pt ? 'Desbloquear cofre' : 'Unlock vault',
    goToVault: pt ? 'Ir para o cofre' : 'Go to vault',
    englishIn: pt ? 'Inglês' : 'English',
    portugueseIn: pt ? 'Português' : 'Portuguese',
  }
}

export function languageNameIn(language: AppLanguage, code: AppLanguage) {
  const copy = profileCopy(language)
  return code === 'pt' ? copy.portugueseIn : copy.englishIn
}
