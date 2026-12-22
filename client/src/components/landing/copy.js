// All landing copy, EN + AR. Features list only what the backend really supports.
export const T = {
  en: {
    brand: "Tayy",
    nav: { features: "Features", faq: "FAQ", login: "Log in", start: "Get started", open: "Open Tayy", menu: "Menu", lang: "Language" },
    hero: {
      h1: "Chat that keeps up with you.",
      sub: "A messenger for people and groups. See when a message lands, when it's read, and the moment someone starts typing, in English or Arabic.",
      cta: "Create free account", login: "Log in", open: "Open Tayy",
      note: "Free. Runs in your browser, on phone and desktop."
    },
    try: {
      label: "Try it. Tap a chat, type a message, or pick a feature:",
      idle: "The chat beside this text is live. Messages you send get ticks, and someone replies.",
      chips: [
        { id: "ticks", l: "Live ticks", d: "A clock while it sends, one tick when it's sent, two when it lands, highlighted once it's read." },
        { id: "typing", l: "Typing", d: "The moment someone starts typing, you see it in the chat header and in your list." },
        { id: "photos", l: "Photo stacks", d: "Several photos arrive as one stack. Tap to spread them, then tap one for the full-screen viewer." },
        { id: "voice", l: "Voice notes", d: "Record and send a voice note. Friends play it right in the conversation, with a waveform and its length." },
        { id: "groups", l: "Groups", d: "Group chats with members, and the group's shared photos collected in its info panel." },
        { id: "lang", l: "English + Arabic", d: "Flip the language and the whole interface mirrors to true right-to-left. It just did." }
      ],
      ticks: ["Sent", "Delivered", "Read"]
    },
    demo: {
      aria: "Interactive Tayy demo", chats: "Chats", placeholder: "Message", typing: "typing…", typingOf: n => `${n} typing…`, online: "online",
      photos: n => `${n} photos`, photo: "Photo", voiceMsg: "Voice message", spread: "Spread or stack the photos", play: "Play or pause voice note",
      back: "Back to chats", send: "Send", mic: "Send a voice note", attach: "Send photos", you: "Noor",
      viewer: "Photo viewer", close: "Close", prev: "Previous photo", next: "Next photo", of: (i, n) => `${i} of ${n}`,
      unread: n => `${n} unread`, tickMsg: "On my way"
    },
    more: {
      h2: "Also in the box.",
      p: "Unsend a message for everyone or remove it just for you, see who's online, block people you'd rather not hear from, and use one account on both phone and desktop.",
      alts: [
        "Tayy on a phone: the chat list with online avatars, unread badges and a New chat button.",
        "Tayy on a phone: a group conversation with a stack of photos, a voice note and a sent message with read ticks.",
        "Tayy on a phone: the full-screen photo viewer showing photo 2 of 6 with a thumbnail strip."
      ]
    },
    faq: {
      h2: "Questions, answered.",
      items: [
        { q: "Is Tayy free?", a: "Yes. Creating an account is free." },
        { q: "Do I need to install anything?", a: "No. Tayy runs in your browser, on your phone or your computer. Open it, sign in and start chatting." },
        { q: "What can I send?", a: "Text, photos (several at once, shown as a stack) and voice notes." },
        { q: "Can I take a message back?", a: "Yes. Unsend it for everyone, or remove it only from your own view." },
        { q: "Does it work in Arabic?", a: "Fully. Use the EN / AR switch at the top of this page or in the app, and the interface changes language and flips to right-to-left." },
        { q: "Can I block someone?", a: "Yes. Open a conversation's info panel and block the user." }
      ]
    },
    cta: { h2: "Start a conversation.", p: "Create a free account and say hello.", btn: "Create free account", login: "Log in", open: "Open Tayy" },
    foot: { tag: "Chat that keeps up.", signup: "Create account", login: "Log in" }
  },
  ar: {
    brand: "Tayy",
    nav: { features: "المميزات", faq: "الأسئلة الشائعة", login: "تسجيل الدخول", start: "ابدأ الآن", open: "افتح Tayy", menu: "القائمة", lang: "اللغة" },
    hero: {
      h1: "دردشة بسرعة كلامك.",
      sub: "تطبيق مراسلة للأفراد والمجموعات. تعرف متى وصلت رسالتك، ومتى قُرئت، ومتى بدأ الطرف الآخر بالكتابة، بالعربية والإنجليزية.",
      cta: "أنشئ حسابًا مجانيًا", login: "تسجيل الدخول", open: "افتح Tayy",
      note: "مجاني. يعمل من المتصفح على الهاتف والكمبيوتر."
    },
    try: {
      label: "جرّبها. اضغط على محادثة، أو اكتب رسالة، أو اختر ميزة:",
      idle: "المحادثة بجوار هذا النص حيّة. رسائلك تحصل على علامات تسليم، ويرد عليك أحدهم.",
      chips: [
        { id: "ticks", l: "علامات التسليم", d: "ساعة أثناء الإرسال، وعلامة عند الإرسال، وعلامتان عند الوصول، وتُضاء عندما تُقرأ." },
        { id: "typing", l: "الكتابة", d: "اللحظة التي يبدأ فيها أحدهم بالكتابة تظهر في رأس المحادثة وفي قائمتك." },
        { id: "photos", l: "كومات الصور", d: "عدة صور تصل ككومة واحدة. اضغط لتنفرد، ثم اضغط على صورة لتفتح بملء الشاشة." },
        { id: "voice", l: "رسائل صوتية", d: "سجّل رسالة صوتية وأرسلها. يسمعها أصدقاؤك داخل المحادثة، مع موجة صوتية ومدة التسجيل." },
        { id: "groups", l: "المجموعات", d: "محادثات جماعية بأعضائها، وتجتمع صور المجموعة المشتركة في لوحة معلوماتها." },
        { id: "lang", l: "العربية + English", d: "بدّل اللغة وتنعكس الواجهة كلها إلى تخطيط حقيقي من اليمين إلى اليسار. وهذا ما حدث للتو." }
      ],
      ticks: ["أُرسلت", "وصلت", "قُرئت"]
    },
    demo: {
      aria: "عرض تجريبي تفاعلي لTayy", chats: "المحادثات", placeholder: "اكتب رسالة", typing: "يكتب…", typingOf: n => `${n} يكتب…`, online: "متصل",
      photos: n => `${n} صور`, photo: "صورة", voiceMsg: "رسالة صوتية", spread: "فرد الصور أو تكديسها", play: "تشغيل الرسالة الصوتية أو إيقافها",
      back: "العودة إلى المحادثات", send: "إرسال", mic: "إرسال رسالة صوتية", attach: "إرسال صور", you: "نور",
      viewer: "عارض الصور", close: "إغلاق", prev: "الصورة السابقة", next: "الصورة التالية", of: (i, n) => `${i} من ${n}`,
      unread: n => `${n} غير مقروءة`, tickMsg: "أنا في الطريق"
    },
    more: {
      h2: "وفي الصندوق أيضًا.",
      p: "احذف الرسالة للجميع أو أزِلها من عندك وحدك، وشاهد من هو متصل، واحظر من لا تريد سماع شيء منه، واستخدم حسابًا واحدًا على الهاتف والكمبيوتر.",
      alts: [
        "Tayy على الهاتف: قائمة المحادثات بصور متصلة وشارات غير مقروءة وزر محادثة جديدة.",
        "Tayy على الهاتف: محادثة جماعية فيها كومة صور ورسالة صوتية ورسالة مرسلة بعلامتي القراءة.",
        "Tayy على الهاتف: عارض الصور بملء الشاشة يعرض الصورة الثانية من ست صور مع شريط مصغّرات."
      ]
    },
    faq: {
      h2: "أسئلة وأجوبة.",
      items: [
        { q: "هل Tayy مجانية؟", a: "نعم. إنشاء الحساب مجاني." },
        { q: "هل أحتاج إلى تثبيت شيء؟", a: "لا. تعمل Tayy من المتصفح على هاتفك أو كمبيوترك. افتحها وسجّل الدخول وابدأ الدردشة." },
        { q: "ماذا يمكنني أن أرسل؟", a: "النصوص والصور (عدة صور معًا تظهر ككومة) والرسائل الصوتية." },
        { q: "هل أستطيع سحب رسالة أرسلتها؟", a: "نعم. احذفها للجميع، أو أزِلها من عندك أنت فقط." },
        { q: "هل تعمل بالعربية؟", a: "بالكامل. استخدم مفتاح EN / AR في أعلى هذه الصفحة أو داخل التطبيق، فتتغير لغة الواجهة وينقلب اتجاهها من اليمين إلى اليسار." },
        { q: "هل يمكنني حظر شخص؟", a: "نعم. افتح لوحة معلومات المحادثة واحظر المستخدم." }
      ]
    },
    cta: { h2: "ابدأ محادثة.", p: "أنشئ حسابًا مجانيًا وألقِ التحية.", btn: "أنشئ حسابًا مجانيًا", login: "تسجيل الدخول", open: "افتح Tayy" },
    foot: { tag: "دردشة بسرعة كلامك.", signup: "إنشاء حساب", login: "تسجيل الدخول" }
  }
}
