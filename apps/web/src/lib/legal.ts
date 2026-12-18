export interface LegalSection {
  heading: string;
  body: string[];
}
export interface LegalDoc {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}

const draft =
  "DRAFT: this document is a working summary from the master pack. It needs review by a South African attorney before launch. Company registration and NCR numbers are pending owner confirmation.";

export const legalDocs: Record<"terms" | "privacy" | "popia" | "paia", LegalDoc> = {
  terms: {
    title: "Terms and conditions",
    updated: "2026-12-17",
    intro: draft,
    sections: [
      {
        heading: "1. Who you are dealing with",
        body: [
          "Aggregated Aggregates is a trading platform of Besbpo Group Pty Ltd. CSMS arranges building materials, appliances, energy products and services, and brokers credit. CSMS is not a bank and does not lend money.",
          "Credit is provided by Nedbank under its own credit agreement. Nedbank decides whether to approve an application, the rate, the term, the fees and the insurance.",
        ],
      },
      {
        heading: "2. Prices and fees",
        body: [
          "Product prices come from the supplier catalogue and include an 8% platform uplift. The project surcharge is 8% up to R150 000 of materials plus labour, and 3% above that. A R599 consultation fee applies to each application. An orchestration fee of 1.5% applies to the financed total.",
          "The cart shows the full breakdown before you apply. The financed total must match the Nedbank loan amount to the cent. If it does not, the order is not placed.",
          "Monthly amounts shown on cards are indicative at 14.75% over 48 months. Nedbank’s offer is the truth.",
        ],
      },
      {
        heading: "3. Orders and payment",
        body: [
          "An order is placed only after Nedbank creates the loan. CSMS then orders from suppliers and pays them within 24 hours of receiving funds from Nedbank. Supplier payments need two people: one prepares, a different manager approves.",
          "Delivery times depend on the town and the supplier. Heavy materials travel on a supplier truck; small parcels may use a courier or Pargo pickup point.",
        ],
      },
      {
        heading: "4. Cancellation and unwind",
        body: [
          "You may ask to cancel before delivery. If suppliers have already been paid, CSMS unwinds the order: returnable goods go back, handling fees and resale recovery are applied, and the balance is sent to Nedbank or, if a shortfall remains, invoiced to you.",
          "The unwind policy is a draft. The final policy, including the cancellation penalty, is confirmed at unwind time and after legal review.",
        ],
      },
      {
        heading: "5. Returns and defects",
        body: [
          "Defective goods are handled under the supplier warranty and the Consumer Protection Act. Report a defect through the order page so the timeline and evidence stay together.",
        ],
      },
      {
        heading: "6. Complaints",
        body: [
          "Raise a complaint through the order page or the sales desk. Credit complaints may also go to Nedbank and, where the law allows, to the National Credit Regulator or the Credit Ombud. Contact details are pending confirmation.",
        ],
      },
      {
        heading: "7. Law",
        body: [
          "South African law applies. The Consumer Protection Act, the National Credit Act and POPIA apply where their thresholds are met.",
        ],
      },
    ],
  },
  privacy: {
    title: "Privacy policy",
    updated: "2026-12-17",
    intro: draft,
    sections: [
      {
        heading: "What we collect",
        body: [
          "To place an order we collect your name, email, mobile number and delivery address. We record the products, prices, order state and messages about the order.",
          "We do not collect or store your ID number, bank statements, payslips or bank account details. Nedbank collects what it needs for the credit assessment inside its own secure process.",
        ],
      },
      {
        heading: "Why we collect it",
        body: [
          "To price and deliver the order, to place supplier orders, to meet tax and accounting duties, to prevent fraud, and to answer support questions. We do not sell personal information.",
        ],
      },
      {
        heading: "Who we share it with",
        body: [
          "Nedbank (to arrange credit), the suppliers and delivery partners that fulfil the order, our email provider, and authorities where the law requires it. Each recipient gets only what the task needs.",
        ],
      },
      {
        heading: "How long we keep it",
        body: [
          "Order and financial records are kept for the periods required by tax and credit law. Marketing consent can be withdrawn at any time.",
        ],
      },
      {
        heading: "Your rights",
        body: [
          "You may ask for a copy of your personal information, ask us to correct it, ask us to delete what we may delete, or object to processing. Use the order page or the group contact details.",
        ],
      },
    ],
  },
  popia: {
    title: "POPIA compliance notice",
    updated: "2026-12-17",
    intro: draft,
    sections: [
      {
        heading: "Responsible party",
        body: [
          "Besbpo Group Pty Ltd, trading as Aggregated Aggregates. The Information Officer is being appointed; the registered details are pending.",
        ],
      },
      {
        heading: "Lawful basis",
        body: [
          "We process personal information to perform the order contract, to comply with tax and credit law, for our legitimate interest in preventing fraud, and with your consent for marketing.",
        ],
      },
      {
        heading: "Minimisation",
        body: [
          "The platform is built to hold as little personal information as possible. Identity, bank and affordability data stay with Nedbank. The CSMS database stores contact details, addresses and order data only.",
        ],
      },
      {
        heading: "Security",
        body: [
          "Access is role based and every staff action is written to an audit log. Secrets live in the platform secret store, not in code. Payment and credit data are not stored on CSMS systems.",
        ],
      },
      {
        heading: "Cross-border processing",
        body: [
          "Cloudflare and our email provider may process data outside South Africa under their standard data protection terms. The final list is confirmed before launch.",
        ],
      },
    ],
  },
  paia: {
    title: "PAIA manual",
    updated: "2026-12-17",
    intro: draft,
    sections: [
      {
        heading: "Purpose",
        body: ["This manual explains how to ask Besbpo Group Pty Ltd for records under the Promotion of Access to Information Act, 2000."],
      },
      {
        heading: "How to request",
        body: [
          "Send a written request describing the record you want, your contact details and the right you are exercising. The Information Officer answers within the periods set by PAIA. Prescribed request and access fees apply.",
        ],
      },
      {
        heading: "Records available",
        body: [
          "Company registration records, tax records, the product catalogue, supplier agreements and the policies published on this site, subject to the grounds for refusal in PAIA.",
        ],
      },
      {
        heading: "Remedy",
        body: ["If a request is refused, you may complain to the Information Regulator or apply to a court as PAIA allows."],
      },
    ],
  },
};
