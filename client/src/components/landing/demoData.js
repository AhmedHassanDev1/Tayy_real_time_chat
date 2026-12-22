// Fake data for the landing-page demo. Nothing here touches the backend.
// who: null = me, "them" = the other person in a 1:1, number = index into a group's members.
// ci = colour slot (--g0..5 / --n0..5 in globals.css).

// Flat-colour "photos" (drawn as SVG by <Photo>), so the demo needs no image files.
export const SCENES = [
  { sky: "#e9b57c", sun: "#f7e6b8", sx: 112, a: "#7a5551", b: "#5a3d3f", g: "#3a2b2e" },
  { sky: "#a8c6cf", sun: "#f4f0e2", sx: 40, a: "#6b8b94", b: "#466069", g: "#2e4449" },
  { sky: "#cfdcc3", sun: "#fffbea", sx: 120, a: "#86a46f", b: "#5f8056", g: "#3f5d40" },
  { sky: "#1f3a3e", sun: "#e9e4d0", sx: 48, a: "#33565a", b: "#264347", g: "#16292c" },
  { sky: "#f0dcae", sun: "#fff7df", sx: 100, a: "#cf9757", b: "#ac7340", g: "#80512c" },
  { sky: "#d3dce0", sun: "#fafafa", sx: 30, a: "#aebbc2", b: "#8a9aa3", g: "#eef1f2" }
]

export const WAVE = [40, 70, 50, 90, 60, 35, 80, 100, 55, 45, 75, 95, 60, 40, 70, 85, 50, 35, 65, 90, 55, 40, 70, 45, 30, 50]

const m = (id, who, kind, x) => ({ id, who, kind, st: who === null ? "read" : null, born: 0, s: 0, ...x })
const base = { typing: false, typer: 0, unread: 0 }

const EN = () => [
  {
    ...base, id: "g", group: true, name: "Flat 4B", sub: "4 members", online: false,
    members: [{ n: "Yara", ci: 0 }, { n: "Omar", ci: 3 }, { n: "Karim", ci: 1 }],
    msgs: [
      m(1, 0, "text", { text: "Weekend hike. You should have come!", time: "9:12 AM" }),
      m(2, 2, "voice", { dur: 18, time: "9:20 AM" }),
      m(3, null, "photos", { n: 4, s: 0, time: "9:31 AM" }),
      m(4, null, "text", { text: "Dinner is on me tonight", time: "9:32 AM" }),
      m(5, 0, "text", { text: "Does anyone know the router password?", time: "9:41 AM" })
    ],
    replies: [{ from: 0, text: "It's on the fridge, under the magnet." }, { from: 1, text: "Dinner sounds great. What time?" }, { from: 2, text: "I'll bring dessert." }],
    rp: { from: 2, text: "Love these. Which one is your favourite?" }, rv: { from: 1, text: "Got it, listening now." },
    amb: { who: 1, kind: "text", text: "Anyone up for a walk after dinner?" }
  },
  {
    ...base, id: "n", name: "Nadia Haddad", ci: 1, online: true,
    msgs: [
      m(1, "them", "text", { text: "Are we still on for tomorrow?", time: "9:05 AM" }),
      m(2, null, "text", { text: "Yes! 7 at the usual place", time: "9:06 AM" })
    ],
    replies: [{ text: "Perfect, see you there." }, { text: "Sounds good!" }, { text: "Ha, deal." }],
    rp: { text: "Beautiful. Where is that?" }, rv: { text: "Listening now!" },
    amb: { who: "them", kind: "text", text: "Running 10 minutes late, start without me" }
  },
  {
    ...base, id: "k", name: "كريم السيد", ci: 2, online: true,
    msgs: [
      m(1, "them", "text", { text: "وصلت ولا لسه؟", time: "9:02 AM" }),
      m(2, null, "text", { text: "وصلت دلوقتي، الطريق كان زحمة", time: "9:04 AM" }),
      m(3, "them", "text", { text: "الحمد لله على السلامة", time: "9:10 AM" })
    ],
    replies: [{ text: "تمام، نتكلم بالليل" }, { text: "ماشي يا صاحبي" }, { text: "ههه حاضر" }],
    rp: { text: "الله، صور حلوة!" }, rv: { text: "سمعتها، تمام" },
    amb: { who: "them", kind: "text", text: "لا تنسى تجيب الشاحن" }
  },
  {
    ...base, id: "o", name: "Omar Al-Mansouri", ci: 3, online: true, unread: 2,
    msgs: [
      m(1, "them", "voice", { dur: 12, time: "8:50 AM" }),
      m(2, "them", "text", { text: "Landed. Heading to the hotel now.", time: "8:58 AM" })
    ],
    replies: [{ text: "Great, talk later." }, { text: "Ha, will do." }],
    rp: { text: "Nice photos!" }, rv: { text: "Got it, thanks." },
    amb: { who: "them", kind: "text", text: "Hotel is great, by the way." }
  }
]

const AR = () => [
  {
    ...base, id: "g", group: true, name: "سكن المعادي", sub: "٤ أعضاء", online: false,
    members: [{ n: "يارا", ci: 0 }, { n: "عمر", ci: 3 }, { n: "كريم", ci: 1 }],
    msgs: [
      m(1, 0, "text", { text: "رحلة نهاية الأسبوع كانت جامدة، كان لازم تيجي!", time: "٩:١٢ ص" }),
      m(2, 2, "voice", { dur: 18, time: "٩:٢٠ ص" }),
      m(3, null, "photos", { n: 4, s: 0, time: "٩:٣١ ص" }),
      m(4, null, "text", { text: "العشا عليّا الليلة", time: "٩:٣٢ ص" }),
      m(5, 0, "text", { text: "حد يعرف باسورد الواي فاي؟", time: "٩:٤١ ص" })
    ],
    replies: [{ from: 0, text: "مكتوب على الثلاجة تحت المغناطيس." }, { from: 1, text: "العشا فكرة حلوة. الساعة كام؟" }, { from: 2, text: "أنا هجيب الحلو." }],
    rp: { from: 2, text: "تحفة! أنهي صورة المفضلة عندك؟" }, rv: { from: 1, text: "وصلت، بسمعها دلوقتي." },
    amb: { who: 1, kind: "text", text: "حد يحب نمشي شوية بعد العشا؟" }
  },
  {
    ...base, id: "n", name: "نادية حداد", ci: 1, online: true,
    msgs: [
      m(1, "them", "text", { text: "لسه متفقين بكرة؟", time: "٩:٠٥ ص" }),
      m(2, null, "text", { text: "أكيد! الساعة ٧ في المكان المعتاد", time: "٩:٠٦ ص" })
    ],
    replies: [{ text: "تمام، أشوفك هناك." }, { text: "ماشي!" }, { text: "ههه اتفقنا." }],
    rp: { text: "جميلة. دي فين؟" }, rv: { text: "بسمعها دلوقتي!" },
    amb: { who: "them", kind: "text", text: "هتأخر ١٠ دقايق، ابدأوا من غيري" }
  },
  {
    ...base, id: "k", name: "Sara Whitfield", ci: 2, online: true,
    msgs: [
      m(1, "them", "text", { text: "Did you get the tickets?", time: "٩:٠٢ ص" }),
      m(2, null, "text", { text: "Booked them just now", time: "٩:٠٤ ص" }),
      m(3, "them", "text", { text: "Got it, paying you back today.", time: "٩:١٠ ص" })
    ],
    replies: [{ text: "You're the best." }, { text: "See you Friday!" }, { text: "Ha, deal." }],
    rp: { text: "These are lovely!" }, rv: { text: "Heard it, thanks." },
    amb: { who: "them", kind: "text", text: "Window seat or aisle?" }
  },
  {
    ...base, id: "o", name: "عمر المنصوري", ci: 3, online: true, unread: 2,
    msgs: [
      m(1, "them", "voice", { dur: 12, time: "٨:٥٠ ص" }),
      m(2, "them", "text", { text: "وصلت. رايح الفندق دلوقتي.", time: "٨:٥٨ ص" })
    ],
    replies: [{ text: "تمام، نتكلم بعدين." }, { text: "حاضر!" }],
    rp: { text: "صور حلوة!" }, rv: { text: "وصلت، شكرًا." },
    amb: { who: "them", kind: "text", text: "الفندق جميل بالمناسبة." }
  }
]

export const seed = lang => (lang === "ar" ? AR() : EN())
export const initials = name => /[\u0600-\u06FF]/.test(name) ? [...name][0] : name.split(" ").slice(0, 2).map(w => w[0]).join("").toUpperCase()
