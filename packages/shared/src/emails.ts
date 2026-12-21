/** Transactional email copy and layout. All 18 templates render in English, isiZulu and Afrikaans. */
export type EmailLocale = "en" | "zu" | "af";

export type EmailTemplateKey =
  | "verify_email"
  | "welcome"
  | "quote_ready"
  | "order_confirmation"
  | "credit_approved"
  | "credit_declined"
  | "funds_received"
  | "order_in_delivery"
  | "order_delivered"
  | "order_cancelled"
  | "payment_reminder"
  | "cart_reminder"
  | "creator_application_received"
  | "creator_approved"
  | "creator_earning_confirmed"
  | "creator_payout_paid"
  | "supplier_content_review"
  | "supplier_order_request";

export const EMAIL_TEMPLATE_KEYS: readonly EmailTemplateKey[] = [
  "verify_email",
  "welcome",
  "quote_ready",
  "order_confirmation",
  "credit_approved",
  "credit_declined",
  "funds_received",
  "order_in_delivery",
  "order_delivered",
  "order_cancelled",
  "payment_reminder",
  "cart_reminder",
  "creator_application_received",
  "creator_approved",
  "creator_earning_confirmed",
  "creator_payout_paid",
  "supplier_content_review",
  "supplier_order_request",
];

type Trio = Record<EmailLocale, string>;
type Data = Record<string, string | number | undefined>;

const t = (en: string, zu: string, af: string): Trio => ({ en, zu, af });
const pick = (locale: EmailLocale, value: Trio): string => value[locale];

const escapeHtml = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const data = (input: Data, key: string, fallback = ""): string => {
  const value = input[key];
  return value === undefined || value === null ? fallback : String(value);
};

const money = (input: Data, key: string): string => {
  const cents = Number(input[key] ?? 0);
  return `R${(cents / 100).toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

interface Copy {
  subject: Trio;
  heading: Trio;
  paragraphs: (input: Data) => Trio[];
  cta?: Trio;
}

const COPY: Record<EmailTemplateKey, Copy> = {
  verify_email: {
    subject: t(
      "Verify your email for Aggregated Aggregates",
      "Qinisekisa i-imeyili yakho ku-Aggregated Aggregates",
      "Verifieer jou e-pos vir Aggregated Aggregates",
    ),
    heading: t("Verify your email", "Qinisekisa i-imeyili yakho", "Verifieer jou e-pos"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, use the button below to sign in. The link expires in ${data(input, "expiresMinutes", "15")} minutes.`,
        `Sawubona ${data(input, "name", "muntu")}, sebenzisa inkinobho engezansi ukungena. Isixhumanisi siphelelwa emizuzwini engu-${data(input, "expiresMinutes", "15")}.`,
        `Hallo ${data(input, "name", "daar")}, gebruik die knoppie hieronder om aan te meld. Die skakel verval oor ${data(input, "expiresMinutes", "15")} minute.`,
      ),
      t(
        "If you did not ask for this email, you can ignore it.",
        "Uma ungacelanga le imeyili, ungayishaya indiva.",
        "As jy nie om hierdie e-pos gevra het nie, kan jy dit ignoreer.",
      ),
    ],
    cta: t("Sign in", "Ngena", "Meld aan"),
  },
  welcome: {
    subject: t("Welcome to Aggregated Aggregates", "Siyakwamukela ku-Aggregated Aggregates", "Welkom by Aggregated Aggregates"),
    heading: t("Welcome aboard", "Siyakwamukela", "Welkom aan boord"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, your email is verified. Shop on credit, build a project, or apply to become a creator.`,
        `Sawubona ${data(input, "name", "muntu")}, i-imeyili yakho iqinisekisiwe. Thenga ngesikweletu, yakha iphrojekthi, noma ufake isicelo sokuba umdali.`,
        `Hallo ${data(input, "name", "daar")}, jou e-pos is geverifieer. Koop op krediet, bou 'n projek, of aansoek doen om 'n skepper te word.`,
      ),
    ],
    cta: t("Start shopping", "Qala ukuthenga", "Begin inkopies doen"),
  },
  quote_ready: {
    subject: t("Your quote is ready", "Isilinganiso sakho silungile", "Jou kwotasie is gereed"),
    heading: t("Your quote is ready", "Isilinganiso sakho silungile", "Jou kwotasie is gereed"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, quote ${data(input, "quoteRef")} is ready at ${money(input, "totalCents")}. The price is locked for 30 days.`,
        `Sawubona ${data(input, "name", "muntu")}, isilinganiso ${data(input, "quoteRef")} silungile ngo-${money(input, "totalCents")}. Intengo igcinwe izinsuku ezingama-30.`,
        `Hallo ${data(input, "name", "daar")}, kwotasie ${data(input, "quoteRef")} is gereed teen ${money(input, "totalCents")}. Die prys is 30 dae vas.`,
      ),
    ],
    cta: t("Review quote", "Bukeza isilinganiso", "Hersien kwotasie"),
  },
  order_confirmation: {
    subject: t("Order confirmed", "I-oda iqinisekisiwe", "Bestelling bevestig"),
    heading: t("Order confirmed", "I-oda iqinisekisiwe", "Bestelling bevestig"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, order ${data(input, "orderRef")} is in for ${money(input, "totalCents")}. We will keep you posted at every step.`,
        `Sawubona ${data(input, "name", "muntu")}, i-oda ${data(input, "orderRef")} ingenile ngo-${money(input, "totalCents")}. Sizokwazisa esigabeni ngasinye.`,
        `Hallo ${data(input, "name", "daar")}, bestelling ${data(input, "orderRef")} is in vir ${money(input, "totalCents")}. Ons hou jou op hoogte by elke stap.`,
      ),
    ],
    cta: t("Track order", "Landela i-oda", "Volg bestelling"),
  },
  credit_approved: {
    subject: t("Your credit is approved", "Isikweletu sakho sivunyiwe", "Jou krediet is goedgekeur"),
    heading: t("Credit approved", "Isikweletu sivunyiwe", "Krediet goedgekeur"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, Nedbank approved the credit for order ${data(input, "orderRef")}. We will place the supplier order next.`,
        `Sawubona ${data(input, "name", "muntu")}, i-Nedbank ivume isikweletu se-oda ${data(input, "orderRef")}. Sizobe sesifaka i-oda lomhlinzeki.`,
        `Hallo ${data(input, "name", "daar")}, Nedbank het die krediet vir bestelling ${data(input, "orderRef")} goedgekeur. Ons plaas volgende die verskafferbestelling.`,
      ),
    ],
    cta: t("View order", "Buka i-oda", "Bekyk bestelling"),
  },
  credit_declined: {
    subject: t("We could not approve the credit", "Asikwazanga ukwamukela isikweletu", "Ons kon nie die krediet goedkeur nie"),
    heading: t("Credit not approved", "Isikweletu asivunyelwanga", "Krediet nie goedgekeur nie"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, the credit for order ${data(input, "orderRef")} was not approved. Reason: ${data(input, "reason", "affordability")}.`,
        `Sawubona ${data(input, "name", "muntu")}, isikweletu se-oda ${data(input, "orderRef")} asivunyelwanga. Isizathu: ${data(input, "reason", "ukukwazi ukukhokha")}.`,
        `Hallo ${data(input, "name", "daar")}, die krediet vir bestelling ${data(input, "orderRef")} is nie goedgekeur nie. Rede: ${data(input, "reason", "bekostigbaarheid")}.`,
      ),
      t(
        "You can review the decision or try a smaller basket.",
        "Ungabuyekeza isinqumo noma uzame isepha elincane.",
        "Jy kan die besluit hersien of 'n kleiner mandjie probeer.",
      ),
    ],
    cta: t("See options", "Bona izinketho", "Sien opsies"),
  },
  funds_received: {
    subject: t("Funds received, order moving", "Imali itholiwe, i-oda liyaqhubeka", "Fondse ontvang, bestelling beweeg"),
    heading: t("Funds received", "Imali itholiwe", "Fondse ontvang"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, we received the funds for order ${data(input, "orderRef")} and will place the supplier order now.`,
        `Sawubona ${data(input, "name", "muntu")}, sithole imali ye-oda ${data(input, "orderRef")} futhi sizofaka i-oda lomhlinzeki manje.`,
        `Hallo ${data(input, "name", "daar")}, ons het die fondse vir bestelling ${data(input, "orderRef")} ontvang en plaas nou die verskafferbestelling.`,
      ),
    ],
    cta: t("Track order", "Landela i-oda", "Volg bestelling"),
  },
  order_in_delivery: {
    subject: t("Your order is on the way", "I-oda lakho lisendleleni", "Jou bestelling is op pad"),
    heading: t("On the way", "Lisendleleni", "Op pad"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, order ${data(input, "orderRef")} is in delivery. We will confirm when it arrives.`,
        `Sawubona ${data(input, "name", "muntu")}, i-oda ${data(input, "orderRef")} lisendleleni. Sizokuqinisekisa uma lifika.`,
        `Hallo ${data(input, "name", "daar")}, bestelling ${data(input, "orderRef")} is in aflewering. Ons bevestig wanneer dit aankom.`,
      ),
    ],
    cta: t("Track order", "Landela i-oda", "Volg bestelling"),
  },
  order_delivered: {
    subject: t("Order delivered", "I-oda lihanjisiwe", "Bestelling afgelewer"),
    heading: t("Delivered", "Kuhanjisiwe", "Afgelewer"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, order ${data(input, "orderRef")} is delivered. Tell us how it went, or open a return if something is wrong.`,
        `Sawubona ${data(input, "name", "muntu")}, i-oda ${data(input, "orderRef")} lihanjisiwe. Sitshele ukuthi kuhamba kanjani, noma vula ukubuyisela uma kukhona okungalungile.`,
        `Hallo ${data(input, "name", "daar")}, bestelling ${data(input, "orderRef")} is afgelewer. Vertel ons hoe dit gegaan het, of open 'n terugstuur as iets verkeerd is.`,
      ),
    ],
    cta: t("View order", "Buka i-oda", "Bekyk bestelling"),
  },
  order_cancelled: {
    subject: t("Order cancelled", "I-oda likhanseliwe", "Bestelling gekanselleer"),
    heading: t("Order cancelled", "I-oda likhanseliwe", "Bestelling gekanselleer"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, order ${data(input, "orderRef")} was cancelled. Any refund or unwind update will follow separately.`,
        `Sawubona ${data(input, "name", "muntu")}, i-oda ${data(input, "orderRef")} likhanseliwe. Noma yisiphi isibuyiselo noma isibuyekezo sokuhoxiswa sizolandela ngokwehlukana.`,
        `Hallo ${data(input, "name", "daar")}, bestelling ${data(input, "orderRef")} is gekanselleer. Enige terugbetaling of onttrekking-opdatering volg afsonderlik.`,
      ),
    ],
    cta: t("Contact support", "Xhumana nosekelo", "Kontak ondersteuning"),
  },
  payment_reminder: {
    subject: t("Payment reminder", "Isikhumbuzo sokukhokha", "Betalingsherinnering"),
    heading: t("Payment due soon", "Inkokhelo iseduze", "Betaling binnekort verskuldig"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, ${money(input, "amountCents")} for order ${data(input, "orderRef")} is due on ${data(input, "dueDate")}.`,
        `Sawubona ${data(input, "name", "muntu")}, ${money(input, "amountCents")} ye-oda ${data(input, "orderRef")} ikhokhwa ngo-${data(input, "dueDate")}.`,
        `Hallo ${data(input, "name", "daar")}, ${money(input, "amountCents")} vir bestelling ${data(input, "orderRef")} is betaalbaar op ${data(input, "dueDate")}.`,
      ),
    ],
    cta: t("View payment", "Buka inkokhelo", "Bekyk betaling"),
  },
  cart_reminder: {
    subject: t("Your basket is still waiting", "Ibhakede lakho lisalindile", "Jou mandjie wag nog"),
    heading: t("Still deciding?", "Usanquma?", "Nog aan die besluit?"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, you asked us to remind you about the ${data(input, "itemCount", "items")} items in your basket. Prices can change, so check the basket before you continue.`,
        `Sawubona ${data(input, "name", "muntu")}, ucele ukuthi sikukhumbuze ngezinto ezingama-${data(input, "itemCount", "items")} ezisebhakedeni lakho. Amanani angashintsha, ngakho hlola ibhakede ngaphambi kokuqhubeka.`,
        `Hallo ${data(input, "name", "daar")}, jy het gevra dat ons jou herinner aan die ${data(input, "itemCount", "items")} items in jou mandjie. Pryse kan verander, so kyk weer na die mandjie voordat jy voortgaan.`,
      ),
      t(
        `This is the one reminder you asked for. Unsubscribe at any time: ${data(input, "unsubscribeUrl")}`,
        `Lesi yisikhumbuzo esisodwa osicele sona. Ungayeka noma nini: ${data(input, "unsubscribeUrl")}`,
        `Dit is die een herinnering waarvoor jy gevra het. Teken enige tyd uit: ${data(input, "unsubscribeUrl")}`,
      ),
    ],
    cta: t("Return to basket", "Buyela ebhakedeni", "Gaan terug na mandjie"),
  },
  creator_application_received: {
    subject: t("We received your creator application", "Sithole isicelo sakho sokuba umdali", "Ons het jou skepper-aansoek ontvang"),
    heading: t("Application received", "Isicelo sitholiwe", "Aansoek ontvang"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, we received your application for @${data(input, "handle")}. We review new creators within two working days.`,
        `Sawubona ${data(input, "name", "muntu")}, sithole isicelo sakho sika-@${data(input, "handle")}. Sibuyekeza abadali abasha zinsuku ezimbili zokusebenza.`,
        `Hallo ${data(input, "name", "daar")}, ons het jou aansoek vir @${data(input, "handle")} ontvang. Ons hersien nuwe skeppers binne twee werksdae.`,
      ),
    ],
  },
  creator_approved: {
    subject: t("You are a creator", "Ungumdali", "Jy is 'n skepper"),
    heading: t("You are approved", "Uvunyiwe", "Jy is goedgekeur"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, @${data(input, "handle")} is live. Create referral links and earn on materials and services, never on fees or interest.`,
        `Sawubona ${data(input, "name", "muntu")}, @${data(input, "handle")} iyasebenza. Dala izixhumanisi zokudlulisela futhi uzuze kuzinto nezinsizakalo, hhayi izimali noma inzalo.`,
        `Hallo ${data(input, "name", "daar")}, @${data(input, "handle")} is lewendig. Skep verwysingskakels en verdien op materiaal en dienste, nooit op fooie of rente nie.`,
      ),
    ],
    cta: t("Open creator dashboard", "Vula idashibhodi yomdali", "Open skepper-paneel"),
  },
  creator_earning_confirmed: {
    subject: t("Creator reward confirmed", "Umvuzo womdali uqinisekisiwe", "Skepper-beloning bevestig"),
    heading: t("Reward confirmed", "Umvuzo uqinisekisiwe", "Beloning bevestig"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, ${money(input, "amountCents")} from order ${data(input, "orderRef")} is confirmed and joins the next monthly EFT payout.`,
        `Sawubona ${data(input, "name", "muntu")}, ${money(input, "amountCents")} ye-oda ${data(input, "orderRef")} iqinisekisiwe futhi izongena enkokhelweni yanyanga zonke ye-EFT.`,
        `Hallo ${data(input, "name", "daar")}, ${money(input, "amountCents")} van bestelling ${data(input, "orderRef")} is bevestig en sluit by die volgende maandelikse EFT-betaling aan.`,
      ),
    ],
    cta: t("View earnings", "Buka imali engenayo", "Bekyk verdienste"),
  },
  creator_payout_paid: {
    subject: t("Creator payout sent", "Inkokhelo yomdali ithunyelwe", "Skepper-betaling gestuur"),
    heading: t("Payout sent", "Inkokhelo ithunyelwe", "Betaling gestuur"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, we sent ${money(input, "amountCents")} for ${data(input, "period")}. Reference ${data(input, "reference")}.`,
        `Sawubona ${data(input, "name", "muntu")}, sithumele ${money(input, "amountCents")} ngo-${data(input, "period")}. Inombolo yesithenjwa ${data(input, "reference")}.`,
        `Hallo ${data(input, "name", "daar")}, ons het ${money(input, "amountCents")} vir ${data(input, "period")} gestuur. Verwysing ${data(input, "reference")}.`,
      ),
    ],
    cta: t("View statement", "Buka isitatimende", "Bekyk staat"),
  },
  supplier_order_request: {
    subject: t(
      "Supplier order {{orderRef}} needs confirmation",
      "I-oda yomhlinzeki {{orderRef}} idinga ukuqinisekiswa",
      "Verskafferbestelling {{orderRef}} moet bevestig word",
    ),
    heading: t("Confirm this order", "Qinisekisa le oda", "Bevestig hierdie bestelling"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", data(input, "supplier", "there"))}, Aggregated Aggregates placed order ${data(input, "orderRef")} for ${money(input, "amountCents")}. Please confirm stock and delivery within four business hours, by ${data(input, "dueAt")}.`,
        `Sawubona ${data(input, "name", data(input, "supplier", "muntu"))}, i-Aggregated Aggregates ifake i-oda ${data(input, "orderRef")} ngo-${money(input, "amountCents")}. Sicela uqinisekise isitokwe nokulethwa phakathi namahora amane okusebenza, ngo-${data(input, "dueAt")}.`,
        `Hallo ${data(input, "name", data(input, "supplier", "daar"))}, Aggregated Aggregates het bestelling ${data(input, "orderRef")} vir ${money(input, "amountCents")} geplaas. Bevestig asseblief voorraad en aflewering binne vier werksure, teen ${data(input, "dueAt")}.`,
      ),
      t(
        "If you cannot supply, reply with the reason so we can find an alternative and keep the customer informed.",
        "Uma ungakwazi ukuhlinzeka, phendula ngesizathu ukuze sithole enye indlela futhi sigcine ikhasimende laziswa.",
        "As jy nie kan lewer nie, antwoord met die rede sodat ons 'n alternatief kan vind en die kliënt ingelig kan hou.",
      ),
    ],
    cta: t("Open supplier portal", "Vula iphothali yomhlinzeki", "Open verskaffer-portaal"),
  },
  supplier_content_review: {
    subject: t(
      "Supplier content review result",
      "Umphumela wokubuyekezwa kokuqukethwe komhlinzeki",
      "Uitslag van verskaffer-inhoudresensie",
    ),
    heading: t("Content review result", "Umphumela wokubuyekezwa", "Inhoudresensie-uitslag"),
    paragraphs: (input) => [
      t(
        `Hi ${data(input, "name", "there")}, your content for ${data(input, "supplier")} was ${data(input, "outcome", "reviewed")}. ${data(input, "note")}`,
        `Sawubona ${data(input, "name", "muntu")}, okuqukethwe kwakho kwe-${data(input, "supplier")} ${data(input, "outcome", "kubuyekeziwe")}. ${data(input, "note")}`,
        `Hallo ${data(input, "name", "daar")}, jou inhoud vir ${data(input, "supplier")} is ${data(input, "outcome", "hersien")}. ${data(input, "note")}`,
      ),
    ],
    cta: t("Open supplier portal", "Vula iphothali yomhlinzeki", "Open verskaffer-portaal"),
  },
};

const layout = (locale: EmailLocale, heading: string, paragraphs: string[], cta?: { label: string; url: string }): string => {
  const labels = {
    en: { footer: "Aggregated Aggregates · credit.aggregated.besbpo.co.za", help: "Questions? Reply to this email." },
    zu: { footer: "Aggregated Aggregates · credit.aggregated.besbpo.co.za", help: "Imibuzo? Phendula le imeyili." },
    af: { footer: "Aggregated Aggregates · credit.aggregated.besbpo.co.za", help: "Vrae? Antwoord hierdie e-pos." },
  }[locale];
  return `<!doctype html>
<html lang="${locale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;background:#f4f1ea;color:#1c1c1a;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ea;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf8;border:1px solid #d8d2c4;border-radius:12px;overflow:hidden">
<tr><td style="background:#14231f;color:#f4f1ea;padding:20px 24px;font-size:18px;font-weight:bold">Aggregated Aggregates</td></tr>
<tr><td style="padding:28px 24px">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25">${escapeHtml(heading)}</h1>
${paragraphs.map((paragraph) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55">${escapeHtml(paragraph)}</p>`).join("")}
${cta ? `<p style="margin:24px 0 0"><a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#c7a24a;color:#14231f;text-decoration:none;font-weight:bold;padding:12px 18px;border-radius:8px">${escapeHtml(cta.label)}</a></p>` : ""}
</td></tr>
<tr><td style="padding:18px 24px;border-top:1px solid #e4dfd4;font-size:12px;line-height:1.5;color:#5b625d">
${escapeHtml(labels.help)}<br>${escapeHtml(labels.footer)}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
};

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function renderEmail(key: EmailTemplateKey, locale: EmailLocale, input: Data = {}): RenderedEmail {
  const copy = COPY[key];
  const paragraphs = copy.paragraphs(input).map((paragraph) => pick(locale, paragraph));
  const ctaLabel = copy.cta ? pick(locale, copy.cta) : undefined;
  const url = data(input, "url");
  const subject = pick(locale, copy.subject);
  const heading = pick(locale, copy.heading);
  const text = [heading, ...paragraphs, ...(ctaLabel && url ? [`${ctaLabel}: ${url}`] : [])].join("\n\n");
  return {
    subject,
    html: layout(locale, heading, paragraphs, ctaLabel && url ? { label: ctaLabel, url } : undefined),
    text,
  };
}

export function localeFromLanguage(value: string | null | undefined): EmailLocale {
  const first = (value ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
  if (first.startsWith("zu")) return "zu";
  if (first.startsWith("af")) return "af";
  return "en";
}
