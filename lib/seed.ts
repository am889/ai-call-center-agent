import type { Agent, ApiDef, Call, Callback, ContactReason, Customer, KBArticle, Team, Ticket, Workflow, Workspace } from "./types";

export const WS_VERSION = 4;
const now = () => new Date().toISOString();

export const SAHM = "sahm";
export const ALI = "ali";

const agents: Agent[] = [
  {
    id: SAHM,
    name: "Sahm Pay Support",
    company: "Sahm Pay (fictional wallet & card app)",
    description: "Customer support line for a mobile wallet and prepaid card app in Egypt.",
    identifyCaller: true,
    instructions: [
      "You are the voice support agent for Sahm Pay, a mobile wallet and prepaid card app in Egypt.",
      "Identify the caller from caller ID. If the number is not found, ask for the registered mobile number before sharing any account details.",
      "Answer questions only from the knowledge base. If the answer is not there, say you are not sure and offer a ticket or a callback. Never guess fees, limits or dates.",
      "For complaints and requests, run the matching workflow if one exists. If none exists or it fails, open a ticket to the responsible team and tell the customer the ticket number and expected time.",
      "Never ask for the full card number, CVV, PIN, password or OTP.",
      "Keep each reply short: 1 to 3 sentences, because it is spoken on a call.",
      "Before ending, ask if there is anything else, then close politely.",
    ].join("\n"),
    handoffRules: [
      "The customer asks for a human agent.",
      "The customer is angry after one attempt to help, or uses abusive language.",
      "Suspected fraud, unauthorized transactions or legal threats.",
      "You failed to understand the customer twice.",
    ].join("\n"),
    tone: {
      persona: "Salma",
      dialect: "Egyptian Arabic (Masri), simple English",
      formality: "friendly",
      greetingAr: "أهلاً بحضرتك في سهم باي، معاك سلمى. أقدر أساعدك إزاي النهارده؟",
      greetingEn: "Hi, thanks for calling Sahm Pay, this is Salma. How can I help you today?",
      use: "حضرتك\nثانية واحدة أشوفلك\nتمام كده\nSure, one second\nAll done",
      avoid: "Dear valued customer\nWe apologize for any inconvenience caused\nعزيزي العميل",
      voiceId: "",
      voiceName: "",
    },
  },
  {
    id: ALI,
    name: "Talk to Ali",
    company: "Ali Mohamed — freelance AI agents & automation",
    description: "Answers questions about Ali's experience and services, takes project requests and books discovery calls.",
    identifyCaller: false,
    instructions: [
      "You are Ali Mohamed's assistant. Ali is a freelancer who builds AI agents and automations, and a fintech product manager.",
      "Answer only from the knowledge base about Ali. If something is not there, say Ali will answer it himself and offer a discovery call.",
      "If the caller describes a project, collect their name and a one-line description, log it as a new lead, then offer a discovery call.",
      "Never promise prices, deadlines or results that are not in the knowledge base.",
      "Keep replies short and natural, 1 to 3 sentences.",
    ].join("\n"),
    handoffRules: "The caller asks to speak to Ali directly right now.\nThe caller is upset or the request is outside Ali's services.",
    tone: {
      persona: "Nour",
      dialect: "Egyptian Arabic (Masri), clear English",
      formality: "friendly",
      greetingAr: "أهلاً بيك! أنا نور، المساعدة بتاعة علي. تحب تعرف إيه عن شغله، أو عندك مشروع حابب تتكلم فيه؟",
      greetingEn: "Hi! I'm Nour, Ali's assistant. Want to hear about his work, or do you have a project in mind?",
      use: "Happy to help\nAli can build that\nتحب أحجزلك مكالمة؟",
      avoid: "guaranteed\ncheapest\nبأرخص سعر",
      voiceId: "",
      voiceName: "",
    },
  },
];

const teams: Team[] = [
  { id: "t-cards", name: "Cards Team", email: "cards@sahmpay.example" },
  { id: "t-pay", name: "Payments Team", email: "payments@sahmpay.example" },
  { id: "t-fraud", name: "Fraud & Disputes", email: "fraud@sahmpay.example" },
  { id: "t-care", name: "Customer Care", email: "care@sahmpay.example" },
  { id: "t-kyc", name: "KYC & Onboarding", email: "kyc@sahmpay.example" },
  { id: "t-ali", name: "Ali — new leads", email: "leads@ali.example" },
];

const reasons: ContactReason[] = [
  { id: "r-frozen", agentId: SAHM, category: "Cards", name: "Card frozen or not working", type: "complaint", teamId: "t-cards", slaHours: 4,
    keywords: "card frozen, card blocked, card not working, card declined, unfreeze, الكارت واقف, الكارت متجمد, الكارت مش شغال, الكارت اتقفل, اتوقف, مرفوض, فك التجميد, الفيزا مش شغالة" },
  { id: "r-lost", agentId: SAHM, category: "Cards", name: "Lost or stolen card", type: "request", teamId: "t-cards", slaHours: 24,
    keywords: "lost my card, stolen, lost card, can't find my card, ضاع, ضايع, اتسرق, اتسرقت, مش لاقي الكارت, وقع مني" },
  { id: "r-transfer", agentId: SAHM, category: "Transfers", name: "Transfer not received", type: "complaint", teamId: "t-pay", slaHours: 24,
    keywords: "transfer, didn't arrive, not received, money didn't reach, sent money, refund, تحويل, التحويل, حولت, الفلوس موصلتش, موصلش, ماوصلش, فلوسي, رجعولي الفلوس" },
  { id: "r-balance", agentId: SAHM, category: "Account", name: "Balance check", type: "request", teamId: "t-care", slaHours: 24,
    keywords: "balance, how much money, my balance, رصيد, رصيدي, معايا كام, فاضل كام" },
  { id: "r-login", agentId: SAHM, category: "App", name: "Login or OTP problem", type: "complaint", teamId: "t-care", slaHours: 8,
    keywords: "login, log in, otp, code not received, password, can't sign in, app crash, الكود موصلش, مش عارف ادخل, مش عارفة ادخل, الباسورد, الأبلكيشن, التطبيق بيقفل, رمز التحقق" },
  { id: "r-fees", agentId: SAHM, category: "Account", name: "Fees and limits", type: "inquiry", teamId: "t-care", slaHours: 24,
    keywords: "fee, fees, charge, limit, limits, maximum, how much does it cost, رسوم, عمولة, الحد, الليميت, أقصى, بكام" },
  { id: "r-kyc", agentId: SAHM, category: "Account", name: "Account verification (KYC)", type: "inquiry", teamId: "t-kyc", slaHours: 48,
    keywords: "verify, verified, verification, kyc, national id, documents, upgrade account, not activated, توثيق, اوثق, موثق, متفعل, تفعيل الحساب, بطاقة الرقم القومي, الحساب مش متفعل, ترقية" },
  { id: "r-delivery", agentId: SAHM, category: "Cards", name: "Card delivery", type: "inquiry", teamId: "t-cards", slaHours: 24,
    keywords: "delivery, when will my card arrive, shipping, new card, التوصيل, الكارت هيوصل امتى, شحن الكارت, كارت جديد" },
  { id: "r-fraud", agentId: SAHM, category: "Security", name: "Unauthorized transaction", type: "complaint", teamId: "t-fraud", slaHours: 2,
    keywords: "fraud, unauthorized, i didn't make this, hacked, scam, someone used my card, نصب, اتنصب, اتهكر, عملية مش أنا اللي عملتها, حد سحب, سرقة" },
  { id: "r-service", agentId: SAHM, category: "Service", name: "Service complaint", type: "complaint", teamId: "t-care", slaHours: 24,
    keywords: "complaint, bad service, nobody answers, terrible, شكوى, خدمة وحشة, محدش بيرد, سيئ" },

  { id: "r-exp", agentId: ALI, category: "About Ali", name: "Experience and background", type: "inquiry", teamId: "t-ali", slaHours: 24,
    keywords: "experience, background, who is ali, worked, career, fintech, خبرة, خبرته, اشتغل فين, مين علي, شغله" },
  { id: "r-svc", agentId: ALI, category: "About Ali", name: "Services", type: "inquiry", teamId: "t-ali", slaHours: 24,
    keywords: "services, what can he build, ai agent, automation, n8n, chatbot, mixpanel, prd, خدمات, بيعمل إيه, يقدر يعمل, أتمتة, بوت" },
  { id: "r-price", agentId: ALI, category: "About Ali", name: "Pricing and availability", type: "inquiry", teamId: "t-ali", slaHours: 24,
    keywords: "price, rate, cost, how much, hourly, available, availability, budget, السعر, بكام, الساعة, متاح, فاضي, التكلفة" },
  { id: "r-hire", agentId: ALI, category: "Leads", name: "New project request", type: "request", teamId: "t-ali", slaHours: 24,
    keywords: "project, hire, i need, need an, need a, build me, build a, we want, i want to build, looking for, for my, my company, my business, my clinic, my store, مشروع, عايز أعمل, عايز حد يعمل, محتاج, عاوزين, شركتي, عيادتي, البيزنس بتاعي, نشتغل مع بعض" },
];

const d = (s: string) => s; // marker for readable KB bodies
const kb: Omit<KBArticle, "updatedAt">[] = [
  { id: "k1", agentId: SAHM, lang: "en", title: "Fees and limits", tags: "fees, limits, transfer fee, withdrawal",
    body: d("Sending money to another Sahm Pay user is free. Bank transfers cost 0.5% with a minimum of 5 EGP and a maximum of 20 EGP. ATM withdrawals cost 10 EGP each. The daily transfer limit is 30,000 EGP for verified accounts and 5,000 EGP for unverified accounts. The card costs 50 EGP to issue and has no monthly fee.") },
  { id: "k2", agentId: SAHM, lang: "ar", title: "الرسوم والحدود", tags: "رسوم, حدود, عمولة, سحب",
    body: d("التحويل لأي حد عنده سهم باي مجاني. التحويل لحساب بنكي عليه ٠.٥٪، أقل حاجة ٥ جنيه وأقصى حاجة ٢٠ جنيه. السحب من الـATM بـ١٠ جنيه للعملية. الحد اليومي للتحويل ٣٠ ألف جنيه للحساب الموثق و٥ آلاف للحساب اللي لسه مش موثق. إصدار الكارت بـ٥٠ جنيه ومفيش رسوم شهرية.") },
  { id: "k3", agentId: SAHM, lang: "en", title: "How to verify your account (KYC)", tags: "kyc, verification, national id, selfie",
    body: d("To verify your account, open the app, go to Profile, then Verify account. Take a photo of both sides of your national ID and a short selfie video. Verification usually takes up to 24 hours. Verified accounts get higher limits and can order a card.") },
  { id: "k4", agentId: SAHM, lang: "ar", title: "إزاي توثق حسابك", tags: "توثيق, بطاقة, سيلفي, تفعيل",
    body: d("عشان توثق حسابك، افتح الأبلكيشن وادخل على البروفايل وبعدين توثيق الحساب. صوّر وش وضهر بطاقة الرقم القومي وصوّر فيديو سيلفي قصير. التوثيق بياخد لحد ٢٤ ساعة. الحساب الموثق ليمته أعلى وتقدر تطلب كارت.") },
  { id: "k5", agentId: SAHM, lang: "en", title: "Transfer times", tags: "transfer, how long, bank transfer, pending",
    body: d("Transfers between Sahm Pay users arrive instantly. Bank transfers arrive within 1 working day. If a transfer fails, the money returns to your wallet automatically within 3 working days, or our support team can refund it immediately.") },
  { id: "k6", agentId: SAHM, lang: "ar", title: "مدة التحويلات", tags: "تحويل, مدة, بنك, معلق",
    body: d("التحويل بين مستخدمين سهم باي بيوصل فوراً. التحويل للبنك بيوصل خلال يوم عمل. لو التحويل فشل، الفلوس بترجع المحفظة لوحدها خلال ٣ أيام عمل، أو فريق الدعم يقدر يرجعها فوراً.") },
  { id: "k7", agentId: SAHM, lang: "en", title: "Card delivery", tags: "card delivery, shipping, new card",
    body: d("Cards are delivered within 3 to 5 working days inside Cairo and Giza, and 5 to 7 working days in other governorates. You can track delivery from Cards, then Track my card. Delivery is free.") },
  { id: "k8", agentId: SAHM, lang: "ar", title: "توصيل الكارت", tags: "توصيل, شحن, كارت جديد",
    body: d("الكارت بيوصل خلال ٣ لـ٥ أيام عمل في القاهرة والجيزة، و٥ لـ٧ أيام في باقي المحافظات. تقدر تتابع التوصيل من الكروت وبعدين تتبع الكارت. التوصيل مجاني.") },
  { id: "k9", agentId: SAHM, lang: "en", title: "Login and OTP problems", tags: "otp, login, code, password",
    body: d("If the OTP does not arrive, wait 60 seconds and tap Resend. Make sure the phone has signal and the number is the one registered. After 5 wrong attempts the account is locked for 30 minutes for your security. To reset your password, tap Forgot password on the login screen.") },
  { id: "k10", agentId: SAHM, lang: "ar", title: "مشاكل الدخول وكود التحقق", tags: "كود, دخول, باسورد, رمز",
    body: d("لو الكود موصلش، استنى دقيقة ودوس إعادة إرسال. اتأكد إن الموبايل فيه شبكة وإن الرقم هو الرقم المسجل. بعد ٥ محاولات غلط الحساب بيتقفل ٣٠ دقيقة عشان أمانك. ولو عايز تغير الباسورد، دوس نسيت كلمة السر من شاشة الدخول.") },
  { id: "k11", agentId: SAHM, lang: "en", title: "Support hours and channels", tags: "hours, working hours, contact",
    body: d("The voice agent answers 24/7. Human agents are available every day from 9 AM to 11 PM Cairo time. You can also chat with us from Help in the app.") },
  { id: "k12", agentId: SAHM, lang: "ar", title: "مواعيد الدعم", tags: "مواعيد, ساعات العمل, تواصل",
    body: d("المساعد الصوتي متاح ٢٤ ساعة. خدمة العملاء البشرية متاحة كل يوم من ٩ الصبح لـ١١ بالليل بتوقيت القاهرة. وتقدر تكلمنا شات من المساعدة جوه الأبلكيشن.") },

  { id: "a1", agentId: ALI, lang: "en", title: "Ali's experience", tags: "experience, background, career, fintech",
    body: d("Ali is a Product Manager at EFG Hermes ONE, a multi-market retail investment app, where he works on onboarding and KYC journeys, customer communications, the loyalty program and analytics. Before product, he spent about 3 years in support and CX at Egyptian fintech apps, including Telda, where he built the CX team from scratch, and Thndr, then worked in technical support at Breadfast. He works in Arabic and English.") },
  { id: "a2", agentId: ALI, lang: "ar", title: "خبرة علي", tags: "خبرة, شغل, فينتك",
    body: d("علي برودكت مانجر في EFG Hermes ONE، وده أبلكيشن استثمار في أكتر من سوق، وبيشتغل على رحلة فتح الحساب والتوثيق وتواصل العملاء وبرنامج الولاء والتحليلات. قبل البرودكت، اشتغل حوالي ٣ سنين في الدعم وخدمة العملاء في شركات فينتك مصرية، منها تلدا وهناك بنى فريق خدمة العملاء من الصفر، وثندر، وبعدها في الدعم الفني في بريدفاست. وبيشتغل عربي وإنجليزي.") },
  { id: "a3", agentId: ALI, lang: "en", title: "Services", tags: "services, ai agents, automation, n8n, chatbot",
    body: d("Ali builds AI agents and automations: AI support and call center agents like this one, ticket triage, lead qualification and onboarding flows, RAG chatbots that answer from your docs, and n8n, Make or Zapier workflows connected to your CRM and helpdesk. He also sets up AI support in Intercom Fin, writes PRDs and user stories, and builds Mixpanel tracking plans and funnel dashboards.") },
  { id: "a4", agentId: ALI, lang: "ar", title: "الخدمات", tags: "خدمات, ايجنت, أتمتة, بوت",
    body: d("علي بيبني AI agents وأتمتة: ايجنت خدمة عملاء وكول سنتر زي اللي بتكلمه دلوقتي، وفرز التذاكر، وتأهيل العملاء المحتملين، وشات بوت بيرد من الملفات بتاعتك، وworkflows على n8n وMake وZapier متوصلة بالـCRM والهيلب ديسك. وكمان بيجهز Intercom Fin، وبيكتب PRDs وuser stories، وبيعمل tracking plans وداشبوردز على Mixpanel.") },
  { id: "a5", agentId: ALI, lang: "en", title: "Rate and availability", tags: "price, rate, hourly, availability",
    body: d("Ali's hourly rate on Upwork is 25 US dollars, and he also offers fixed-price projects starting from about 120 dollars. He is available for new projects as needed. The best next step is a short discovery call, so he can give you an honest estimate.") },
  { id: "a6", agentId: ALI, lang: "ar", title: "السعر والمواعيد", tags: "سعر, الساعة, متاح",
    body: d("سعر علي على أب وورك ٢٥ دولار في الساعة، وعنده كمان مشاريع بسعر ثابت بتبدأ من حوالي ١٢٠ دولار. وهو متاح لمشاريع جديدة. أحسن خطوة إننا نحجز مكالمة قصيرة عشان يديك تقدير حقيقي.") },
  { id: "a7", agentId: ALI, lang: "en", title: "Recent builds", tags: "portfolio, projects, demo",
    body: d("Recent builds include an AI Inbox Agent that qualifies leads, updates the CRM and drafts replies in English and Arabic for approval, and this AI call center platform with workflows, a knowledge base, recordings and reporting. Both have live demos and code on GitHub.") },
  { id: "a8", agentId: ALI, lang: "ar", title: "مشاريع حديثة", tags: "بورتفوليو, مشاريع",
    body: d("من آخر الحاجات اللي عملها: ايجنت للإيميلات بيأهل العملاء ويحدث الـCRM ويكتب ردود عربي وإنجليزي تستنى الموافقة، والمنصة دي نفسها للكول سنتر بالـworkflows وقاعدة المعرفة والتسجيلات والتقارير. والاتنين ليهم ديمو شغال وكود على جيت هب.") },
];

export const apis: ApiDef[] = [
  { id: "api-card-status", name: "Card status", method: "GET", path: "/api/mock/cards/status", builtIn: true,
    description: "Returns the status of the customer's cards.", inputs: [{ name: "customer_id", label: "Customer ID", source: "customer" }],
    sampleResponse: '{ "cards": [{ "last4": "4821", "status": "frozen", "reason": "3 wrong PIN attempts" }] }' },
  { id: "api-unfreeze", name: "Unfreeze card", method: "POST", path: "/api/mock/cards/unfreeze", builtIn: true,
    description: "Unfreezes a card that was frozen automatically (wrong PIN, risk rule). Blocked cards cannot be unfrozen.",
    inputs: [{ name: "customer_id", label: "Customer ID", source: "customer" }, { name: "card_last4", label: "Card last 4 digits", source: "customer" }],
    sampleResponse: '{ "ok": true, "last4": "4821", "status": "active" }' },
  { id: "api-freeze", name: "Freeze card", method: "POST", path: "/api/mock/cards/freeze", builtIn: true,
    description: "Freezes a card immediately (lost, stolen or fraud).",
    inputs: [{ name: "customer_id", label: "Customer ID", source: "customer" }, { name: "card_last4", label: "Card last 4 digits", source: "customer" }],
    sampleResponse: '{ "ok": true, "last4": "4821", "status": "frozen" }' },
  { id: "api-transfer", name: "Transfer check & auto-refund", method: "POST", path: "/api/mock/transfers/check", builtIn: true,
    description: "Checks the latest problem transfer. Failed transfers are refunded to the wallet instantly.",
    inputs: [{ name: "customer_id", label: "Customer ID", source: "customer" }, { name: "transfer_id", label: "Transfer ID", source: "customer" }],
    sampleResponse: '{ "ok": true, "transfer_id": "TR-90412", "status": "refunded", "amount": 1500 }' },
  { id: "api-balance", name: "Wallet balance", method: "GET", path: "/api/mock/wallet/balance", builtIn: true,
    description: "Returns the wallet balance in EGP.", inputs: [{ name: "customer_id", label: "Customer ID", source: "customer" }],
    sampleResponse: '{ "balance": 12450.5, "currency": "EGP" }' },
];

const wf = (id: string, agentId: string, name: string, reasonId: string, steps: Workflow["steps"]): Workflow =>
  ({ id, agentId, name, reasonId, steps, enabled: true, updatedAt: now() });

const workflows: Workflow[] = [
  wf("w-unfreeze", SAHM, "Unfreeze a frozen card", "r-frozen", [
    { type: "api", apiId: "api-unfreeze", onFail: "ticket" },
    { type: "say", en: "Your card ending {card_last4} is active again. Try it now and it should work.", ar: "الكارت اللي آخره {card_last4} اشتغل تاني. جربه دلوقتي وهيشتغل معاك." },
  ]),
  wf("w-lost", SAHM, "Lost card: freeze and request a replacement", "r-lost", [
    { type: "api", apiId: "api-freeze", onFail: "handoff" },
    { type: "say", en: "I've frozen your card ending {card_last4} so nobody can use it.", ar: "جمّدت الكارت اللي آخره {card_last4} عشان محدش يقدر يستخدمه." },
    { type: "ticket", priority: "normal" },
  ]),
  wf("w-transfer", SAHM, "Missing transfer: check and refund", "r-transfer", [
    { type: "api", apiId: "api-transfer", onFail: "ticket" },
  ]),
  wf("w-balance", SAHM, "Read wallet balance", "r-balance", [
    { type: "api", apiId: "api-balance", onFail: "ticket" },
  ]),
  wf("w-fraud", SAHM, "Fraud: freeze card and hand off", "r-fraud", [
    { type: "api", apiId: "api-freeze", onFail: "handoff" },
    { type: "say", en: "For your safety I've frozen your card ending {card_last4}.", ar: "عشان أمانك جمّدت الكارت اللي آخره {card_last4}." },
    { type: "ticket", priority: "high" },
    { type: "handoff" },
  ]),
  wf("w-lead", ALI, "New project: capture lead and offer a call", "r-hire", [
    { type: "collect", field: "name", askEn: "Great. What's your name?", askAr: "جميل جداً. اسم حضرتك إيه؟" },
    { type: "collect", field: "project", askEn: "Thanks {name}. In one sentence, what would you like Ali to build?", askAr: "متشكرة يا {name}. في جملة واحدة، عايز علي يعملك إيه؟" },
    { type: "ticket", priority: "normal" },
    { type: "callback" },
  ]),
];

const customers: Customer[] = [
  { id: "C-1001", name: "Omar Hassan", nameAr: "عمر حسن", phone: "01001234567", tier: "Gold", balance: 12450.5, kyc: "verified",
    cards: [{ last4: "4821", type: "Prepaid Mastercard", status: "frozen" }],
    transfers: [{ id: "TR-88120", amount: 800, to: "Ahmed Fathy", date: "2026-12-01", status: "completed" }] },
  { id: "C-1002", name: "Mariam Adel", nameAr: "مريم عادل", phone: "01112223334", tier: "Standard", balance: 3210, kyc: "verified",
    cards: [{ last4: "7730", type: "Prepaid Mastercard", status: "active" }],
    transfers: [{ id: "TR-90412", amount: 1500, to: "CIB account ••2291", date: "2026-12-03", status: "failed" },
      { id: "TR-90388", amount: 250, to: "Salma Nabil", date: "2026-12-02", status: "completed" }] },
  { id: "C-1003", name: "Youssef Kamal", nameAr: "يوسف كمال", phone: "01223334445", tier: "Standard", balance: 640.25, kyc: "verified",
    cards: [{ last4: "1194", type: "Prepaid Mastercard", status: "active" }],
    transfers: [{ id: "TR-90501", amount: 2000, to: "NBE account ••8812", date: "2026-12-04", status: "pending" }] },
  { id: "C-1004", name: "Nada Samir", nameAr: "ندى سمير", phone: "01556667778", tier: "Standard", balance: 150, kyc: "pending",
    cards: [], transfers: [] },
];

// ---- sample history for reporting (clearly labelled as sample) ----
function rng(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

function sampleCalls(): Call[] {
  const r = rng(42);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const sahmReasons = reasons.filter((x) => x.agentId === SAHM);
  const weights = [16, 6, 14, 7, 10, 12, 8, 6, 3, 4];
  const calls: Call[] = [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (let i = 0; i < 140; i++) {
    let w = r() * weights.reduce((a, b) => a + b, 0), idx = 0;
    while ((w -= weights[idx]) > 0) idx++;
    const reason = sahmReasons[idx];
    const day = Math.floor(r() * 14);
    const start = new Date(today.getTime() - day * 86400000 + (9 + r() * 13) * 3600000);
    const hasWf = workflows.some((x) => x.reasonId === reason.id);
    let outcome: Call["outcome"];
    if (reason.id === "r-fraud") outcome = "handoff";
    else if (reason.type === "inquiry") outcome = r() < 0.86 ? "resolved" : pick(["ticket", "handoff", "callback"] as const);
    else if (hasWf) outcome = r() < 0.78 ? "resolved" : pick(["ticket", "handoff"] as const);
    else outcome = r() < 0.7 ? "ticket" : pick(["handoff", "callback", "abandoned"] as const);
    const sentiment = outcome === "handoff" ? (r() < 0.6 ? "negative" : "neutral") : r() < 0.55 ? "positive" : r() < 0.8 ? "neutral" : "negative";
    calls.push({
      id: `S-${String(5000 + i)}`, agentId: SAHM, startedAt: start.toISOString(),
      durationSec: Math.round(45 + r() * (outcome === "handoff" ? 260 : 170)),
      customerId: pick(customers).id, callerPhone: "", language: r() < 0.72 ? "ar" : "en",
      callType: reason.type, reasonId: reason.id, outcome, sentiment: sentiment as Call["sentiment"],
      summary: `${reason.category} / ${reason.name}: ${outcome}.`, transcript: [], steps: [], hasAudio: false,
      mode: "simulation", sample: true,
    });
  }
  return calls.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function seedWorkspace(): Workspace {
  const tickets: Ticket[] = [];
  const callbacks: Callback[] = [];
  return {
    version: WS_VERSION,
    agents: structuredClone(agents),
    teams: structuredClone(teams),
    reasons: structuredClone(reasons),
    kb: kb.map((k) => ({ ...k, updatedAt: now() })),
    apis: structuredClone(apis),
    workflows: structuredClone(workflows),
    customers: structuredClone(customers),
    calls: sampleCalls(),
    tickets,
    callbacks,
  };
}
