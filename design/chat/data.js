// Fake data for the chat prototype. Nothing here touches the backend.
;(function () {
  const svg = (w, h, body) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">${body}</svg>`)
  // Offline fallback: flat illustrations, used if a remote photo fails to load.
  const fb = {
    dunes: svg(600, 450, `<rect width="600" height="450" fill="#f6d9b9"/><circle cx="430" cy="130" r="56" fill="#ef8a4c"/><path d="M0 300 Q150 220 300 290 T600 270 V450 H0z" fill="#dca46b"/><path d="M0 360 Q200 290 380 350 T600 330 V450 H0z" fill="#b97a47"/>`),
    sea: svg(600, 450, `<rect width="600" height="450" fill="#d3e5ee"/><rect y="250" width="600" height="200" fill="#4f90a8"/><rect y="290" width="600" height="14" fill="#6aa7bd"/><rect y="340" width="600" height="18" fill="#3d7d96"/><path d="M250 250 l60 -70 l10 70z M326 250 l50 -40 l8 40z" fill="#fff"/><rect x="236" y="246" width="160" height="12" rx="6" fill="#23445a"/>`),
    plants: svg(600, 450, `<rect width="600" height="450" fill="#e4eedc"/><ellipse cx="220" cy="230" rx="70" ry="130" fill="#2f6a49" transform="rotate(-24 220 230)"/><ellipse cx="320" cy="210" rx="64" ry="140" fill="#3f8559"/><ellipse cx="410" cy="240" rx="58" ry="118" fill="#2a5c40" transform="rotate(22 410 240)"/><path d="M230 330 h160 l-18 100 h-124z" fill="#c9683f"/>`),
    city: svg(600, 450, `<rect width="600" height="450" fill="#2c3b4c"/><rect y="300" width="600" height="150" fill="#1d2935"/>${[[40, 180, 70], [120, 130, 80], [215, 200, 60], [290, 110, 90], [395, 170, 70], [480, 140, 80]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${450 - y}" fill="#1d2935"/>${[0, 1, 2, 3, 4].map(r => `<rect x="${x + 12}" y="${y + 18 + r * 32}" width="10" height="14" fill="#f4c871"/><rect x="${x + 38}" y="${y + 18 + r * 32}" width="10" height="14" fill="${r % 2 ? "#f4c871" : "#41566b"}"/>`).join("")}`).join("")}`),
    party: svg(600, 450, `<rect width="600" height="450" fill="#2b2420"/>${[[90, 110, 54, "#ff9a4d"], [200, 250, 40, "#ffd166"], [330, 120, 66, "#ff6b6b"], [450, 280, 50, "#ffb347"], [520, 100, 36, "#ffe29a"], [140, 340, 46, "#ff8a65"], [380, 360, 34, "#ffd166"]].map(([x, y, r, c]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity=".78"/>`).join("")}<circle cx="300" cy="230" r="70" fill="#f7efe6"/><rect x="262" y="290" width="76" height="130" rx="30" fill="#f7efe6"/>`)
  }

  // Free-to-use demo photos: picsum.photos (Unsplash licence) for pictures, randomuser.me portraits for avatars.
  const pic = id => `https://picsum.photos/id/${id}/640/480`
  const photos = { hike1: pic(1018), hike2: pic(1039), hike3: pic(1015), hike4: pic(1036), dinner1: pic(292), dinner2: pic(488), concert: pic(452), coast: pic(1050), cliff: pic(1057), pier: pic(1051), coffee: pic(1060) }
  const fbOf = { hike1: "dunes", hike2: "plants", hike3: "sea", hike4: "city", dinner1: "plants", dinner2: "dunes", concert: "party", coast: "sea", cliff: "dunes", pier: "sea", coffee: "city" }

  const day = (d, h, m) => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(h, m, 0, 0); return t.getTime() }
  const ago = m => Date.now() - m * 6e4
  let n = 0
  const M = (from, at, o = {}) => ({ id: "m" + ++n, from, at, kind: "text", status: from === "me" ? "read" : null, ...o })

  const users = {
    layla: { name: "ليلى عبد الرحمن", tone: 4, ph: "women/65" }, omar: { name: "Omar Al-Mansouri-Hashemi", tone: 3, ph: "men/32" },
    nadia: { name: "Nadia Haddad-Rahmani", tone: 0, ph: "women/44" }, sara: { name: "Sara Whitfield", tone: 1, ph: "women/12" },
    karim: { name: "كريم السيد", tone: 2, ph: "men/75" }, alex: { name: "Dr. Alexandra Konstantinopoulou-Vasquez", tone: 5, ph: "women/68" },
    mama: { name: "ماما", tone: 4, ph: "women/79" }, hossam: { name: "Hossam Eldin Mahmoud", tone: 3, ph: "men/46" }, julien: { name: "Julien Moreau", tone: 1, ph: "men/22" },
    yara: { name: "Yara", tone: 0, ph: "women/26" }, ahmed: { name: "أحمد", tone: 2, ph: "men/54" }, mariam: { name: "Mariam", tone: 3, ph: "women/33" },
    yousef: { name: "يوسف", tone: 1, ph: "men/85" }, hana: { name: "هنا", tone: 4, ph: "women/90" }, tariq: { name: "Tariq", tone: 5, ph: "men/17" }, dina: { name: "دينا", tone: 0, ph: "women/57" },
    // people with no chat yet, for search
    ben: { name: "Ben Okafor", tone: 2, ph: "men/8" }, nour: { name: "نور الهدى", tone: 4, ph: "women/21" }, tala: { name: "Tala Mansour", tone: 1, ph: "women/5" }
  }

  const convs = [
    { id: "alex", type: "direct", with: "alex", online: false, unread: 2, reply: "Wonderful. I'll forward them to the committee tonight.", msgs: [
      M("me", day(2, 16, 20), { text: "Hello Dr. Konstantinopoulou-Vasquez, I've attached the draft protocol for your review." }),
      M("alex", day(1, 9, 5), { text: "Thank you. I'll read it tonight." }),
      M("alex", ago(131), { text: "Quick one before Thursday." }),
      M("alex", ago(130), { text: "Could you send the signed consent forms before Thursday's board meeting? The committee needs them in one PDF." })] },
    { id: "layla", type: "direct", with: "layla", online: true, unread: 1, reply: "هههه الإضاءة حلوة بس عايزة أظبط الألوان شوية", msgs: [
      M("me", day(1, 22, 40), { text: "وصلتي بالسلامة؟" }),
      M("layla", day(1, 22, 52), { text: "الحمد لله، لسه نازلة من الطيارة" }),
      M("layla", ago(82), { kind: "images", imgs: ["concert", "coast", "pier", "cliff"], text: "" }),
      M("layla", ago(81), { text: "صور الحفلة وأحلى لقطتين من الرحلة" }),
      M("me", ago(60), { text: "تحفة! خصوصاً التانية، الألوان تجنن" }),
      M("layla", ago(26), { text: "شفت الصور؟ عايزة رأيك قبل ما أنزّلها على إنستجرام" })] },
    { id: "omar", type: "direct", with: "omar", online: true, unread: 1, reply: "Great, see you Sunday then.", msgs: [
      M("me", day(1, 18, 0), { text: "Did the contractor confirm Sunday?" }),
      M("omar", ago(40), { kind: "voice", dur: 42 })] },
    { id: "nadia", type: "direct", with: "nadia", online: true, unread: 0, reply: "No worries, take your time. We ordered you a coffee.", msgs: [
      M("nadia", ago(20), { text: "We're at the café by the entrance, the one with the blue awning." }),
      M("me", ago(3), { text: "Running 10 minutes late, start without me", status: "failed" })] },
    { id: "sara", type: "direct", with: "sara", online: false, unread: 0, reply: "Looks right to me. Paying it this afternoon, thank you!", msgs: [
      M("sara", ago(240), { text: "Can you resend the Q3 invoice? Finance can't find it." }),
      M("me", ago(62), { text: "Sent the invoice. Let me know if the numbers look right." })] },
    { id: "karim", type: "direct", with: "karim", online: true, typing: true, unread: 0, reply: "تمام يا باشا، مستنيك. ابعت اللوكيشن أول ما توصل", msgs: [
      M("karim", ago(110), { text: "هنتقابل فين بكرة؟" }),
      M("me", ago(95), { text: "تمام، هبعتلك العنوان الليلة بإذن الله", status: "delivered" })] },
    { id: "grad", type: "group", name: "مشروع التخرج · دفعة ٢٠٢٤", unread: 3, reply: "تمام، استلمت التعديلات", replyFrom: "hana",
      members: [["yousef", "admin"], ["hana"], ["tariq"], ["dina"], ["me"]], msgs: [
      M("yousef", ago(300), { text: "فاضل ٣ أيام على المناقشة" }),
      M("hana", ago(250), { text: "مين هيعمل ملخص الـ demo؟" }),
      M("me", ago(180), { text: "رفعت النسخة النهائية من العرض على الدرايف", status: "delivered" }),
      M("tariq", ago(50), { text: "ممتاز، بس الشريحة ٧ فيها غلطة في الأرقام" }),
      M("dina", ago(44), { text: "وكمان الخط في الشريحة ١٢ مختلف عن الباقي" }),
      M("yousef", ago(30), { text: "هراجعهم كلهم الليلة وأبعتلكم النسخة النهائية" })] },
    { id: "flat", type: "group", name: "Flat 4B · سكن المعادي", unread: 1, reply: "It's on the sticker behind the router.", replyFrom: "yara",
      members: [["ahmed", "admin"], ["yara"], ["mariam"], ["me"]], msgs: [
      M("ahmed", day(1, 21, 10), { text: "الإيجار يوم الجمعة، حولوا على الحساب المشترك" }),
      M("mariam", day(1, 21, 14), { text: "Sent mine just now." }),
      M("me", day(1, 21, 15), { text: "تمام، هحول بكرة الصبح" }),
      M("yara", ago(300), { kind: "images", imgs: ["hike1", "hike2", "hike3", "hike4"], text: "Weekend hike. You should have come!" }),
      M("ahmed", ago(250), { kind: "voice", dur: 18 }),
      M("me", ago(120), { kind: "images", imgs: ["dinner1", "dinner2"], text: "Dinner is on me tonight", status: "read" }),
      M("yara", ago(14), { text: "Does anyone know the router password?" })] },
    { id: "mama", type: "direct", with: "mama", online: false, unread: 0, reply: "نمت يا حبيبي؟ كلمني الصبح قبل الشغل", msgs: [
      M("me", ago(200), { text: "وصلت يا ماما" }),
      M("mama", ago(190), { text: "ربنا يخليك يا حبيبي، كلمني لما توصل البيت" })] },
    { id: "hossam", type: "direct", with: "hossam", online: false, unread: 0, reply: "Sounds good!", msgs: [
      M("hossam", day(1, 19, 30), { text: "Let's catch up when you're back in town." })] },
    { id: "julien", type: "direct", with: "julien", online: false, unread: 0, reply: "Avec plaisir!", msgs: [
      M("julien", day(4, 11, 2), { text: "Thanks for the intro to Camille." }),
      M("me", day(4, 11, 20), { text: "Merci! Talk next month." })] }
  ]

  window.CHAT_DATA = { photos, fb, fbOf, users, convs, me: { name: "Noor Saleh", tone: 2, ph: "women/50" }, t: {
    en: {
      dir: "ltr", chats: "Chats", search: "Search chats or people", all: "All", unread: "Unread", groups: "Groups", online: "Online now",
      newChat: "New chat", newGroup: "New group", newChatD: "Message someone by name", newGroupD: "Choose people and give it a name", cancel: "Cancel",
      you: "You", typing: "typing…", onlineS: "Online", offlineS: "Offline", members: "{n} members", today: "Today", yesterday: "Yesterday",
      reply: "Message", send: "Send", attach: "Attach a photo or video", voice: "Record a voice message",
      voiceMsg: "Voice message", photos: "{n} photos", photo: "Photo", deleted: "This message was deleted", deletedMe: "You deleted this message",
      delMe: "Delete for me", delAll: "Delete for everyone", notSent: "Not sent", retry: "Retry", sending: "Sending",
      chatsH: "Chats", people: "People", startChat: "Start chat", noMatch: "No one named “{q}”", noMatchD: "Check the spelling, or search by first name.",
      pick: "Pick a conversation", pickD: "Your chats are on the left. Press / to search.", back: "Back", info: "Chat info",
      sharedMedia: "Shared media", memberH: "Members", admin: "Admin", youTag: "You", add: "Add members", rename: "Rename group", leave: "Leave group", block: "Block user",
      newMsgs: "{n} new", settings: "Settings", language: "Language", theme: "Dark mode", edit: "Edit name", logout: "Log out", soon: "Built in the next phase",
      empty: "No chats yet", emptyD: "Search for someone by name to start your first chat.", recording: "Recording", cancelRec: "Discard", close: "Close",
      pal: { obsidian: "Obsidian", midnight: "Midnight", forest: "Forest" }, colorH: "Colour",
      tChats: "Chats", tSearch: "Search", tNew: "New chat", tRecv: "Simulate an incoming message", tTyp: "Simulate typing", tPal: "Change colours", tTheme: "Light / dark", tLang: "العربية"
    },
    ar: {
      dir: "rtl", chats: "المحادثات", search: "ابحث عن محادثة أو شخص", all: "الكل", unread: "غير مقروءة", groups: "المجموعات", online: "متصلون الآن",
      newChat: "محادثة جديدة", newGroup: "مجموعة جديدة", newChatD: "راسل شخصاً بالاسم", newGroupD: "اختر الأشخاص وسمِّ المجموعة", cancel: "إلغاء",
      you: "أنت", typing: "يكتب…", onlineS: "متصل", offlineS: "غير متصل", members: "{n} أعضاء", today: "اليوم", yesterday: "أمس",
      reply: "اكتب رسالة", send: "إرسال", attach: "أرفق صورة أو فيديو", voice: "سجّل رسالة صوتية",
      voiceMsg: "رسالة صوتية", photos: "{n} صور", photo: "صورة", deleted: "تم حذف هذه الرسالة", deletedMe: "حذفت هذه الرسالة",
      delMe: "حذف عندي", delAll: "حذف للجميع", notSent: "لم تُرسل", retry: "أعد المحاولة", sending: "جارٍ الإرسال",
      chatsH: "المحادثات", people: "الأشخاص", startChat: "ابدأ محادثة", noMatch: "لا أحد باسم «{q}»", noMatchD: "تأكد من الكتابة، أو ابحث بالاسم الأول.",
      pick: "اختر محادثة", pickD: "محادثاتك على اليمين. اضغط / للبحث.", back: "رجوع", info: "معلومات المحادثة",
      sharedMedia: "الوسائط المشتركة", memberH: "الأعضاء", admin: "مشرف", youTag: "أنت", add: "إضافة أعضاء", rename: "تغيير اسم المجموعة", leave: "مغادرة المجموعة", block: "حظر المستخدم",
      newMsgs: "{n} جديدة", settings: "الإعدادات", language: "اللغة", theme: "الوضع الداكن", edit: "تعديل الاسم", logout: "تسجيل الخروج", soon: "يُبنى في المرحلة التالية",
      empty: "لا توجد محادثات", emptyD: "ابحث عن شخص بالاسم لتبدأ أول محادثة.", recording: "جارٍ التسجيل", cancelRec: "إلغاء", close: "إغلاق",
      pal: { obsidian: "سبج", midnight: "ليل", forest: "غابة" }, colorH: "اللون",
      tChats: "المحادثات", tSearch: "بحث", tNew: "محادثة جديدة", tRecv: "محاكاة رسالة واردة", tTyp: "محاكاة الكتابة", tPal: "تغيير الألوان", tTheme: "فاتح / داكن", tLang: "English"
    }
  } }
})()
