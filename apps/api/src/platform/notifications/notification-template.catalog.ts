export type TemplateLocale = "en" | "am";
export type TemplateText = { smsBody: string; inAppTitle: string; inAppBody: string };
export type NotificationTemplateDefault = {
  templateCode: string;
  name: string;
  category: string;
  channels: ("SMS" | "IN_APP")[];
  variables: string[];
  exampleValues: Record<string, string>;
  translations: Record<TemplateLocale, TemplateText>;
};

const text = (en: TemplateText, am: TemplateText): Record<TemplateLocale, TemplateText> => ({ en, am });

export function readTemplateContent(value: unknown, fallback?: TemplateText): TemplateText {
  const root = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const english = root.en && typeof root.en === "object" && !Array.isArray(root.en) ? root.en as Record<string, unknown> : {};
  const amharic = root.am && typeof root.am === "object" && !Array.isArray(root.am) ? root.am as Record<string, unknown> : {};
  const output = {} as TemplateText;
  for (const field of ["smsBody", "inAppTitle", "inAppBody"] as const) {
    const value = [root[field], english[field], amharic[field], fallback?.[field]].find((item) => typeof item === "string" && item.trim());
    output[field] = typeof value === "string" ? value.trim() : "";
  }
  return output;
}

/** Stable application event keys. Admins edit text and activation, never event identity. */
export const NOTIFICATION_TEMPLATE_DEFAULTS: NotificationTemplateDefault[] = [
  {
    templateCode: "EDIR_CONTRIBUTION_DUE_REMINDER", name: "EDIR contribution reminder", category: "EDIR", channels: ["SMS", "IN_APP"],
    variables: ["workspaceName", "amount", "currency", "dueDate"],
    exampleValues: { workspaceName: "Abune Gorgorios EDIR", amount: "500.00", currency: "ETB", dueDate: "December 5, 2026" },
    translations: text(
      { smsBody: "Reminder: your contribution to {{workspaceName}} due {{dueDate}} is still unpaid. Amount: {{currency}} {{amount}}.", inAppTitle: "Contribution still unpaid", inAppBody: "Your contribution of {{currency}} {{amount}} due {{dueDate}} is still unpaid." },
      { smsBody: "ማሳሰቢያ፦ ለ{{workspaceName}} በ{{dueDate}} የሚከፈለው መዋጮ አልተከፈለም። መጠን፦ {{currency}} {{amount}}።", inAppTitle: "መዋጮው አልተከፈለም", inAppBody: "በ{{dueDate}} የሚከፈለው {{currency}} {{amount}} መዋጮ አልተከፈለም።" },
    ),
  },
  {
    templateCode: "EQUB_CONTRIBUTION_DUE_REMINDER", name: "EQUB contribution reminder", category: "EQUB", channels: ["SMS"],
    variables: ["cycleName", "roundNo", "amount", "currency", "dueDate"],
    exampleValues: { cycleName: "December 2026", roundNo: "2", amount: "1,000.00", currency: "ETB", dueDate: "December 5, 2026" },
    translations: text(
      { smsBody: "Reminder: your {{cycleName}} Round {{roundNo}} contribution due {{dueDate}} is still unpaid. Amount: {{currency}} {{amount}}.", inAppTitle: "Round contribution still unpaid", inAppBody: "Your Round {{roundNo}} contribution of {{currency}} {{amount}} due {{dueDate}} is still unpaid." },
      { smsBody: "ማሳሰቢያ፦ ለ{{cycleName}} ዙር {{roundNo}} በ{{dueDate}} የሚከፈለው መዋጮ አልተከፈለም። መጠን፦ {{currency}} {{amount}}።", inAppTitle: "የዙር መዋጮ አልተከፈለም", inAppBody: "በ{{dueDate}} የሚከፈለው የዙር {{roundNo}} {{currency}} {{amount}} መዋጮ አልተከፈለም።" },
    ),
  },
  {
    templateCode: "EDIR_PAYMENT_RECORDED", name: "EDIR payment recorded", category: "EDIR", channels: ["SMS", "IN_APP"],
    variables: ["amount", "currency"], exampleValues: { amount: "500.00", currency: "ETB" },
    translations: text(
      { smsBody: "Payment recorded. Amount: {{currency}} {{amount}}.", inAppTitle: "Payment recorded", inAppBody: "Your payment of {{currency}} {{amount}} was recorded." },
      { smsBody: "ክፍያው ተመዝግቧል። መጠን፦ {{currency}} {{amount}}።", inAppTitle: "ክፍያው ተመዝግቧል", inAppBody: "የ{{currency}} {{amount}} ክፍያዎ ተመዝግቧል።" },
    ),
  },
  {
    templateCode: "EDIR_TIRUMBA_REPORTED", name: "EDIR Tirumba notice", category: "EDIR", channels: ["SMS"],
    variables: ["affectedPersonName", "householdName", "memberNumber", "dateOfDeath"], exampleValues: { affectedPersonName: "Abebe Kebede", householdName: "Kebede Alemu", memberNumber: "12", dateOfDeath: "December 5, 2026" },
    translations: text(
      { smsBody: "Tirumba notice: {{affectedPersonName}} passed away on {{dateOfDeath}}.", inAppTitle: "", inAppBody: "" },
      { smsBody: "የቲሩምባ ማሳወቂያ፦ {{affectedPersonName}} በ{{dateOfDeath}} አርፈዋል።", inAppTitle: "", inAppBody: "" },
    ),
  },
  {
    templateCode: "EDIR_MEETING_SCHEDULED", name: "EDIR meeting announcement", category: "EDIR", channels: ["SMS"],
    variables: ["title", "scheduledDate"], exampleValues: { title: "General meeting", scheduledDate: "December 5, 2026 at 10:00" },
    translations: text(
      { smsBody: "EDIR meeting: {{title}} is scheduled for {{scheduledDate}}.", inAppTitle: "", inAppBody: "" },
      { smsBody: "የEDIR ስብሰባ፦ {{title}} በ{{scheduledDate}} ይካሄዳል።", inAppTitle: "", inAppBody: "" },
    ),
  },
  {
    templateCode: "EDIR_PAYMENT_REQUEST_APPROVED", name: "EDIR reported payment approved", category: "EDIR", channels: ["SMS", "IN_APP"],
    variables: ["amount", "currency"], exampleValues: { amount: "500.00", currency: "ETB" },
    translations: text(
      { smsBody: "Payment approved. Amount: {{currency}} {{amount}}.", inAppTitle: "Payment approved", inAppBody: "Your reported payment of {{currency}} {{amount}} was approved." },
      { smsBody: "ክፍያው ጸድቋል። መጠን፦ {{currency}} {{amount}}።", inAppTitle: "ክፍያው ጸድቋል", inAppBody: "ያሳወቁት {{currency}} {{amount}} ክፍያ ጸድቋል።" },
    ),
  },
  {
    templateCode: "EQUB_PAYMENT_RECORDED", name: "EQUB payment recorded", category: "EQUB", channels: ["SMS", "IN_APP"],
    variables: ["amount", "currency", "rounds"], exampleValues: { amount: "1,000.00", currency: "ETB", rounds: "2" },
    translations: text(
      { smsBody: "Payment recorded. Amount: {{currency}} {{amount}}. Round(s): {{rounds}}.", inAppTitle: "Payment recorded", inAppBody: "Your payment of {{currency}} {{amount}} was recorded for round(s) {{rounds}}." },
      { smsBody: "ክፍያው ተመዝግቧል። መጠን፦ {{currency}} {{amount}}። ዙር፦ {{rounds}}።", inAppTitle: "ክፍያው ተመዝግቧል", inAppBody: "የ{{currency}} {{amount}} ክፍያዎ ለዙር {{rounds}} ተመዝግቧል።" },
    ),
  },
  {
    templateCode: "EQUB_PAYMENT_REQUEST_APPROVED", name: "EQUB payment request approved", category: "EQUB", channels: ["SMS", "IN_APP"],
    variables: ["amount", "currency", "rounds"], exampleValues: { amount: "1,000.00", currency: "ETB", rounds: "2" },
    translations: text(
      { smsBody: "Payment approved. Amount: {{currency}} {{amount}}. Round(s): {{rounds}}.", inAppTitle: "Payment approved", inAppBody: "Your payment of {{currency}} {{amount}} was approved for round(s) {{rounds}}." },
      { smsBody: "Payment approved. Amount: {{currency}} {{amount}}. Round(s): {{rounds}}.", inAppTitle: "Payment approved", inAppBody: "Your payment of {{currency}} {{amount}} was approved for round(s) {{rounds}}." },
    ),
  },
  {
    templateCode: "EQUB_SUBSCRIPTION_INSTALLMENT_APPROVED", name: "EQUB subscription installment approved", category: "EQUB", channels: ["SMS", "IN_APP"],
    variables: ["installmentNo", "amount", "currency", "cycleName"], exampleValues: { installmentNo: "2", amount: "250.00", currency: "ETB", cycleName: "December 2026" },
    translations: text(
      { smsBody: "EQUB subscription payment for {{cycleName}}, round {{installmentNo}} approved. Amount: {{currency}} {{amount}}.", inAppTitle: "Round subscription payment approved", inAppBody: "Round {{installmentNo}} subscription payment for {{cycleName}} was approved: {{currency}} {{amount}}." },
      { smsBody: "የ{{cycleName}} የEQUB የዙር {{installmentNo}} የደንበኝነት ክፍያ ጸድቋል። መጠን፦ {{currency}} {{amount}}።", inAppTitle: "የዙር የደንበኝነት ክፍያ ጸድቋል", inAppBody: "የ{{cycleName}} የዙር {{installmentNo}} ክፍያ ጸድቋል፦ {{currency}} {{amount}}።" },
    ),
  },
  {
    templateCode: "EQUB_PAYOUT_DISBURSED", name: "EQUB payout sent", category: "EQUB", channels: ["SMS"],
    variables: ["amount", "currency"], exampleValues: { amount: "10,000.00", currency: "ETB" },
    translations: text(
      { smsBody: "Payout sent. Amount: {{currency}} {{amount}}.", inAppTitle: "Payout sent", inAppBody: "Your payout of {{currency}} {{amount}} was sent." },
      { smsBody: "የውጤት ክፍያ ተልኳል። መጠን፦ {{currency}} {{amount}}።", inAppTitle: "የውጤት ክፍያ ተልኳል", inAppBody: "የ{{currency}} {{amount}} የውጤት ክፍያዎ ተልኳል።" },
    ),
  },
  {
    templateCode: "EQUB_PAYOUT_PAID", name: "EQUB payout notification", category: "EQUB", channels: ["IN_APP"],
    variables: ["round", "amount"], exampleValues: { round: "2", amount: "10,000.00" },
    translations: text(
      { smsBody: "", inAppTitle: "Round payout completed", inAppBody: "Round {{round}} payout of ETB {{amount}} was completed." },
      { smsBody: "", inAppTitle: "የዙር ክፍያ ተጠናቋል", inAppBody: "የዙር {{round}} የETB {{amount}} ክፍያ ተጠናቋል።" },
    ),
  },
  {
    templateCode: "EQUB_DRAW_WINNER_SELECTED", name: "EQUB draw winner announcement", category: "EQUB", channels: ["SMS"],
    variables: ["round", "winnerName", "position"], exampleValues: { round: "2", winnerName: "Abebe Kebede", position: "3" },
    translations: text(
      { smsBody: "EQUB draw: Round {{round}} winner is {{winnerName}} (position {{position}}).", inAppTitle: "Round winner selected", inAppBody: "{{winnerName}} won Round {{round}} at position {{position}}." },
      { smsBody: "የEQUB ዕጣ፦ የዙር {{round}} አሸናፊ {{winnerName}} (ቦታ {{position}}) ነው።", inAppTitle: "የዙር አሸናፊ ተመርጧል", inAppBody: "{{winnerName}} በዙር {{round}} ቦታ {{position}} አሸንፏል።" },
    ),
  },
  {
    templateCode: "EQUB_YOU_WON", name: "EQUB winner notification", category: "EQUB", channels: ["IN_APP"],
    variables: ["round", "position", "amount"], exampleValues: { round: "2", position: "3", amount: "10,000.00" },
    translations: text(
      { smsBody: "", inAppTitle: "You won this round", inAppBody: "You won Round {{round}} at position {{position}}. Pot: ETB {{amount}}." },
      { smsBody: "", inAppTitle: "ይህን ዙር አሸንፈዋል", inAppBody: "በዙር {{round}} ቦታ {{position}} አሸንፈዋል። የገንዘብ ሽልማት፦ ETB {{amount}}።" },
    ),
  },
  {
    templateCode: "EQUB_WINNER_ANNOUNCED", name: "EQUB winner announcement", category: "EQUB", channels: ["IN_APP"],
    variables: ["round", "position", "winnerName"], exampleValues: { round: "2", position: "3", winnerName: "Abebe Kebede" },
    translations: text(
      { smsBody: "", inAppTitle: "Round winner", inAppBody: "{{winnerName}} won Round {{round}} at position {{position}}." },
      { smsBody: "", inAppTitle: "የዙር አሸናፊ", inAppBody: "{{winnerName}} በዙር {{round}} ቦታ {{position}} አሸንፏል።" },
    ),
  },
  {
    templateCode: "EQUB_CYCLE_FINISHED", name: "EQUB cycle completed", category: "EQUB", channels: ["SMS"],
    variables: ["cycleName"], exampleValues: { cycleName: "December 2026" },
    translations: text(
      { smsBody: "The EQUB cycle {{cycleName}} is complete. Thank you for participating.", inAppTitle: "EQUB cycle completed", inAppBody: "The EQUB cycle {{cycleName}} is complete." },
      { smsBody: "የEQUB ዙር {{cycleName}} ተጠናቋል። ስለተሳተፉ እናመሰግናለን።", inAppTitle: "የEQUB ዙር ተጠናቋል", inAppBody: "የEQUB ዙር {{cycleName}} ተጠናቋል።" },
    ),
  },
];

// Complete English and Amharic copy for every built-in event and both channels.
// Keep the Amharic source as UTF-8; old seeded values may contain mojibake and
// are repaired from this catalog when the admin page loads.
const COMPLETE_TEMPLATE_COPY: Record<string, Record<TemplateLocale, TemplateText>> = {
  EDIR_CONTRIBUTION_DUE_REMINDER: {
    en: { smsBody: "Reminder: your contribution to {{workspaceName}} due {{dueDate}} is unpaid. Amount: {{currency}} {{amount}}.", inAppTitle: "Contribution unpaid", inAppBody: "Your {{currency}} {{amount}} contribution to {{workspaceName}} is due {{dueDate}}." },
    am: { smsBody: "ማሳሰቢያ፦ ለ{{workspaceName}} በ{{dueDate}} የሚከፈለው መዋጮ አልተከፈለም። መጠን፦ {{currency}} {{amount}}።", inAppTitle: "መዋጮው አልተከፈለም", inAppBody: "ለ{{workspaceName}} በ{{dueDate}} የሚከፈለው {{currency}} {{amount}} መዋጮ አልተከፈለም።" },
  },
  EQUB_CONTRIBUTION_DUE_REMINDER: {
    en: { smsBody: "Reminder: your {{cycleName}} Round {{roundNo}} contribution due {{dueDate}} is unpaid. Amount: {{currency}} {{amount}}.", inAppTitle: "Round contribution unpaid", inAppBody: "Your Round {{roundNo}} contribution of {{currency}} {{amount}} is due {{dueDate}}." },
    am: { smsBody: "ማሳሰቢያ፦ ለ{{cycleName}} ዙር {{roundNo}} በ{{dueDate}} የሚከፈለው መዋጮ አልተከፈለም። መጠን፦ {{currency}} {{amount}}።", inAppTitle: "የዙር መዋጮ አልተከፈለም", inAppBody: "የዙር {{roundNo}} {{currency}} {{amount}} መዋጮ በ{{dueDate}} መከፈል አለበት።" },
  },
  EDIR_PAYMENT_RECORDED: {
    en: { smsBody: "Payment recorded. Amount: {{currency}} {{amount}}.", inAppTitle: "Payment recorded", inAppBody: "Your payment of {{currency}} {{amount}} was recorded." },
    am: { smsBody: "ክፍያው ተመዝግቧል። መጠን፦ {{currency}} {{amount}}።", inAppTitle: "ክፍያ ተመዝግቧል", inAppBody: "የ{{currency}} {{amount}} ክፍያዎ ተመዝግቧል።" },
  },
  EDIR_TIRUMBA_REPORTED: {
    en: { smsBody: "Tirumba notice: {{affectedPersonName}} of household #{{memberNumber}} {{householdName}} passed away on {{dateOfDeath}}.", inAppTitle: "Tirumba notice", inAppBody: "{{affectedPersonName}} of household #{{memberNumber}} {{householdName}} passed away on {{dateOfDeath}}. Please review the notice." },
    am: { smsBody: "የሀዘን ማሳወቂያ፦ የአባል ቁጥር {{memberNumber}} የ{{householdName}} ቤተሰብ አባል የሆኑት {{affectedPersonName}} በ{{dateOfDeath}} ከዚህ ዓለም በሞት ተለይተዋል። በሀዘኑ እንድትካፈሉ እናሳውቃለን።", inAppTitle: "የሀዘን ማሳወቂያ (ጥሩምባ)", inAppBody: "የአባል ቁጥር {{memberNumber}} የ{{householdName}} ቤተሰብ አባል የሆኑት {{affectedPersonName}} በ{{dateOfDeath}} ከዚህ ዓለም በሞት ተለይተዋል። የዕድሩ አባላት በሀዘኑ እንድትካፈሉና ቤተሰቡን እንድታጽናኑ በአክብሮት እናሳውቃለን።" },
  },
  EDIR_MEETING_SCHEDULED: {
    en: { smsBody: "EDIR meeting: {{title}} is scheduled for {{scheduledDate}}.", inAppTitle: "Meeting scheduled", inAppBody: "{{title}} is scheduled for {{scheduledDate}}." },
    am: { smsBody: "የዕድር ስብሰባ፦ {{title}} በ{{scheduledDate}} ይካሄዳል።", inAppTitle: "ስብሰባ ተቀጥሯል", inAppBody: "{{title}} በ{{scheduledDate}} ይካሄዳል።" },
  },
  EDIR_PAYMENT_REQUEST_APPROVED: {
    en: { smsBody: "Payment approved. Amount: {{currency}} {{amount}}.", inAppTitle: "Payment approved", inAppBody: "Your reported payment of {{currency}} {{amount}} was approved." },
    am: { smsBody: "ክፍያው ጸድቋል። መጠን፦ {{currency}} {{amount}}።", inAppTitle: "ክፍያ ጸድቋል", inAppBody: "ያሳወቁት {{currency}} {{amount}} ክፍያ ጸድቋል።" },
  },
  EQUB_PAYMENT_RECORDED: {
    en: { smsBody: "Payment recorded. Amount: {{currency}} {{amount}}. Round(s): {{rounds}}.", inAppTitle: "Payment recorded", inAppBody: "Your {{currency}} {{amount}} payment was recorded for round(s) {{rounds}}." },
    am: { smsBody: "ክፍያው ተመዝግቧል። መጠን፦ {{currency}} {{amount}}። ዙር፦ {{rounds}}።", inAppTitle: "ክፍያ ተመዝግቧል", inAppBody: "የ{{currency}} {{amount}} ክፍያዎ ለዙር {{rounds}} ተመዝግቧል።" },
  },
  EQUB_SUBSCRIPTION_INSTALLMENT_APPROVED: {
    en: { smsBody: "EQUB subscription for {{cycleName}}, round {{installmentNo}} approved. Amount: {{currency}} {{amount}}.", inAppTitle: "Round subscription approved", inAppBody: "Round {{installmentNo}} subscription for {{cycleName}} was approved: {{currency}} {{amount}}." },
    am: { smsBody: "የ{{cycleName}} የዙር {{installmentNo}} የእቁብ ክፍያ ጸድቋል። መጠን፦ {{currency}} {{amount}}።", inAppTitle: "የዙር ክፍያ ጸድቋል", inAppBody: "የ{{cycleName}} ዙር {{installmentNo}} የእቁብ ክፍያ {{currency}} {{amount}} ጸድቋል።" },
  },
  EQUB_PAYOUT_DISBURSED: {
    en: { smsBody: "Payout sent. Amount: {{currency}} {{amount}}.", inAppTitle: "Payout sent", inAppBody: "Your payout of {{currency}} {{amount}} was sent." },
    am: { smsBody: "የእቁብ ክፍያ ተልኳል። መጠን፦ {{currency}} {{amount}}።", inAppTitle: "ክፍያ ተልኳል", inAppBody: "የ{{currency}} {{amount}} ክፍያዎ ተልኳል።" },
  },
  EQUB_PAYOUT_PAID: {
    en: { smsBody: "Payout completed for Round {{round}}. Amount: ETB {{amount}}.", inAppTitle: "Round payout completed", inAppBody: "Round {{round}} payout of ETB {{amount}} was completed." },
    am: { smsBody: "የዙር {{round}} ክፍያ ተጠናቋል። መጠን፦ ETB {{amount}}።", inAppTitle: "የዙር ክፍያ ተጠናቋል", inAppBody: "የዙር {{round}} ETB {{amount}} ክፍያ ተጠናቋል።" },
  },
  EQUB_DRAW_WINNER_SELECTED: {
    en: { smsBody: "EQUB draw: Round {{round}} winner is {{winnerName}} (position {{position}}).", inAppTitle: "Round winner selected", inAppBody: "{{winnerName}} won Round {{round}} at position {{position}}." },
    am: { smsBody: "የእቁብ ዕጣ፦ የዙር {{round}} አሸናፊ {{winnerName}} (ቦታ {{position}}) ነው።", inAppTitle: "የዙር አሸናፊ ተመርጧል", inAppBody: "{{winnerName}} በዙር {{round}} ቦታ {{position}} አሸንፈዋል።" },
  },
  EQUB_YOU_WON: {
    en: { smsBody: "You won Round {{round}} at position {{position}}. Pot: ETB {{amount}}.", inAppTitle: "You won this round", inAppBody: "You won Round {{round}} at position {{position}}. Pot: ETB {{amount}}." },
    am: { smsBody: "በዙር {{round}} ቦታ {{position}} አሸንፈዋል። የገንዘብ ሽልማት፦ ETB {{amount}}።", inAppTitle: "በዚህ ዙር አሸንፈዋል", inAppBody: "በዙር {{round}} ቦታ {{position}} አሸንፈዋል። የገንዘብ ሽልማት፦ ETB {{amount}}።" },
  },
  EQUB_WINNER_ANNOUNCED: {
    en: { smsBody: "Round {{round}} winner: {{winnerName}}, position {{position}}.", inAppTitle: "Round winner", inAppBody: "{{winnerName}} won Round {{round}} at position {{position}}." },
    am: { smsBody: "የዙር {{round}} አሸናፊ፦ {{winnerName}}፣ ቦታ {{position}}።", inAppTitle: "የዙር አሸናፊ", inAppBody: "{{winnerName}} በዙር {{round}} ቦታ {{position}} አሸንፈዋል።" },
  },
  EQUB_CYCLE_FINISHED: {
    en: { smsBody: "The EQUB cycle {{cycleName}} is complete. Thank you for participating.", inAppTitle: "EQUB cycle completed", inAppBody: "The EQUB cycle {{cycleName}} is complete." },
    am: { smsBody: "የእቁብ ዑደት {{cycleName}} ተጠናቋል። ስለተሳተፉ እናመሰግናለን።", inAppTitle: "የእቁብ ዑደት ተጠናቋል", inAppBody: "የእቁብ ዑደት {{cycleName}} ተጠናቋል።" },
  },
};

for (const item of NOTIFICATION_TEMPLATE_DEFAULTS) {
  const completeCopy = COMPLETE_TEMPLATE_COPY[item.templateCode];
  if (completeCopy) item.translations = completeCopy;
}

NOTIFICATION_TEMPLATE_DEFAULTS.push(
  {
    templateCode: "PLATFORM_EQUB_INSTALLMENT_SUBMITTED", name: "EQUB round payment awaiting approval", category: "PLATFORM", channels: ["SMS", "IN_APP"],
    variables: ["organizationName", "cycleName", "installmentNo", "amount", "currency"],
    exampleValues: { organizationName: "Abune Gorgorios EQUB", cycleName: "December 2026", installmentNo: "2", amount: "250.00", currency: "ETB" },
    translations: text(
      { smsBody: "{{organizationName}} submitted its {{currency}} {{amount}} subscription payment for Round {{installmentNo}} of {{cycleName}}. It is awaiting platform approval.", inAppTitle: "EQUB round payment awaiting approval", inAppBody: "{{organizationName}} submitted {{currency}} {{amount}} for Round {{installmentNo}} of {{cycleName}}. Review the payment in Platform EQUB." },
      { smsBody: "{{organizationName}} ለ{{cycleName}} ዙር {{installmentNo}} የ{{currency}} {{amount}} የእቁብ ክፍያ አስገብቷል። የፕላትፎርም ማረጋገጫ ይጠብቃል።", inAppTitle: "የእቁብ ዙር ክፍያ ማረጋገጫ ይጠብቃል", inAppBody: "{{organizationName}} ለ{{cycleName}} ዙር {{installmentNo}} {{currency}} {{amount}} አስገብቷል። ክፍያውን በፕላትፎርም እቁብ ይመልከቱ።" },
    ),
  },
  {
    templateCode: "EQUB_NEXT_CYCLE_MEMBER_ADDED", name: "EQUB member added to next EQUB registration", category: "EQUB", channels: ["SMS", "IN_APP"],
    variables: ["memberName", "cycleName"], exampleValues: { memberName: "Abebe Kebede", cycleName: "December 2026" },
    translations: text(
      { smsBody: "You have been added to the registration list for the next EQUB after {{cycleName}}.", inAppTitle: "Added to next EQUB registration", inAppBody: "You have been added to the registration list for the next EQUB after {{cycleName}}." },
      { smsBody: "ከ{{cycleName}} በኋላ በሚጀምረው ቀጣይ እቁብ እንዲሳተፉ ተመርጠዋል።", inAppTitle: "ለቀጣይ እቁብ ተመርጠዋል", inAppBody: "ከ{{cycleName}} በኋላ በሚጀምረው ቀጣይ እቁብ እንዲሳተፉ ተመርጠዋል።" },
    ),
  },
  {
    templateCode: "EQUB_NEXT_CYCLE_MEMBER_REMOVED", name: "EQUB member removed from next EQUB registration", category: "EQUB", channels: ["SMS", "IN_APP"],
    variables: ["memberName", "cycleName"], exampleValues: { memberName: "Abebe Kebede", cycleName: "December 2026" },
    translations: text(
      { smsBody: "You have been removed from the registration list for the next EQUB after {{cycleName}}.", inAppTitle: "Next EQUB registration updated", inAppBody: "You have been removed from the registration list for the next EQUB after {{cycleName}}." },
      { smsBody: "ከ{{cycleName}} በኋላ በሚጀምረው ቀጣይ እቁብ ለመሳተፍ ከተመረጡት ውስጥ ተሰርዘዋል።", inAppTitle: "የቀጣይ እቁብ ምርጫ ተቀይሯል", inAppBody: "ከ{{cycleName}} በኋላ በሚጀምረው ቀጣይ እቁብ ለመሳተፍ ከተመረጡት ውስጥ ተሰርዘዋል።" },
    ),
  },
);

// Keep the admin catalog aligned with every event currently rendered in the
// notification bell. Codes are also the runtime assignment key used by SMS
// and in-app delivery, so an administrator-created template must target one
// of these application event codes (or a future code added by the application).
const ADDITIONAL_EVENT_TEMPLATES: Array<{ code: string; name: string; category: "EDIR" | "EQUB" }> = [
  { code: "EDIR_PAYMENT_REQUEST_SUBMITTED", name: "EDIR payment submitted", category: "EDIR" },
  { code: "EDIR_PAYMENT_REQUEST_REJECTED", name: "EDIR payment rejected", category: "EDIR" },
  { code: "EDIR_PENALTY_FEE_ASSIGNED", name: "EDIR penalty assigned", category: "EDIR" },
  { code: "EDIR_FAMILY_REQUEST_SUBMITTED", name: "EDIR family request submitted", category: "EDIR" },
  { code: "EDIR_FAMILY_REQUEST_APPROVED", name: "EDIR family request approved", category: "EDIR" },
  { code: "EDIR_FAMILY_REQUEST_REJECTED", name: "EDIR family request rejected", category: "EDIR" },
  { code: "EDIR_DEATH_REPORTED_BY_MEMBER", name: "EDIR death reported", category: "EDIR" },
  { code: "EDIR_DEATH_REPORT_CONFIRMED", name: "EDIR death report confirmed", category: "EDIR" },
  { code: "EDIR_DEATH_REPORT_REJECTED", name: "EDIR death report rejected", category: "EDIR" },
  { code: "EDIR_SUPPORT_APPROVED", name: "EDIR support approved", category: "EDIR" },
  { code: "EDIR_SUPPORT_REJECTED", name: "EDIR support rejected", category: "EDIR" },
  { code: "EDIR_SUPPORT_DELIVERED", name: "EDIR support delivered", category: "EDIR" },
  { code: "EDIR_ACTIVITY_ASSIGNED", name: "EDIR activity assigned", category: "EDIR" },
  { code: "EDIR_PLAN_UPDATED", name: "EDIR plan updated", category: "EDIR" },
  { code: "EQUB_PAYMENT_REQUEST_SUBMITTED", name: "EQUB payment submitted", category: "EQUB" },
  { code: "EQUB_PAYMENT_REQUEST_REJECTED", name: "EQUB payment rejected", category: "EQUB" },
  { code: "EQUB_SUBSCRIPTION_INSTALLMENT_REJECTED", name: "EQUB subscription payment rejected", category: "EQUB" },
  { code: "EQUB_ROUND_OPENED", name: "EQUB round opened", category: "EQUB" },
  { code: "EQUB_PENALTY_ADDED", name: "EQUB penalty added", category: "EQUB" },
  { code: "EQUB_PENALTY_WAIVED", name: "EQUB penalty waived", category: "EQUB" },
  { code: "EQUB_ROUND_MISSED", name: "EQUB missed round", category: "EQUB" },
  { code: "EQUB_SIGNATURE_NEEDED", name: "EQUB signature needed", category: "EQUB" },
  { code: "EQUB_TURN_SOLD", name: "EQUB turn sold", category: "EQUB" },
  { code: "EQUB_TURN_BOUGHT", name: "EQUB turn bought", category: "EQUB" },
  { code: "EQUB_CYCLE_REQUEST_APPROVED", name: "EQUB cycle request approved", category: "EQUB" },
  { code: "EQUB_CYCLE_REQUEST_REJECTED", name: "EQUB cycle request rejected", category: "EQUB" },
];

const existingTemplateCodes = new Set(NOTIFICATION_TEMPLATE_DEFAULTS.map(({ templateCode }) => templateCode));
const EVENT_TEMPLATE_VARIABLES: Record<string, { variables: string[]; examples: Record<string, string> }> = {
  EDIR_PAYMENT_REQUEST_SUBMITTED: { variables: ["memberName", "memberNumber", "amount"], examples: { memberName: "Abebe Kebede", memberNumber: "ED-018", amount: "500 ETB" } },
  EDIR_PAYMENT_REQUEST_REJECTED: { variables: ["amount", "reviewNote"], examples: { amount: "500 ETB", reviewNote: "Please attach the receipt." } },
  EDIR_PENALTY_FEE_ASSIGNED: { variables: ["amount", "reason", "dueDate"], examples: { amount: "100 ETB", reason: "Late contribution", dueDate: "December 5, 2026" } },
  EDIR_FAMILY_REQUEST_SUBMITTED: { variables: ["memberName", "memberNumber", "names"], examples: { memberName: "Abebe Kebede", memberNumber: "ED-018", names: "Mekdes Kebede" } },
  EDIR_FAMILY_REQUEST_APPROVED: { variables: ["relatedPersonName"], examples: { relatedPersonName: "Mekdes Kebede" } },
  EDIR_FAMILY_REQUEST_REJECTED: { variables: ["relatedPersonName", "reviewNote"], examples: { relatedPersonName: "Mekdes Kebede", reviewNote: "Please correct the details." } },
  EDIR_DEATH_REPORT_CONFIRMED: { variables: ["affectedPersonName", "dateOfDeath"], examples: { affectedPersonName: "Abebe Kebede", dateOfDeath: "December 5, 2026" } },
  EDIR_DEATH_REPORT_REJECTED: { variables: ["affectedPersonName", "note"], examples: { affectedPersonName: "Abebe Kebede", note: "The details could not be verified." } },
  EDIR_DEATH_REPORTED_BY_MEMBER: { variables: ["affectedPersonName", "dateOfDeath"], examples: { affectedPersonName: "Abebe Kebede", dateOfDeath: "December 5, 2026" } },
  EDIR_SUPPORT_APPROVED: { variables: ["affectedPersonName", "amount", "currency"], examples: { affectedPersonName: "Abebe Kebede", amount: "5,000.00", currency: "ETB" } },
  EDIR_SUPPORT_REJECTED: { variables: ["affectedPersonName", "note"], examples: { affectedPersonName: "Abebe Kebede", note: "The request needs review." } },
  EDIR_SUPPORT_DELIVERED: { variables: ["affectedPersonName", "amount", "currency", "remainingAmount"], examples: { affectedPersonName: "Abebe Kebede", amount: "5,000.00", currency: "ETB", remainingAmount: "0.00" } },
  EDIR_ACTIVITY_ASSIGNED: { variables: ["activityType", "affectedPersonName", "scheduledDate"], examples: { activityType: "Serving", affectedPersonName: "Abebe Kebede", scheduledDate: "December 5, 2026" } },
  EDIR_PLAN_UPDATED: { variables: ["planName", "expiresAt"], examples: { planName: "Standard", expiresAt: "December 31, 2026" } },
  EQUB_PAYMENT_REQUEST_SUBMITTED: { variables: ["memberName", "position", "amount", "rounds"], examples: { memberName: "Abebe Kebede", position: "3", amount: "1,000 ETB", rounds: "2" } },
  EQUB_PAYMENT_REQUEST_REJECTED: { variables: ["amount", "reviewNote"], examples: { amount: "1,000 ETB", reviewNote: "Please attach the receipt." } },
  EQUB_SUBSCRIPTION_INSTALLMENT_REJECTED: { variables: ["installmentNo", "amountEtb", "cycleName"], examples: { installmentNo: "2", amountEtb: "250 ETB", cycleName: "December 2026" } },
  EQUB_ROUND_OPENED: { variables: ["round", "amount", "dueDate"], examples: { round: "2", amount: "1,000 ETB", dueDate: "December 5, 2026" } },
  EQUB_PENALTY_ADDED: { variables: ["amount", "reason"], examples: { amount: "100 ETB", reason: "Missed contribution" } },
  EQUB_PENALTY_WAIVED: { variables: ["amount", "reason"], examples: { amount: "100 ETB", reason: "Waived by the officer" } },
  EQUB_ROUND_MISSED: { variables: ["rounds", "reason"], examples: { rounds: "2", reason: "No payment received" } },
  EQUB_SIGNATURE_NEEDED: { variables: ["round", "role"], examples: { round: "2", role: "Chairperson" } },
  EQUB_TURN_SOLD: { variables: ["round", "buyerPosition"], examples: { round: "2", buyerPosition: "4" } },
  EQUB_TURN_BOUGHT: { variables: ["round"], examples: { round: "2" } },
  EQUB_CYCLE_REQUEST_APPROVED: { variables: ["cycleName"], examples: { cycleName: "December 2026" } },
  EQUB_CYCLE_REQUEST_REJECTED: { variables: ["reviewNote"], examples: { reviewNote: "Please update the request." } },
};
/** Placeholder ("sign in to view details") copy per event, in both languages. */
const GENERIC_TEMPLATE_TEXT = new Map<string, Set<string>>();
for (const event of ADDITIONAL_EVENT_TEMPLATES) {
  const subject = event.name.replace(/^EDIR |^EQUB /, "");
  GENERIC_TEMPLATE_TEXT.set(event.code, new Set([
    `BIQUEDIR ${event.category}: ${subject}. Sign in to view details.`,
    `There is an update about ${subject.toLowerCase()}. Sign in to view details.`,
    `BIQUEDIR ማሳወቂያ፦ ስለ ${subject} አዲስ መረጃ አለ።`,
    `ስለ ${subject} አዲስ መረጃ አለ። ዝርዝሩን ለማየት ይግቡ።`,
  ]));
}

/**
 * True for the auto-generated placeholder copy. Placeholder copy is never sent:
 * the event's own specific message (bell text or SMS fallback) is used instead.
 * Copy an admin has written is still used as written.
 */
export function isGenericTemplateText(templateCode: string, value: string | null | undefined) {
  return !!value && !!GENERIC_TEMPLATE_TEXT.get(templateCode)?.has(value.trim());
}

for (const event of ADDITIONAL_EVENT_TEMPLATES) {
  if (existingTemplateCodes.has(event.code)) continue;
  const subject = event.name.replace(/^EDIR |^EQUB /, "");
  const details = EVENT_TEMPLATE_VARIABLES[event.code] ?? { variables: [], examples: {} };
  NOTIFICATION_TEMPLATE_DEFAULTS.push({
    templateCode: event.code,
    name: event.name,
    category: event.category,
    channels: ["SMS", "IN_APP"],
    variables: details.variables,
    exampleValues: details.examples,
    translations: text(
      {
        smsBody: `BIQUEDIR ${event.category}: ${subject}. Sign in to view details.`,
        inAppTitle: event.name,
        inAppBody: `There is an update about ${subject.toLowerCase()}. Sign in to view details.`,
      },
      {
        smsBody: `BIQUEDIR ማሳወቂያ፦ ስለ ${subject} አዲስ መረጃ አለ።`,
        inAppTitle: "አዲስ ማሳወቂያ",
        inAppBody: `ስለ ${subject} አዲስ መረጃ አለ። ዝርዝሩን ለማየት ይግቡ።`,
      },
    ),
  });
}

// Events that have real built-in copy instead of the generic "sign in to view" text.
const SUPPORT_TEMPLATE_COPY: Record<string, Record<TemplateLocale, TemplateText>> = {
  EDIR_SUPPORT_APPROVED: text(
    { smsBody: "EDIR support of {{currency}} {{amount}} for {{affectedPersonName}} was approved.", inAppTitle: "Support approved", inAppBody: "Support of {{currency}} {{amount}} for {{affectedPersonName}} was approved." },
    { smsBody: "ለ{{affectedPersonName}} የ{{currency}} {{amount}} የዕድር ድጋፍ ጸድቋል።", inAppTitle: "ድጋፉ ጸድቋል", inAppBody: "ለ{{affectedPersonName}} የ{{currency}} {{amount}} ድጋፍ ጸድቋል።" },
  ),
  EDIR_DEATH_REPORT_CONFIRMED: text(
    { smsBody: "Your EDIR death report for {{affectedPersonName}} was confirmed.", inAppTitle: "Death report confirmed", inAppBody: "Your report for {{affectedPersonName}} was confirmed. The Tirumba notice has been sent." },
    { smsBody: "ለ{{affectedPersonName}} ያቀረቡት የሞት ሪፖርት ተረጋግጧል።", inAppTitle: "የሞት ሪፖርቱ ተረጋግጧል", inAppBody: "ለ{{affectedPersonName}} ያቀረቡት ሪፖርት ተረጋግጧል። የጥሩምባ ማሳወቂያ ተልኳል።" },
  ),
  EDIR_DEATH_REPORT_REJECTED: text(
    { smsBody: "Your EDIR death report for {{affectedPersonName}} was not accepted: {{note}}", inAppTitle: "Death report not accepted", inAppBody: "Your report for {{affectedPersonName}} was not accepted: {{note}}" },
    { smsBody: "ለ{{affectedPersonName}} ያቀረቡት የሞት ሪፖርት ተቀባይነት አላገኘም፦ {{note}}", inAppTitle: "የሞት ሪፖርቱ ተቀባይነት አላገኘም", inAppBody: "ለ{{affectedPersonName}} ያቀረቡት ሪፖርት ተቀባይነት አላገኘም፦ {{note}}" },
  ),
  EDIR_SUPPORT_REJECTED: text(
    { smsBody: "EDIR support for {{affectedPersonName}} was not approved: {{note}}", inAppTitle: "Support not approved", inAppBody: "Support for {{affectedPersonName}} was not approved: {{note}}" },
    { smsBody: "ለ{{affectedPersonName}} የቀረበው የዕድር ድጋፍ አልጸደቀም፦ {{note}}", inAppTitle: "ድጋፉ አልጸደቀም", inAppBody: "ለ{{affectedPersonName}} የቀረበው ድጋፍ አልጸደቀም፦ {{note}}" },
  ),
  EDIR_SUPPORT_DELIVERED: text(
    { smsBody: "EDIR support of {{currency}} {{amount}} for {{affectedPersonName}} was paid. Remaining: {{currency}} {{remainingAmount}}.", inAppTitle: "Support paid", inAppBody: "Support of {{currency}} {{amount}} for {{affectedPersonName}} was paid. Remaining: {{currency}} {{remainingAmount}}." },
    { smsBody: "ለ{{affectedPersonName}} የ{{currency}} {{amount}} የዕድር ድጋፍ ተከፍሏል። ቀሪ፦ {{currency}} {{remainingAmount}}።", inAppTitle: "ድጋፍ ተከፍሏል", inAppBody: "ለ{{affectedPersonName}} የ{{currency}} {{amount}} ድጋፍ ተከፍሏል። ቀሪ፦ {{currency}} {{remainingAmount}}።" },
  ),
};
for (const item of NOTIFICATION_TEMPLATE_DEFAULTS) {
  const copy = SUPPORT_TEMPLATE_COPY[item.templateCode];
  if (copy) item.translations = copy;
}

// Every supported event has editable copy for both channels. Delivery itself
// still follows each event's existing SMS/in-app dispatch and quota rules.
for (const item of NOTIFICATION_TEMPLATE_DEFAULTS) item.channels = ["SMS", "IN_APP"];

/**
 * Built-in copy that was later improved. A stored template still holding the old
 * built-in text (never customised by an admin) is read as the new text, and gains
 * the variables that text needs. Admin-written text is left untouched.
 */
const LEGACY_TEMPLATE_UPGRADES: Record<string, { variables: string[]; fields: Partial<Record<keyof TemplateText, { from: string[]; to: string }>> }> = {
  EDIR_TIRUMBA_REPORTED: {
    variables: ["householdName", "memberNumber"],
    fields: {
      smsBody: { from: ["Tirumba notice: {{affectedPersonName}} passed away on {{dateOfDeath}}.", "የትሩምባ ማሳወቂያ፦ {{affectedPersonName}} በ{{dateOfDeath}} አርፈዋል።", "የቲሩምባ ማሳወቂያ፦ {{affectedPersonName}} በ{{dateOfDeath}} አርፈዋል።"], to: "Tirumba notice: {{affectedPersonName}} of household #{{memberNumber}} {{householdName}} passed away on {{dateOfDeath}}." },
      inAppBody: { from: ["{{affectedPersonName}} passed away on {{dateOfDeath}}. Please review the notice.", "{{affectedPersonName}} በ{{dateOfDeath}} አርፈዋል። እባክዎ ማሳወቂያውን ይመልከቱ።"], to: "{{affectedPersonName}} of household #{{memberNumber}} {{householdName}} passed away on {{dateOfDeath}}. Please review the notice." },
    },
  },
  ...genericCopyUpgrades("EDIR_SUPPORT_APPROVED", "support approved", ["currency"]),
  ...genericCopyUpgrades("EDIR_SUPPORT_REJECTED", "support rejected", []),
  ...genericCopyUpgrades("EDIR_SUPPORT_DELIVERED", "support delivered", ["currency", "remainingAmount"]),
};

/** Upgrades the auto-generated "sign in to view" copy (English or Amharic) of an event to its real built-in copy. */
function genericCopyUpgrades(code: string, subject: string, variables: string[]) {
  const copy = SUPPORT_TEMPLATE_COPY[code]!.en;
  const name = `EDIR ${subject}`;
  return {
    [code]: {
      variables,
      fields: {
        smsBody: { from: [`BIQUEDIR EDIR: ${subject}. Sign in to view details.`, `BIQUEDIR ማሳወቂያ፦ ስለ ${subject} አዲስ መረጃ አለ።`], to: copy.smsBody },
        inAppTitle: { from: [name, "አዲስ ማሳወቂያ"], to: copy.inAppTitle },
        inAppBody: { from: [`There is an update about ${subject}. Sign in to view details.`, `ስለ ${subject} አዲስ መረጃ አለ። ዝርዝሩን ለማየት ይግቡ።`], to: copy.inAppBody },
      },
    },
  };
}

export function upgradeLegacyTemplate(templateCode: string, content: TemplateText, variables: string[]) {
  const upgrade = LEGACY_TEMPLATE_UPGRADES[templateCode];
  if (!upgrade) return { content, variables, changed: false };
  const next = { ...content };
  let changed = false;
  for (const [field, rule] of Object.entries(upgrade.fields) as [keyof TemplateText, { from: string[]; to: string }][]) {
    if (rule.from.includes(next[field].trim())) { next[field] = rule.to; changed = true; }
  }
  const missing = upgrade.variables.filter((item) => !variables.includes(item));
  return { content: next, variables: missing.length ? [...variables, ...missing] : variables, changed: changed || missing.length > 0 };
}

/**
 * In-app text for a notification. Templates are stored in one language; while a
 * template still holds its built-in wording, both the English and the Amharic
 * built-in copy are rendered so each reader sees their own language. Text an
 * admin has written is rendered as written.
 */
export function renderInAppTemplateText(templateCode: string, content: TemplateText, variables: string[], values: Record<string, unknown>) {
  if (!content.inAppTitle || !content.inAppBody) return null;
  if (isGenericTemplateText(templateCode, content.inAppBody)) return null;
  if (!isValidTemplateText(content.inAppTitle, variables) || !isValidTemplateText(content.inAppBody, variables)) return null;
  if (!hasTemplateValues(content.inAppTitle, values) || !hasTemplateValues(content.inAppBody, values)) return null;
  const render = (copy: TemplateText) => ({ title: renderTemplate(copy.inAppTitle, values, variables), body: renderTemplate(copy.inAppBody, values, variables) });
  const builtIn = NOTIFICATION_TEMPLATE_DEFAULTS.find((item) => item.templateCode === templateCode)?.translations;
  const isBuiltIn = builtIn && content.inAppTitle === builtIn.en.inAppTitle.trim() && content.inAppBody === builtIn.en.inAppBody.trim();
  if (isBuiltIn) {
    const amharic = builtIn.am.inAppTitle && builtIn.am.inAppBody && hasTemplateValues(builtIn.am.inAppBody, values) ? builtIn.am : builtIn.en;
    return { en: render(builtIn.en), am: render(amharic) };
  }
  return render(content);
}

export function renderTemplate(source: string, values: Record<string, unknown>, allowedVariables: string[]) {
  return source.replace(/{{\s*([A-Za-z][A-Za-z0-9_]*)\s*}}/g, (_match, key: string) => {
    if (!allowedVariables.includes(key)) return "";
    const value = values[key];
    return value === null || value === undefined ? "" : String(value);
  }).replace(/[ \t]{2,}/g, " ").trim();
}

/** True when a template/body contains only supported {{variable}} syntax and plain text. */
export function isValidTemplateText(source: string, allowedVariables: string[]) {
  const placeholders = templateVariables(source);
  if (placeholders.some((key) => !allowedVariables.includes(key))) return false;
  const withoutPlaceholders = source.replace(/{{\s*[A-Za-z][A-Za-z0-9_]*\s*}}/g, "");
  return !/(?:\{\{|\}\}|<<|>>|\\[*_~`]|[*_~`]{2,})/.test(withoutPlaceholders);
}

/** Reject malformed rich-text/placeholder markup before an SMS reaches the provider. */
export function hasUnsupportedSmsMarkup(source: string) {
  return /(?:\{\{|\}\}|<<|>>|\\[*_~`]|[*_~`]{2,})/.test(source);
}

export function templateVariables(source: string) {
  return [...new Set([...source.matchAll(/{{\s*([A-Za-z][A-Za-z0-9_]*)\s*}}/g)].map((match) => match[1]))];
}

export function hasTemplateValues(source: string, values: Record<string, unknown>) {
  return templateVariables(source).every((key) => values[key] !== undefined && values[key] !== null && String(values[key]).trim() !== "");
}
