/** Bump this whenever the wording below changes; each online booking records the version it agreed to. */
export const TERMS_VERSION = "2026-11-29";
export const TERMS_UPDATED = "29 November 2026";

/** The short rules shown on the booking screen, right above the tick-box. */
export const HOUSE_RULES: readonly string[] = [
  "Elara offers professional, therapeutic treatments only. Inappropriate behaviour towards our therapists ends the session at once.",
  "The full price is paid when you book online, securely through Hubtel. Booked sessions are not refundable, but can be rebooked.",
  "Please arrive on time. Late arrivals may get a shorter session.",
];

export type TermsSection = { title: string; body: string };

export const TERMS_SECTIONS: readonly TermsSection[] = [
  {
    title: "Professional treatments only",
    body: "Elara Spa & Wellness Center offers professional, therapeutic treatments. We do not offer, and will not accept requests for, sexual services of any kind. Any sexual advance, inappropriate request, comment or touching towards our therapists or staff will end the session at once, with no refund and no rebooking. We may refuse future bookings, and serious cases may be reported to the police.",
  },
  {
    title: "Bookings, payment and refunds",
    body: "A booking reserves a day, time and treatment for you. New online bookings are paid in full at the time of booking through Hubtel's secure checkout. Bookings made by phone or at the spa are paid at the spa. Booked sessions are not refundable if you cannot come; tell us as early as you can and we will rebook you for another time. Refunds are made only if Elara cancels a paid booking.",
  },
  {
    title: "Arriving on time",
    body: "Please arrive a few minutes early. If you are late we will do our best to give you your full session, but we may have to shorten it so the next guest is not kept waiting.",
  },
  {
    title: "Your health",
    body: "Please tell us about any allergies, injuries, skin conditions, pregnancy or medical conditions before your treatment. We may adjust or decline a treatment if it is not safe for you. Our treatments are for relaxation and wellbeing and are not medical treatment.",
  },
  {
    title: "Respect",
    body: "We may refuse or end a session for abusive, threatening or disruptive behaviour, or if a guest arrives under the influence of alcohol or drugs.",
  },
  {
    title: "Photos and recording",
    body: "Please do not take photos or record video of staff, other guests or the treatment room.",
  },
  {
    title: "Belongings",
    body: "Please keep your valuables with you. We cannot take responsibility for items left at the spa.",
  },
  {
    title: "Age",
    body: "Guests must be 18 or over.",
  },
  {
    title: "Your details",
    body: "We use your details as set out in our Privacy notice. When you book online we record that you agreed to these terms, with the date and the version.",
  },
  {
    title: "Changes to these terms",
    body: "We may update these terms. The version in force when you book applies to that booking.",
  },
];
