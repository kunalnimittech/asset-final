import {
  Bell,
  Boxes,
  ClipboardCheck,
  ClipboardList,
  MessageSquareWarning,
  Network,
  Package,
  ReceiptIndianRupee,
  ScanQrCode,
  ShoppingCart,
  Truck,
  Users,
  UsersRound,
  Wrench,
} from "lucide-react";
import { can } from "../../lib/access";













export const TOPICS = [
  
  {
    id: "shuruaat",
    title: "Shuruaat",
    blurb: "App hai kya, aur saari cheezein aapas me kaise judi hain.",
    Icon: Network,
    who: "Sabke liye",
    audience: ["common"],
    blocks: [
      { p: "Ye app company ke laptop, monitor, phone aur software ka hisaab rakhti hai — kiske paas kya hai, kisne kya maanga, aur kya kharab pada hai." },
      { h: "Paanch main cheezein" },
      {
        table: {
          head: ["Cheez", "Matlab"],
          rows: [
            ["Request", "Kisi ne kuch maanga — laptop, mouse, software"],
            ["Asset", "Ek asli cheez jo kisi ke paas hai — ek laptop, ek monitor"],
            ["Complaint", "Kisi cheez me problem aa gayi"],
            ["Work order", "Wo problem theek karne ka kaam, kisi ko diya hua"],
            ["Notification", "Aapko batana ki aapka koi kaam atka hai"],
          ],
        },
      },
      { h: "Ye sab jude kaise hain" },
      {
        flow: [
          { t: "AAP", s: "aapka account", tone: "start" },
          { t: "REQUEST", s: "aapne kuch maanga", via: "maangte ho" },
          { t: "ASSET", s: "laptop, monitor", via: "mil gaya" },
          { t: "COMPLAINT", s: "kharab ho gaya", via: "dikkat aayi" },
          { t: "WORK ORDER", s: "theek karne ka kaam", via: "admin kisi ko deta hai" },
        ],
      },
      { note: "Ek line me: maango → mile → kharab ho → theek ho. App har step record karti hai." },
      { h: "Aap kaun ho, aur aapko kya dikhega" },
      {
        table: {
          head: ["Aap", "Aapka kaam"],
          rows: [
            ["Employee", "Cheezein maangna, problem batana, apna saamaan dekhna"],
            ["Manager", "Apni team ki requests approve karna, team ka saamaan dekhna"],
            ["Admin", "Sab kuch — log jodna, requests bhejna, complaints sambhalna"],
            ["Asset manager", "Stock rakhna, nayi cheezein add karna aur baantna"],
            ["Procurer", "Kharid ka hisaab, prices dekhna"],
            ["Technician", "Assets dekhna, aur jo work order unhe diye jaayein — complaints nahi"],
          ],
        },
      },
      {
        note: "Aapko sidebar me sirf wahi pages dikhenge jo aapke kaam ke hain. Jo nahi dikh raha, uska matlab aapko uski zaroorat nahi — ya admin se maang sakte ho.",
      },
    ],
  },

  
  {
    id: "requests",
    title: "Requests — kuch maangna",
    blurb: "Laptop ya software maangna, aur dekhna ki wo kahan tak pahunchi.",
    Icon: ClipboardList,
    who: "Employee, Manager, Admin",
    audience: ["employee", "manager", "asset_manager", "procurer", "admin"],
    permissions: ["requests.create", "requests.view_all", "requests.route", "requests.review"],
    blocks: [
      { h: "Request kaise bhejein" },
      {
        steps: [
          "Sidebar me Requests kholo, phir New request dabao.",
          "Jo chahiye wo product chuno. Ek request me 20 tak cheezein daal sakte ho.",
          "Kitni chahiye wo likho. Software me hamesha 1 hi hota hai — ek banda, ek seat.",
          "Kab tak chahiye (optional) aur koi baat kehni ho to Remarks me likho.",
          "Send dabao. Bas.",
        ],
      },
      { h: "Uske baad kya hota hai" },
      {
        flow: [
          { t: "Aapne bheji", tone: "start" },
          { t: "Submitted", s: "admin ke paas", tone: "wait" },
          { t: "In review", s: "manager dekh raha hai", tone: "wait", via: "admin manager chunta hai" },
        ],
      },
      {
        branch: {
          q: "Manager ab kya karega?",
          paths: [
            { label: "Stock me hai", steps: [{ t: "Aapko mil gaya", tone: "ok" }] },
            {
              label: "Stock me nahi hai",
              steps: [
                { t: "Awaiting stock", s: "mangwaya ja raha hai", tone: "wait" },
                { t: "Aa gaya, mil gaya", tone: "ok" },
              ],
            },
            { label: "Theek nahi laga", steps: [{ t: "Rejected", s: "wajah ke saath", tone: "bad" }] },
          ],
        },
      },
      {
        flow: [{ t: "Fulfilled", s: "sab mil gaya, request band", tone: "ok" }],
      },
      {
        note: "Manager khud request bheje to usko kisi doosre manager ke paas nahi bheja jaata — seedha admin dekhta hai. Unke upar koi manager hota hi nahi.",
      },
      { links: [{ to: "/requests", label: "Requests kholo" }] },
    ],
  },

  
  {
    id: "approvals",
    title: "Approvals aur To review",
    blurb: "Admin request kis manager ko bheje, aur manager use kaise poora kare.",
    Icon: ClipboardCheck,
    who: "Admin, Manager",
    audience: ["manager", "admin"],
    permissions: ["requests.route", "requests.review"],
    blocks: [
      { h: "Admin: Approvals page" },
      { p: "Jo bhi nayi request aati hai wo pehle yahan rukti hai. Aapko manager chunna hai jo use dekhega." },
      {
        table: {
          head: ["Tab", "Isme kya hai"],
          rows: [
            ["Needs a manager", "Nayi requests — manager chuno aur Send dabao"],
            ["From managers", "Manager ki apni requests — ye aap khud handle karoge"],
            ["In progress", "Jo manager ya asset manager ke paas chal rahi hain"],
          ],
        },
      },
      { note: "Koi manager hai hi nahi? Koi baat nahi — request khol ke admin seedha stock se de sakta hai." },
      { h: "Manager: To review page" },
      { p: "Jo requests aapko bheji gayi hain wo yahan aati hain. Request kholo, phir har line ke saath ye teen kaam kar sakte ho:" },
      {
        table: {
          head: ["Button", "Kab dabao"],
          rows: [
            ["Assign", "Stock me hai — de do"],
            ["Ask asset manager", "Stock me nahi hai — note likh ke mangwao"],
            ["Reject", "Nahi dena — wajah likhni padegi"],
          ],
        },
      },
      { h: "Kaunsa laptop dena hai, wo bhi aap chun sakte ho" },
      {
        p: "Assign dabane se pehle neeche stock ki list khulti hai. Har unit ke saath uska number, serial aur warranty dikhti hai. Jis par click karoge wahi exact laptop employee ko milega.",
      },
      {
        flow: [
          { t: "Request kholo", tone: "start" },
          { t: "Stock ki list khulti hai", s: "number, serial, warranty" },
          { t: "Jo unit deni hai wo chuno", via: "click" },
          { t: "Assign dabao", s: "wahi exact laptop employee ko", tone: "ok" },
        ],
      },
      { note: "Reject tabhi ho sakta hai jab ek bhi cheez hand over na hui ho. Ek baar de di to wapas lena Assets page se hoga." },
      {
        links: [
          { to: "/approvals", label: "Approvals" },
          { to: "/review", label: "To review" },
        ],
      },
    ],
  },

  
  {
    id: "team",
    title: "My team — apni team par nazar",
    blurb: "Jo log aapko report karte hain unka hisaab, aur kisi ko apni team me bulana.",
    Icon: Users,
    who: "Manager",
    audience: ["manager"],
    blocks: [
      { h: "Ye page kis liye hai" },
      {
        p: "Pehle apni team ka hisaab chaar jagah dekhna padta tha — Assets me unke laptop, Complaints me unki shikayat, To review me unki request. Ab sab ek page par hai.",
      },
      { h: "Pehli list: aapke log" },
      {
        table: {
          head: ["Column", "Isme kya hai"],
          rows: [
            ["Person", "Naam aur email — click karo to uska pura page khulta hai"],
            ["Holding", "Uske paas kitne laptop aur kitne software seat hain"],
            ["Complaints", "Jo shikayat abhi khuli hai (Open ya In progress)"],
            ["Being fixed", "Uski cheez par repair ka kaam abhi chal raha hai"],
            ["Requests", '"2 with you" matlab wo request aapke review ka intezaar kar rahi hai'],
          ],
        },
      },
      { note: "Jahan kaam nahi hai wahan 0 nahi, chhoti dash (—) dikhti hai. Jo number dikh raha hai, bas wahi dekhne layak hai." },
      { p: "Upar wala Needs attention tab sirf un logon ko dikhata hai jinka kuch khula pada hai." },
      { h: "Doosri list: ek banda, pura" },
      { p: "Kisi ke naam par click karo to uska apna page khulta hai — chaar hisse:" },
      {
        table: {
          head: ["Hissa", "Isme kya hai"],
          rows: [
            ["What they hold", "Uske paas jo laptop aur seat hain, warranty ke saath"],
            ["Complaints", "Usne jo shikayat ki, number click karke khol sakte ho"],
            ["Work orders", "Uski shikayat par kaun kaam kar raha hai"],
            ["Requests", "Usne kya manga — jo aapko bheji gayi thi wahi khulegi"],
          ],
        },
      },
      {
        flow: [
          { t: "My team kholo", tone: "start" },
          { t: "Jiske saamne number dikh raha hai", s: "wahi dhyan maangta hai" },
          { t: "Naam par click", via: "click" },
          { t: "Uska pura hisaab", s: "saaman, shikayat, kaam, request", tone: "ok" },
        ],
      },
      { h: "Kisi ko apni team me bulana" },
      {
        p: "Pehle sirf admin hi bata sakta tha ki kaun kiski team me hai. Ab manager khud bhi bula sakta hai — upar Invite someone dabao, banda chuno, ek line likho (optional), aur Send karo.",
      },
      { note: "Invite bhejne se kuch badalta nahi. Jab tak wo khud Accept na kare, wo aapki team me nahi aata." },
      {
        flow: [
          { t: "Invite someone dabao", tone: "start" },
          { t: "Banda chuno", s: "list me sirf wahi jinka manager nahi hai" },
          { t: "Send", via: "click" },
          { t: "Uske dashboard par card aata hai", s: "aur bell me bhi" },
          { t: "Wo Accept kare", s: "tab wo aapki team me", tone: "ok" },
        ],
      },
      {
        table: {
          head: ["Baat", "Jawab"],
          rows: [
            ["Kaun list me aata hai", "Active log jinka abhi koi manager nahi hai (admin, doosre manager aur vendor nahi)"],
            ["Kisi doosre manager ki team se bula sakte ho?", "Nahi. Wo admin ka kaam hai — Setup → Users"],
            ["Jawab nahi aaya to?", "Waiting on an answer me dikhega, wahin se Take it back kar sakte ho"],
            ["Usne mana kar diya?", "Aapko bell me pata chalega. Kuch nahi badla, dobara bhi bula sakte ho"],
            ["Accept hone par kya hota hai", "Uski requests aapke review me aayengi, uski complaints aapko dikhengi, admin ko bhi bata diya jaata hai"],
          ],
        },
      },
      { note: "Beech me admin ne khud hi uska manager set kar diya, to invite Lapsed ho jaata hai aur Accept karne par wajah dikh jaati hai." },
      { note: "Ye page sirf dekhne ke liye hai. Kuch karna ho to us shikayat, request ya job ko khol lo — button wahin milenge." },
      { p: "Ek baat: jo request aapko nahi bheji gayi thi, uska number list me dikhega par khulega nahi. Wo us manager ki hai jise admin ne bheji thi." },
      {
        links: [
          { to: "/team", label: "My team" },
          { to: "/review", label: "To review" },
        ],
      },
    ],
  },

  
  {
    id: "assets",
    title: "Assets — kiske paas kya hai",
    blurb: "Apna saamaan, team ka saamaan, aur har cheez ka poora record.",
    Icon: Package,
    who: "Sabke liye (jitna aapko dikhna chahiye utna)",
    audience: ["employee", "manager", "asset_manager", "procurer", "technician", "admin"],
    permissions: ["assets.view_all", "assets.manage", "assets.labels", "assets.scan"],
    blocks: [
      { p: "Assets page pe wo saari cheezein hain jo company ne kharidi hain. Aapko kitna dikhega wo aapke kaam pe depend karta hai." },
      {
        table: {
          head: ["Aap", "Aapko dikhta hai"],
          rows: [
            ["Employee", "Sirf aapka apna saamaan"],
            ["Manager", "Apna + jo aapne diya + aapki team ke paas kya hai"],
            ["Asset manager / Procurer", "Sab kuch, aur de-le bhi sakte ho"],
            ["Technician", "Sab kuch, par sirf dekhne ke liye"],
          ],
        },
      },
      { h: "Hardware aur Software alag kyun hain" },
      {
        compare: {
          sides: [
            {
              h: "Hardware",
              sub: "Jaise Dell Latitude 5440",
              items: ["Har laptop ka apna row", "Apna serial number", "Apna QR sticker", "Ek waqt me ek banda", "Poora record: kiske paas kab tak raha"],
            },
            {
              h: "Software",
              sub: "Jaise Microsoft 365",
              items: ["Ek licence, usme kai seats", "Har bande ko ek seat", "Seat wapas lo to record bana rehta hai"],
            },
          ],
        },
      },
      { h: "QR sticker — sabse kaam ki cheez" },
      {
        p: "Har laptop pe ek sticker lagta hai. Scan page kholke uska QR scan karo (ya code type kar do) — turant khul jaayega: ye kya hai, kiske paas hai, warranty kab tak hai, aur aaj tak kiske-kiske paas raha.",
      },
      { note: "Stickers ek saath print karne ke liye Assets → Hardware → Print labels." },
      { h: "Koi company chhod de to" },
      {
        p: "Admin uska account band karta hai, to uska saara saamaan apne aap stock me wapas aa jaata hai — par record me likha rehta hai ki wo unke paas tha. Wapas join kar le to jo cheezein abhi bhi stock me padi hain wo unhe wapas mil jaati hain.",
      },
      {
        links: [
          { to: "/assets", label: "Assets" },
          { to: "/scan", label: "Scan" },
        ],
      },
    ],
  },

  
  {
    id: "inventory",
    title: "Inventory — stock",
    blurb: "Kitna bacha hai, aur kis cheez ka intezaar ho raha hai.",
    Icon: Boxes,
    who: "Asset manager, Admin, Procurer",
    audience: ["asset_manager", "procurer", "technician", "admin"],
    permissions: ["inventory.view", "requests.restock"],
    blocks: [
      { p: "Inventory page do cheezein batata hai: kis cheez ka kitna stock bacha hai, aur kaunsi requests stock ke intezaar me ruki hui hain." },
      {
        flow: [
          { t: "Manager ne kaha", s: "stock me nahi hai", tone: "wait" },
          { t: "Inventory ke queue me", s: "note: kitne chahiye, kiske liye", tone: "wait" },
          { t: "Aap stock mangwate ho" },
          { t: "Add stock dabao", s: "serial numbers daalo" },
          { t: "Seedha employee ke naam", s: "dobara bhejna nahi padta", tone: "ok" },
        ],
      },
      { note: "Serial number na pata ho to khaali chhod sakte ho — baad me Assets page se bhar dena." },
      { links: [{ to: "/inventory", label: "Inventory" }] },
    ],
  },

  
  {
    id: "kharidna",
    title: "Kharidna — order dena",
    blurb: "Stock me nahi hai? Buy list se order banao, admin paisa deta hai, maal aata hai, stock ban jaata hai.",
    Icon: ShoppingCart,
    who: "Asset manager, Procurer, Admin, Accountant",
    audience: ["asset_manager", "procurer", "admin", "accountant"],
    permissions: ["po.view", "po.create", "po.approve", "grn.receive", "vendors.view", "budget.view"],
    blocks: [
      {
        p: "Pehle yahan ek deewar thi. Manager ne kaha \"stock me nahi hai\", line \"Awaiting stock\" pe ruk gayi, aur aage ka kaam WhatsApp pe hota tha. Ab wahan se poora raasta app ke andar hai — buy list, order, budget, vendor, maal, aur stock.",
      },
      { h: "Buy list — kya kharidna hai" },
      {
        p: "Buy list do jagah se bharti hai. Ek: jo requests stock ke intezaar me ruki hain. Do: jis product ka stock uske keep level se neeche chala gaya hai. Dono ek hi screen pe, aur har row ke neeche likha hai ki wo kiske liye hai.",
      },
      {
        note: "Keep level Inventory page pe set hota hai — \"Keep\" column me. Jitna neeche girega, utna buy list pe apne aap aa jaayega. Koi alag se yaad rakhne ki zarurat nahi.",
      },
      { h: "Das logon ne laptop maanga — ek hi order banega" },
      {
        p: "Agar das log laptop maang rahe hain, to das order nahi bante. Ek order banta hai das ka. Par app ko yaad rehta hai ki us das me se kaun se do kiske the — isliye maal aate hi unki requests khud band ho jaati hain.",
      },
      { h: "Poora chakkar" },
      {
        flow: [
          { t: "Line stock ke intezaar me", s: "manager ne forward ki", tone: "start" },
          { t: "Buy list", s: "maangi hui + kam padi hui cheezein", tone: "wait" },
          { t: "Order banta hai", s: "vendor, rate, GST", via: "asset manager", tone: "wait" },
          { t: "Admin ke paas", s: "budget chuno", via: "Send for approval", tone: "wait" },
          { t: "Approved", s: "budget pe chadh gaya", tone: "ok" },
          { t: "Vendor ko bheja", s: "ab unke paas hai", via: "Send to vendor", tone: "wait" },
          { t: "Vendor ne maal bheja", s: "gaadi number, LR, boxes", tone: "wait" },
          { t: "Asset manager ginta hai", s: "kitna sahi, kitna kharab", via: "Receive goods", tone: "wait" },
          { t: "Stock ban gaya", s: "cost, vendor, warranty ke saath", tone: "ok" },
          { t: "Request band", s: "stock se hand over", tone: "ok" },
        ],
      },
      { h: "Budget — hum ghata nahi karte, ginte hain" },
      {
        p: "Budget me se paisa haath se kabhi nahi kaata jaata. Jitne order us budget pe lage hain, unhi se gin kar bataya jaata hai. Isliye order cancel hua to paisa apne aap wapas dikhne lagta hai — koi hisaab theek nahi karna padta.",
      },
      {
        compare: {
          sides: [
            {
              h: "On order",
              sub: "Approved se Received tak",
              items: ["Paisa rok ke rakha gaya hai", "Abhi gaya nahi hai", "Order cancel to wapas", "Admin ko dikhta hai kitna bacha"],
            },
            {
              h: "Closed out",
              sub: "Order band ho gaya",
              items: ["Maal aa gaya", "Request band ho gayi", "Ab ye kharcha hai", "Budget se kat gaya"],
            },
          ],
        },
      },
      {
        note: "Budget se zyada ka order bhi ja sakta hai — rukta nahi. Par admin ko wajah likhni padti hai, aur wo wajah hamesha us order pe chipki rehti hai. Chhupta kuch nahi.",
      },
      { h: "Vendor app pe nahi hai to?" },
      {
        branch: {
          q: "Vendor ka app pe login hai?",
          paths: [
            {
              label: "Haan",
              steps: [{ t: "Vendor khud bharta hai" }, { t: "Transporter, gaadi, LR" }, { t: "Unke naam se record" }],
              note: "Admin Vendors page se login on karta hai.",
            },
            {
              label: "Nahi",
              steps: [{ t: "Phone pe baat hui" }, { t: "Asset manager bharta hai" }, { t: "\"X ne inke liye bhara\"" }],
              note: "Record jhooth nahi bolta — kisne bhara, likha rehta hai.",
            },
          ],
        },
      },
      { h: "Maal ginte waqt" },
      {
        steps: [
          "Har line pe do number: kitna sahi aaya, kitna kharab.",
          "Kuch bhi reject kiya to wajah likhni padegi — bina wajah nahi jaayega.",
          "Hardware: jitne sahi aaye, utne hi serial number. Ek bhi kam ya zyada nahi.",
          "Software: licence key, aur seats apne aap ban jaati hain.",
          "Jo sahi aaya wo seedha \"In stock\" — kisi ke naam nahi. Hand over request se hota hai.",
        ],
      },
      {
        note: "Naya stock khud apni cost, apna vendor, aur vendor ki warranty leke aata hai. Asset ka page khol ke dekh lena — sab wahan likha milega.",
      },
      {
        links: [
          { to: "/buy-list", label: "Buy list" },
          { to: "/procurements", label: "Purchase orders" },
          { to: "/vendors", label: "Vendors" },
          { to: "/budgets", label: "Budgets" },
        ],
      },
    ],
  },

  
  {
    id: "vendor-dashboard",
    title: "Vendor ka dashboard",
    blurb: "Aapke apne order, aur maal bhejne ki detail. Bas itna.",
    Icon: Truck,
    who: "Vendor",
    audience: ["vendor"],
    permissions: ["po.own_view", "po.own_respond", "delivery.create"],
    blocks: [
      {
        p: "My orders page pe sirf aapke order aate hain. Kisi aur vendor ka order aapko dikhta hi nahi. Hamara budget, hamari andar ki baat-cheet, humne kis-kis se poocha — wo bhi aapko nahi dikhta.",
      },
      { h: "Order aane pe teen cheezein kar sakte ho" },
      {
        branch: {
          q: "Order aaya — ab?",
          paths: [
            {
              label: "Accept",
              steps: [{ t: "Haan, bhej denge" }, { t: "Date maan li" }],
              note: "Ab dispatch bhar sakte ho.",
            },
            {
              label: "Date badlo",
              steps: [{ t: "Itni jaldi nahi hoga" }, { t: "Nayi date do" }],
              note: "Hamein dikh jaata hai aur hum dekh lete hain.",
            },
            {
              label: "Mana karo",
              steps: [{ t: "Nahi kar paayenge" }, { t: "Wajah likhni padegi" }],
              note: "Wajah ke bina mana nahi hota.",
            },
          ],
        },
      },
      { h: "Maal bhejte waqt" },
      {
        p: "Dispatch me transporter ya courier, gaadi ka number, LR number, kitne boxes, challan aur invoice number — jo bhi pata ho bhar do. Invoice ki copy bhi laga sakte ho. Jitna theek bharoge, utni jaldi maal receive hoga.",
      },
      {
        note: "Hamara banda maal gin kar batata hai ki kitna sahi aaya aur kitna nahi. Agar kuch reject hua to wajah ke saath aapko dikh jaayega — \"What we counted\" me.",
      },
      { links: [{ to: "/my-orders", label: "My orders" }] },
    ],
  },

  
  {
    id: "complaints",
    title: "Complaints — problem batana",
    blurb: "Laptop ya software me dikkat? Photo ke saath bata do.",
    Icon: MessageSquareWarning,
    who: "Employee, Manager, Admin",
    audience: ["employee", "manager", "admin"],
    permissions: ["complaints.create", "complaints.view_all", "complaints.manage", "complaints.assign"],
    blocks: [
      { h: "Complaint kaise daalein" },
      {
        steps: [
          "Complaints → New complaint.",
          "Batao Hardware ki problem hai ya Software ki.",
          "Apni cheezon me se chuno kaunsi kharab hai. List me na ho to Other chuno.",
          "Kitni urgent hai — Low, Medium ya High.",
          "Chhoti si title aur detail me kya ho raha hai.",
          "Photo ya video lagao — chaho to wahin se camera khol ke kheench lo.",
          "Send dabao.",
        ],
      },
      { h: "Camera wahin app me khul jaata hai" },
      {
        p: "Take photo ya Record video dabao — camera app ke andar hi khulta hai. Video 25 second tak ka ho sakta hai; app use apne aap chhota rakhti hai taaki upload ho jaaye. Photo bhi apne aap chhoti ho jaati hai.",
      },
      { note: "Camera sirf https ya localhost pe chalta hai. Na chale to phone ka apna camera khul jaayega — wo bhi theek hai." },
      { h: "Complaint ka safar" },
      {
        flow: [
          { t: "Aapne daali", tone: "start" },
          { t: "Open", s: "abhi kisi ne pakdi nahi", tone: "wait" },
          { t: "In progress", s: "work order ban gaya", via: "admin kaam kisi ko deta hai", tone: "wait" },
          { t: "Resolved", s: "kya kiya wo likha hua", via: "work order Done hua", tone: "ok" },
          { t: "Closed", s: "aapne confirm kiya", via: "aapki baari", tone: "ok" },
        ],
      },
      {
        note: "Admin aapki complaint seedha theek nahi karta — wo ek work order banata hai aur kaam kisi ko deta hai. Wo kaam Done hote hi aapki complaint apne aap Resolved ho jaati hai, aur unka note aapko dikh jaata hai.",
      },
      { h: "Kaun dekh sakta hai" },
      {
        table: {
          head: ["Kaun", "Kya dikhta hai"],
          rows: [
            ["Aap", "Apni complaints"],
            ["Aapka manager", "Apni team ki complaints (dekh sakte hain, badal nahi sakte)"],
            ["Admin", "Sabki complaints, aur status badal sakte hain"],
            ["Jo theek karta hai", "Complaint bilkul nahi — use sirf apna work order dikhta hai"],
          ],
        },
      },
      { note: "Jiska manager set nahi hai, uski complaint sirf admin ko dikhegi. Admin se bolo ki Setup me aapka manager set kar de." },
      { links: [{ to: "/complaints", label: "Complaints" }] },
    ],
  },

  
  {
    id: "work-orders",
    title: "Work orders — kaam ka parcha",
    blurb: "Complaint shikayat hai; work order wo kaam hai jo kisi ko diya gaya.",
    Icon: Wrench,
    who: "Admin, Asset manager, jo theek karta hai",
    audience: ["admin", "asset_manager", "technician", "manager"],
    permissions: ["workorders.work", "workorders.view_all", "workorders.manage", "complaints.assign"],
    blocks: [
      { p: "Do alag cheezein hain, aur yahi is page ki poori baat hai. Complaint employee ki awaaz hai. Work order technician ka kaam ka parcha hai." },
      {
        compare: {
          sides: [
            {
              h: "Complaint",
              sub: "Mera laptop kharab hai",
              items: ["Employee banata hai", "Employee hi band karta hai", "Problem aur photo isme hoti hai"],
            },
            {
              h: "Work order",
              sub: "Yeh laptop theek karo",
              items: ["Admin banata hai", "Jo kaam karta hai wo band karta hai", "Kharcha aur kya kiya isme likha jaata hai"],
            },
          ],
        },
      },
      {
        note: "Ek complaint ke zero, ek, ya kai work order ho sakte hain — pehli koshish fail hui to dusra parcha ban jaata hai. Aur ek work order bina complaint bhi ho sakta hai: time pe servicing, ya stock me pada kharab saamaan.",
      },
      { h: "Technician ko complaint nahi dikhti" },
      {
        p: "Jo cheez theek karta hai usko complaints ki list bilkul nahi dikhti. Use sirf apne work order dikhte hain. Problem ka pura description aur saari photo us work order ke andar hi aa jaati hain, to kaam karne me koi dikkat nahi — par kisi aur ki shikayat us tak nahi pahunchti.",
      },
      {
        table: {
          head: ["Kaun", "Complaints", "Work orders"],
          rows: [
            ["Employee", "Apni", "Nahi dikhte"],
            ["Manager", "Apni team ki", "Apni team ke — sirf padh sakta hai"],
            ["Jo theek karta hai", "Nahi (sirf apni khud ki daali hui)", "Sirf jo use diye gaye"],
            ["Asset manager", "Saari", "Saare, aur bana bhi sakta hai"],
            ["Admin", "Saari", "Saare, aur bana bhi sakta hai"],
          ],
        },
      },
      { h: "Work order ka safar" },
      {
        flow: [
          { t: "Admin banata hai", tone: "start" },
          { t: "Open", s: "mila hai, shuru nahi hua", tone: "wait" },
          { t: "In progress", s: "kaam chal raha hai", via: "Started it", tone: "wait" },
          { t: "Done", s: "kya kiya wo note", via: "Mark it done", tone: "ok" },
          { t: "Complaint Resolved", s: "apne aap", via: "note complaint pe", tone: "ok" },
        ],
      },
      { note: "On hold bhi hai — part ka wait ho ya saamaan service centre me pada ho. Usme kaam ruka hua dikhta hai, aur wapas In progress kar sakte ho." },
      { h: "Kaam nahi bana to" },
      {
        flow: [
          { t: "Cancelled", s: "part nahi mila, ya galat banda", tone: "wait" },
          { t: "Complaint wapas Open", s: "admin ke paas", via: "koi kaam chal nahi raha", tone: "wait" },
          { t: "Naya work order", s: "dusre bande ko", tone: "ok" },
        ],
      },
      {
        note: "Complaint Resolved tabhi hoti hai jab uske saare work order khatam ho jaayein aur kam se kam ek Done ho. Ek bhi khula pada hai to complaint In progress rahegi.",
      },
      { h: "Kaun theek karega" },
      { p: "Work order banate waqt admin do sawaal ka jawab deta hai. App warranty khud check kar leti hai, isliye galat option dikhta hi nahi." },
      {
        branch: {
          q: "Kaun theek karega?",
          paths: [
            { label: "Andar ka banda", steps: [{ t: "In-house", s: "apne hi office ka banda" }], note: "Wo login karta hai, kaam khud update karta hai." },
            {
              label: "Warranty bachi hui hai",
              steps: [{ t: "Brand ka service", s: "Dell, HP, Lenovo ka apna", tone: "ok" }],
              note: "Company ka paisa nahi lagta.",
            },
            {
              label: "Warranty khatam",
              steps: [{ t: "Authorised centre", s: "ya paas wali dukaan", tone: "wait" }],
              note: "Ab kharcha company ka — kitna laga wo likh dete hain.",
            },
          ],
        },
      },
      {
        note: "Bahar wale log app me login nahi karte. Unke work order ka status admin khud update karta rahega — timeline me saaf likha rehta hai ki admin ne unki taraf se kiya.",
      },
      { h: "Jo kaam kar raha hai, wo kya karta hai" },
      {
        steps: [
          "Work orders → apna parcha kholo.",
          "Problem padho aur photo dekho — sab wahin hai.",
          "Started it dabao jab kaam shuru karo.",
          "Part ka wait hai to Put on hold, aur baad me Back on it.",
          "Ho jaane pe Mark it done — aur likho ki kya kiya.",
          "Kharcha laga ho to wo bhi daal do.",
        ],
      },
      {
        note: '"Kya kiya" wala note sirf record ke liye nahi hai — wahi complaint ka jawab ban jaata hai, aur jisne shikayat ki thi usko wahi padhne milta hai. Isliye saaf likho.',
      },
      { h: "Repair contacts ki list" },
      { p: "Repair contacts page pe un sab ke naam aur phone number hain jo cheezein theek karte hain. Teen tarah ke:" },
      {
        table: {
          head: ["Kism", "Kab bulate hain"],
          rows: [
            ["Brand service", "Jab tak warranty hai — Dell, HP, Lenovo ka apna service"],
            ["Authorised centre", "Warranty khatam — approved service centre"],
            ["Local shop", "Warranty khatam — paas wali dukaan"],
          ],
        },
      },
      {
        note: "Ye list koi bhi sambhal sakta hai — admin ko hi karna zaroori nahi. Admin kisi office wale ko sirf itni permission de sakta hai ki wo phone number update karta rahe, baaki kuch na dekhe.",
      },
      { h: "Koi chala gaya to" },
      {
        p: "Jo banda kaam kar raha tha agar deactivate ho jaaye ya uska role badal jaaye, to uske chalu work order wapas admin ke paas aa jaate hain — parcha khatam nahi hota, bas uspe koi naam nahi rehta. Timeline me likha rehta hai ki aisa kyun hua, aur admin usko kisi aur ko de deta hai.",
      },
      {
        links: [
          { to: "/work-orders", label: "Work orders" },
          { to: "/repair-contacts", label: "Repair contacts" },
        ],
      },
    ],
  },

  
  {
    id: "bills",
    title: "Bills — bahar wale ka kharcha",
    blurb: "Jo banda theek karne aaya, usne kitna liya, aur humne kab diya.",
    Icon: ReceiptIndianRupee,
    who: "Accountant, Admin",
    audience: ["accountant"],
    permissions: ["bills.view", "bills.manage", "bills.approve"],
    blocks: [
      {
        p: "Bahar ka koi banda saamaan theek karta hai, aur apna invoice bhejta hai. Wo invoice unka kagaz hai. Hum uska hisaab yahan rakhte hain, unki copy lagate hain, admin se approve karwate hain, aur phir paisa dete hain.",
      },
      {
        note: "Apne ghar ka technician (in-house) ka koi bill nahi banta. Wo company ki salary pe hai — isliye system khud mana kar deta hai.",
      },
      { h: "Bill aur invoice me farak" },
      {
        compare: {
          sides: [
            {
              h: "Unka invoice",
              sub: "Service centre ka kagaz",
              items: ["Wo banate hain", "Unka number, unki date", "Uski copy hum upload karte hain", "Kanooni kagaz yahi hai"],
            },
            {
              h: "Hamara bill",
              sub: "Hamari entry",
              items: ["Accountant banata hai", "BILL-00001 jaisa number", "Admin approve karta hai", "Humne kab aur kaise diya, wo likha rehta hai"],
            },
          ],
        },
      },
      { h: "Poora chakkar" },
      {
        flow: [
          { t: "Kaam khatam", s: "work order Done", tone: "start" },
          { t: "Admin bhejta hai", s: "Send to accounts", via: "work order ke page se", tone: "wait" },
          { t: "Accountant ki queue", s: "Waiting to be billed", tone: "wait" },
          { t: "Draft bill", s: "line by line, unke invoice se", via: "Raise bill", tone: "wait" },
          { t: "Approval ka wait", s: "admin ke paas", via: "Send for approval", tone: "wait" },
          { t: "Approved", s: "ab paisa de sakte ho", via: "admin approve karta hai", tone: "ok" },
          { t: "Paid", s: "copy asset pe lag gayi", via: "Record payment", tone: "ok" },
        ],
      },
      {
        note: "Admin visit arrange hote hi accounts ko bata sakta hai — \"iss laptop pe banda aa raha hai\". Par billing queue me wo tab hi aata hai jab kaam sach me Done ho jaaye.",
      },
      { h: "Kaun kya kar sakta hai" },
      {
        table: {
          head: ["Kaam", "Accountant", "Admin"],
          rows: [
            ["Accounts ko bhejna", "Nahi", "Haan"],
            ["Bill banana aur badalna", "Haan", "Haan"],
            ["Invoice ki copy lagana", "Haan", "Haan"],
            ["Approve karna", "Nahi", "Haan"],
            ["Paisa dena (record karna)", "Haan", "Haan"],
          ],
        },
      },
      {
        note: "Accountant apna hi bill approve nahi kar sakta — ye jaan boojh kar aisa rakha hai. Admin chahe to approve karne ki permission kisi aur ko bhi de sakta hai, Setup → Permissions se.",
      },
      { h: "GST — kaunsa lagega" },
      {
        p: "Ye khud lag jaata hai, unke state aur hamare state ko dekh kar. Accountant chahe to badal sakta hai, aur jo badla wo history me likha jaata hai.",
      },
      {
        table: {
          head: ["Haalat", "Kya lagta hai"],
          rows: [
            ["Unka state wahi jo hamara", "CGST + SGST — aadha aadha"],
            ["Dusra state", "IGST — pura rate ek saath"],
            ["Unka GSTIN hai hi nahi", "Kuch nahi. Local dukaan aksar registered nahi hoti"],
          ],
        },
      },
      {
        note: "Jiska GSTIN nahi hai, uske bill pe GST zabardasti nahi lag sakta — system mana kar dega. Unka GSTIN aur state Repair contacts me bharo, tabhi sahi GST lagega.",
      },
      { h: "Warranty wala bill chhota hota hai" },
      {
        p: "Warranty me brand khud parts aur labour ka kharcha uthata hai. Isliye aksar sirf ek hi line banti hai — technician ke aane-jaane ka kharcha. Form khulte hi wo line pehle se bhari hui milti hai.",
      },
      { h: "Unke invoice ki copy" },
      {
        steps: [
          "Bill khol kar \"Attach their invoice\" dabao.",
          "PDF daal do, ya kagaz ka photo (JPG, PNG, HEIC). Ek baar me ek file, 4 MB tak, ek bill pe 5 tak.",
          "File ke saath aapka naam aur date apne aap lag jaate hain.",
          "Paisa dene ke baad copy hat nahi sakti — wahi to record hai.",
        ],
      },
      {
        note: "Copy us asset ke page pe bhi dikhti hai. Wahan ek hi jagah par ye bhi dikh jaata hai ki us ek machine pe ab tak kitna kharcha ho chuka hai — kab nayi lena sasta pad jaayega, wo yahin se samajh aata hai.",
      },
      { h: "Bill ka print" },
      {
        p: "Bill ke upar \"Print\" ka button hai. Usse ek saaf kagaz nikalta hai: upar hamari company ka naam, GSTIN aur pata; neeche kisko kitna diya, kis line pe kitna GST, total shabdon me, aur kisne banaya, kisne approve kiya, paisa kab gaya.",
      },
      {
        note: "Ye kagaz hamara apna record hai — \"Payment voucher\". Tax invoice ye nahi hai: tax invoice unka kagaz hai, jo humne upload kiya. ITC bhi unke invoice pe milta hai, iss print pe nahi.",
      },
      {
        note: "Print ke upar jo naam, GSTIN, state aur pata chhapta hai wo COMPANY_NAME, COMPANY_GSTIN, COMPANY_STATE aur COMPANY_ADDRESS se aata hai. Jab tak GSTIN nahi bhara, print pe \"GSTIN not set\" likha aayega — wo GST certificate dekh kar hi bharna hai.",
      },
      { h: "Product pe GST" },
      {
        p: "Har product ke saath uska HSN code aur GST rate rakha hua hai. Rate code me nahi, data me hai — isliye kal ko government rate badle to sirf edit karna hai, developer ki zaroorat nahi.",
      },
      {
        table: {
          head: ["Cheez", "HSN / SAC", "GST"],
          rows: [
            ["Laptop, desktop", "8471", "18%"],
            ["Monitor", "8528", "18%"],
            ["Mobile", "8517", "18%"],
            ["Keyboard, mouse, parts", "8473", "18%"],
            ["Headset", "8518", "18%"],
            ["Software", "997331", "18%"],
            ["Repair ka kaam", "998713", "18%"],
          ],
        },
      },
      {
        note: "Bill ki line pe rate uss waqt ka copy ho jaata hai. Isliye agle saal rate badla, to purana paid bill waise ka waisa hi rehta hai — total apne aap nahi badalta.",
      },
      {
        links: [
          { to: "/bills", label: "Bills" },
          { to: "/repair-contacts", label: "Repair contacts" },
        ],
      },
    ],
  },

  
  {
    id: "notifications",
    title: "Notifications aur counts",
    blurb: "Bell, aur menu ke aage wale chhote numbers.",
    Icon: Bell,
    who: "Sabke liye",
    audience: ["common"],
    blocks: [
      { h: "Bell" },
      {
        p: "Upar right me bell hai. Jab aapka koi kaam aata hai to wahan number aa jaata hai. Click karo, list khulti hai, kisi line pe click karne se wahi cheez khul jaati hai.",
      },
      {
        table: {
          head: ["Kya hua", "Kisko pata chalta hai"],
          rows: [
            ["Nayi request aayi", "Admin ko"],
            ["Request manager ko bheji", "Us manager ko"],
            ["Stock mangwaya gaya", "Asset manager ko"],
            ["Request poori ya reject hui", "Jisne maangi thi"],
            ["Nayi complaint aayi", "Admin aur uske manager ko"],
            ["Complaint repair pe gayi ya theek hui", "Jisne complaint ki thi"],
          ],
        },
      },
      { note: "Jo kaam aap khud karte ho, uski notification aapko nahi aati." },
      { h: "Admin: sabko ek saath kuch batana" },
      {
        p: 'Bell kholo, neeche "Send an announcement" dabao. Title likho, chaho to thodi detail, aur bhej do — wo sabke bell me pahunch jaata hai. Jise aap bhej rahe ho wo list me aapko khud nahi dikhega.',
      },
      {
        note: 'Ye sirf unke paas hota hai jinke paas "Send an announcement" ki permission ho. Bhejne se pehle ek baar confirm poochha jaata hai, kyunki ye sabko jaata hai.',
      },
      { h: "Menu ke numbers — do alag matlab" },
      {
        compare: {
          sides: [
            {
              h: "Nayi khabar",
              sub: "Complaints (3), Requests (2)",
              items: ["Jo aapne abhi dekha nahi", "Cheez kholte hi number gir jaata hai", "Bell me 'Mark all read' se bhi saaf"],
            },
            {
              h: "Aap pe atka kaam",
              sub: "Approvals (5), To review (2), Inventory (7)",
              items: ["Sirf dekhne se nahi girta", "Kaam karne pe hi girta hai", "Jaise manager chun diya, ya stock de diya"],
            },
          ],
        },
      },
    ],
  },

  
  {
    id: "users",
    title: "Log aur unki permissions",
    blurb: "Account banana, role dena, aur ek bande ko extra access dena.",
    Icon: UsersRound,
    who: "Admin",
    audience: ["admin"],
    permissions: ["users.manage", "permissions.manage"],
    blocks: [
      { h: "Naya banda jodna" },
      {
        steps: [
          "Setup → Add user.",
          "Naam, email aur ek pehla password daalo (wo baad me khud badal lega).",
          "Role chuno, aur kiske under rahega (Reports to) wo bhi.",
          "Add user dabao. Password usko khud bhej do.",
        ],
      },
      { note: "56 log ho gaye? Upar role wale box pe click karke filter kar lo, ya search box me naam/email daal do." },
      { h: "Role ek shuruaat hai, deewar nahi" },
      {
        p: "Role se har bande ko ek default set milta hai. Uske upar aap kisi ek bande ko extra access de sakte ho — ya uska koi access cheen bhi sakte ho — bina baaki kisi ko chhede.",
      },
      {
        sum: {
          rows: [
            { t: "Role ka default", s: "jaise Employee ko jo milta hai" },
            { sign: "+", t: "Jo aapne extra diya", s: "us ek bande ko" },
            { sign: "−", t: "Jo aapne hata diya", s: "us ek bande se" },
          ],
          result: "Wo banda kya-kya kar sakta hai",
        },
      },
      { h: "Kis cheez ka dhyan rakhein" },
      {
        table: {
          head: ["Permission", "Soch ke dena"],
          rows: [
            ["Scan, labels, inventory dekhna", "Aaram se de sakte ho"],
            ["Prices dekhna, stock add karna", "Soch ke"],
            ["Asset dena-lena, requests approve karna", "Sirf bharose wale ko"],
            ["Users manage karna", "Sirf bharose wale ko"],
          ],
        },
      },
      { note: "Admin ke paas hamesha sab kuch rehta hai. Koi apni khud ki permissions nahi badal sakta. Har badlaav record hota hai — kisne, kab, kya kiya." },
      { h: "Banda chhod kar jaaye to" },
      {
        p: "Setup me Deactivate dabao. Wo turant logout ho jaata hai, uska saara saamaan stock me wapas aa jaata hai, aur agar wo manager tha to uski team aur uski pending requests admin ke paas aa jaati hain.",
      },
      { links: [{ to: "/setup", label: "Setup" }] },
    ],
  },

  
  {
    id: "account",
    title: "Apna account",
    blurb: "Login, ek se zyada account, aur profile.",
    Icon: ScanQrCode,
    who: "Sabke liye",
    audience: ["common"],
    blocks: [
      { h: "Login" },
      { p: "Email aur password se, ya Google / Microsoft / Zoho se. Agar admin ne aapka account band kar diya hai to login nahi hoga." },
      { h: "Ek se zyada account" },
      { p: "Agar aapke paas do login hain (jaise admin bhi aur employee bhi), to dono ek saath chalu rakh sakte ho." },
      {
        flow: [
          { t: "Apne naam pe click", s: "sidebar me, sabse neeche", tone: "start" },
          { t: "List khulti hai", s: "jo account sign in hain" },
          { t: "Jis pe jaana hai uspe click" },
          { t: "Switch ho gaya", s: "password dobara nahi poochha", tone: "ok" },
        ],
      },
      { note: "Switch karne pe password dobara nahi poochha jaata. Sign out karne pe is device ke saare account sign out ho jaate hain." },
    ],
  },
];

export const topicById = (id) => TOPICS.find((t) => t.id === id);


export function topicsForUser(user) {
  if (!user) return [];
  if (user.role === "admin") return TOPICS;

  const own = user.role === "manager" ? ["common", "employee", "manager"] : ["common", user.role];
  return TOPICS.filter((topic) => topic.audience?.some((audience) => own.includes(audience)) || topic.permissions?.some((permission) => can(user, permission)));
}

export function topicVisibleToUser(topic, user) {
  if (!topic || !user) return false;
  if (user.role === "admin") return true;
  const own = user.role === "manager" ? ["common", "employee", "manager"] : ["common", user.role];
  return topic.audience?.some((audience) => own.includes(audience)) || topic.permissions?.some((permission) => can(user, permission)) || false;
}
