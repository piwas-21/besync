import type { SupportedLocale } from './types'

// ============================================================================
// PREHEADER TEXT (Email Preview Optimization)
// ============================================================================

interface PreheaderContent {
  waitlist: Record<SupportedLocale, string>
  alreadyRegistered: Record<SupportedLocale, string>
  contact: string
}

export const preheaderTexts: PreheaderContent = {
  waitlist: {
    en: "You're officially on the BeSync waitlist! We'll notify you when we launch.",
    nl: "Je staat officieel op de BeSync wachtlijst! We laten je weten wanneer we lanceren.",
    tr: "BeSync bekleme listesine resmi olarak katıldınız! Lansman olduğunda size haber vereceğiz.",
    fr: "Vous êtes officiellement sur la liste d'attente BeSync ! Nous vous préviendrons au lancement.",
    de: "Du bist offiziell auf der BeSync Warteliste! Wir benachrichtigen dich beim Launch.",
    es: "¡Estás oficialmente en la lista de espera de BeSync! Te avisaremos cuando lancemos.",
  },
  alreadyRegistered: {
    en: "Good news — you're already on our waitlist! No action needed.",
    nl: "Goed nieuws — je staat al op onze wachtlijst! Geen actie nodig.",
    tr: "İyi haber — zaten bekleme listemizdesiniz! Herhangi bir işlem gerekmez.",
    fr: "Bonne nouvelle — vous êtes déjà sur notre liste ! Aucune action requise.",
    de: "Gute Nachrichten — du bist bereits auf unserer Warteliste! Keine Aktion erforderlich.",
    es: "¡Buenas noticias — ya estás en nuestra lista! No se requiere acción.",
  },
  contact: "New contact form submission received — check details inside.",
}

// ============================================================================
// UNSUBSCRIBE CONTENT (GDPR/CAN-SPAM Compliance)
// ============================================================================

interface UnsubscribeContent {
  text: Record<SupportedLocale, string>
  linkText: Record<SupportedLocale, string>
}

export const unsubscribeContent: UnsubscribeContent = {
  text: {
    en: "Don't want to receive these emails?",
    nl: "Wil je deze e-mails niet meer ontvangen?",
    tr: "Bu e-postaları almak istemiyor musunuz?",
    fr: "Vous ne voulez plus recevoir ces emails ?",
    de: "Möchtest du diese E-Mails nicht mehr erhalten?",
    es: "¿No quieres recibir estos correos?",
  },
  linkText: {
    en: "Unsubscribe",
    nl: "Uitschrijven",
    tr: "Abonelikten çık",
    fr: "Se désabonner",
    de: "Abmelden",
    es: "Cancelar suscripción",
  },
}
