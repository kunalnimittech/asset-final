import { PERMISSIONS } from "../../constants/permissions.js";
import { DIAGRAMS } from "./diagrams.js";








const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const arrayOf = (name) => ({ type: "array", items: ref(name) });


const op = ({ tag, summary, who, description, params = [], body, returns, codes = {} }) => ({
  tags: [tag],
  summary,
  description: `${description}\n\n**Who can call it:** ${who}`,
  ...(params.length && { parameters: params }),
  ...(body && { requestBody: { required: true, content: { "application/json": { schema: body } } } }),
  responses: {
    200: { description: "Done", ...(returns && { content: { "application/json": { schema: returns } } }) },
    401: { description: "Not signed in" },
    403: { description: "Signed in, but not allowed to do this" },
    ...codes,
  },
});

const pathParam = (name, what, type = "string") => ({ name, in: "path", required: true, schema: { type }, description: what });
const id = pathParam("id", "The record's id");



const schemas = {
  Error: {
    type: "object",
    description: "Every failure comes back in this shape.",
    properties: {
      error: {
        type: "object",
        properties: {
          message: { type: "string", example: "Give a reason (3 to 500 characters)" },
          details: { type: "array", items: { type: "string" }, description: "Each thing that was wrong, when there is more than one" },
        },
      },
    },
  },
  Person: {
    type: "object",
    description: "Just enough of a person to show their name and face.",
    properties: { id: { type: "string" }, name: { type: "string" }, email: { type: "string" }, image: { type: "string", nullable: true } },
  },
  User: {
    type: "object",
    properties: {
      id: { type: "string" },
      name: { type: "string" },
      email: { type: "string" },
      role: { type: "string", enum: ["admin", "employee", "manager", "asset_manager", "procurer", "technician", "vendor"] },
      status: { type: "string", enum: ["Active", "Inactive"], description: "An inactive person cannot sign in." },
      reportingToId: { type: "string", nullable: true, description: "Their manager." },
      permissions: { type: "array", items: { type: "string" }, description: "Only on /users/me: everything this person may do." },
    },
  },
  Request: {
    type: "object",
    description: "Someone asking for one or more products.",
    properties: {
      id: { type: "integer" },
      requestNo: { type: "string", example: "REQ-00012" },
      status: { type: "string", enum: ["Submitted", "In review", "Awaiting stock", "Fulfilled", "Rejected"] },
      stage: { type: "string", description: "Whose desk it is on, in words: With admin, With manager…" },
      requestedBy: ref("Person"),
      reportingTo: { ...ref("Person"), nullable: true, description: "The manager reviewing it. Empty means the admin has it." },
      summary: { type: "string", description: "What was asked for, in one line." },
      itemCount: { type: "integer" },
      total: { type: "number", description: "Left out for people who may not see prices." },
    },
  },
  Asset: {
    type: "object",
    description: "One physical thing: a laptop, a monitor, a phone.",
    properties: {
      id: { type: "integer" },
      assetNo: { type: "string", example: "AST-00042" },
      barcode: { type: "string", description: "What the QR label says, e.g. NT-7QF2KMX9AB." },
      serialNumber: { type: "string", nullable: true },
      status: { type: "string", enum: ["In stock", "Assigned", "In repair", "Retired"] },
      assignedTo: { ...ref("Person"), nullable: true },
      warrantyTill: { type: "string", format: "date-time", nullable: true },
    },
  },
  Complaint: {
    type: "object",
    description: "A problem someone reported with their laptop or software.",
    properties: {
      id: { type: "integer" },
      complaintNo: { type: "string", example: "CMP-00007" },
      kind: { type: "string", enum: ["HARDWARE", "SOFTWARE"] },
      title: { type: "string" },
      description: { type: "string" },
      priority: { type: "string", enum: ["Low", "Medium", "High"] },
      status: { type: "string", enum: ["Open", "In progress", "Resolved", "Closed"] },
      itemLabel: { type: "string", description: "What it is about, as it read at the time." },
      raisedBy: ref("Person"),
      workOrders: { type: "array", description: "The jobs raised off it, newest first. Who fixes it lives there, not here.", items: ref("WorkOrder") },
      warranty: {
        type: "object",
        nullable: true,
        description: "Read off the asset, so the repair choice can be checked.",
        properties: { till: { type: "string", format: "date-time", nullable: true }, under: { type: "boolean" }, brand: { type: "string", nullable: true } },
      },
      can: { type: "object", description: "What the person asking may do here. The server checks again on every action.", additionalProperties: { type: "boolean" } },
    },
  },
  WorkOrder: {
    type: "object",
    description:
      "The job, as opposed to the complaint. A complaint is what somebody reported; a work order is what somebody was told to do about it. " +
      "Splitting them is what lets a technician see their own work without seeing anybody's complaint.",
    properties: {
      id: { type: "integer" },
      workOrderNo: { type: "string", example: "WO-00007" },
      kind: { type: "string", enum: ["repair", "maintenance"], description: "repair = something is broken; maintenance = servicing that is due." },
      title: { type: "string" },
      details: { type: "string", nullable: true, description: "What whoever raised it wants done." },
      itemLabel: { type: "string", description: "What it is about, as it read at the time." },
      priority: { type: "string", enum: ["Low", "Medium", "High"] },
      status: { type: "string", enum: ["Open", "In progress", "On hold", "Done", "Cancelled"] },
      route: {
        type: "string",
        enum: ["internal", "warranty", "official", "unofficial"],
        description: "internal = one of our own users, who signs in and updates it. The rest are repair contacts, who cannot sign in.",
      },
      assignee: { ...ref("Person"), nullable: true, description: "The in-house person doing it (internal route)." },
      repairContact: { ...ref("RepairContact"), nullable: true, description: "The outside contact doing it (every other route)." },
      complaint: { type: "object", nullable: true, description: "The complaint it came from, with its description and photos. Null for a job raised on its own." },
      dueOn: { type: "string", format: "date-time", nullable: true },
      workNote: { type: "string", nullable: true, description: "What was actually done. Copied onto the complaint as its answer." },
      cost: { type: "number", nullable: true, description: "What it cost, in INR." },
      can: { type: "object", description: "What the person asking may do here. The server checks again on every action.", additionalProperties: { type: "boolean" } },
    },
  },
  RepairContact: {
    type: "object",
    description: "Someone outside the company who repairs things. They cannot sign in — this is a phone book.",
    properties: {
      id: { type: "integer" },
      name: { type: "string" },
      kind: {
        type: "string",
        enum: ["company", "official", "unofficial"],
        description: "company = the brand's own service (used while in warranty); official = an authorised centre; unofficial = a local shop.",
      },
      brand: { type: "string", nullable: true, description: "Which make a brand service looks after." },
      company: { type: "string", nullable: true },
      phone: { type: "string" },
      state: { type: "string", nullable: true, description: "Which state they bill from. This is what decides CGST + SGST from IGST." },
      gstin: { type: "string", nullable: true, description: "Their GST number. Without one, a bill from them carries no GST at all." },
      status: { type: "string", enum: ["Active", "Inactive"] },
      jobs: { type: "integer", description: "How many work orders have been sent their way." },
    },
  },
  Notification: {
    type: "object",
    properties: {
      id: { type: "integer" },
      kind: { type: "string", enum: ["request", "complaint", "notice", "work_order"] },
      title: { type: "string" },
      body: { type: "string", nullable: true },
      link: { type: "string", description: "The page it opens, e.g. /complaints/7" },
      readAt: { type: "string", format: "date-time", nullable: true },
    },
  },
  Counts: {
    type: "object",
    description: "The small number beside each menu item.",
    properties: {
      approvals: { type: "integer", description: "Requests sitting with the admin." },
      review: { type: "integer", description: "Requests sent to this manager." },
      inventory: { type: "integer", description: "Lines waiting for stock." },
      complaints: { type: "integer", description: "Complaint news not opened yet." },
      requests: { type: "integer", description: "Request news not opened yet." },
      "work-orders": { type: "integer", description: "Jobs still live: every one of them, or just this person's." },
    },
  },
  Permission: {
    type: "object",
    properties: {
      key: { type: "string", example: "complaints.manage" },
      group: { type: "string" },
      label: { type: "string" },
      hint: { type: "string" },
      risk: { type: "string", enum: ["low", "medium", "high"], description: "How carefully to hand it out." },
    },
  },
  BillLine: {
    type: "object",
    description: "One charge on a bill. Its GST rate is copied in when the line is written, never read live off the product, so a rate change can never move a bill that is already paid.",
    properties: {
      id: { type: "integer" },
      kind: { type: "string", enum: ["visit", "labour", "parts", "transport", "other"] },
      kindLabel: { type: "string", example: "Visit / conveyance" },
      description: { type: "string" },
      hsnSac: { type: "string", nullable: true, description: "Goods take an HSN code, services a SAC. Repair of computers is 998713." },
      quantity: { type: "number" },
      rate: { type: "number", description: "Per unit, in rupees." },
      amount: { type: "number", description: "quantity x rate, before tax." },
      gstRate: { type: "number", example: 18, description: "Per cent, as it stood when the line was written." },
      taxAmount: { type: "number" },
    },
  },
  BillAttachment: {
    type: "object",
    description: "Their invoice, as they gave it to us: a PDF, or a photo of the paper one. Who uploaded it travels with the file.",
    properties: {
      id: { type: "integer" },
      url: { type: "string" },
      fileType: { type: "string", enum: ["document", "image"] },
      mimeType: { type: "string" },
      name: { type: "string", description: "The file name they sent it under." },
      size: { type: "integer", description: "Bytes." },
      uploadedBy: ref("Person"),
      createdAt: { type: "string", format: "date-time" },
    },
  },
  Bill: {
    type: "object",
    description:
      "What a repair contact charged us for one job, and what we paid.\n\n" +
      "Their invoice is the legal document; this is our record of it. The party's name, GSTIN, state and address are copied in when the bill is raised, so editing a repair contact next year never rewrites a bill we already paid.\n\n" +
      "An **internal** work order never has one: our own people are on salary.",
    properties: {
      id: { type: "integer" },
      billNo: { type: "string", example: "BILL-00001" },
      status: { type: "string", enum: ["Draft", "Awaiting approval", "Approved", "Rejected", "Paid", "Cancelled"] },
      route: { type: "string", enum: ["warranty", "official", "unofficial"] },
      taxMode: {
        type: "string",
        enum: ["intra", "inter", "none"],
        description: "intra = same state as us, so CGST + SGST; inter = another state, so IGST; none = they have no GSTIN, so no tax at all.",
      },
      taxModeLabel: { type: "string", example: "CGST + SGST (same state)" },
      partyName: { type: "string" },
      partyKind: { type: "string", enum: ["company", "official", "unofficial"] },
      partyGstin: { type: "string", nullable: true },
      partyState: { type: "string", nullable: true },
      vendorInvoiceNo: { type: "string", nullable: true, description: "The number on THEIR invoice." },
      vendorInvoiceDate: { type: "string", format: "date", nullable: true },
      subTotal: { type: "number" },
      cgst: { type: "number" },
      sgst: { type: "number" },
      igst: { type: "number" },
      grandTotal: { type: "number" },
      notes: { type: "string", nullable: true },
      rejectReason: { type: "string", nullable: true, description: "Why whoever approves sent it back." },
      raisedBy: ref("Person"),
      approvedBy: ref("Person"),
      approvedAt: { type: "string", format: "date-time", nullable: true },
      paidOn: { type: "string", format: "date", nullable: true },
      paymentMode: { type: "string", nullable: true, enum: ["Bank transfer", "UPI", "Cheque", "Cash", "Card"] },
      paymentRef: { type: "string", nullable: true, description: "NEFT or UTR number, cheque number." },
      lines: arrayOf("BillLine"),
      attachments: arrayOf("BillAttachment"),
      billedTo: {
        type: "object",
        description: "Us, as the bill names us. Comes from COMPANY_NAME, COMPANY_GSTIN and COMPANY_STATE on the server.",
        properties: { name: { type: "string" }, gstin: { type: "string", nullable: true }, state: { type: "string", nullable: true } },
      },
      can: { type: "object", description: "What the person asking may do with it, so the app doesn't have to work it out twice." },
    },
  },
};





schemas.Vendor = {
  type: "object",
  description: "Somebody we buy from. Kept apart from a repair contact, who is somebody we call when a thing breaks — though `repairContactId` links the two where one firm does both.",
  properties: {
    id: { type: "integer" },
    vendorNo: { type: "string", example: "V-0001" },
    name: { type: "string" },
    company: { type: "string", nullable: true },
    phone: { type: "string" },
    state: { type: "string", nullable: true, description: "Decides CGST+SGST against IGST on their orders." },
    gstin: { type: "string", nullable: true, description: "No GSTIN means their orders carry no GST, and it cannot be forced on." },
    supplies: { type: "string", enum: ["hardware", "software", "both"] },
    paymentTerms: { type: "string", example: "30 days" },
    leadTimeDays: { type: "integer", description: "Used to suggest an expected date on a new order." },
    warrantyMonths: { type: "integer", description: "Stamped onto every asset received from them." },
    portalEnabled: { type: "boolean", description: "Whether they sign in and fill their own dispatches." },
    status: { type: "string", enum: ["Active", "Inactive"] },
  },
};

schemas.Budget = {
  type: "object",
  description: "A pot of money an order is approved against. What has been used is counted from the orders themselves, never stored, so it cannot drift.",
  properties: {
    id: { type: "integer" },
    name: { type: "string", example: "FY 2026-27 — IT hardware" },
    fyLabel: { type: "string", example: "2026-27" },
    periodFrom: { type: "string", format: "date-time" },
    periodTo: { type: "string", format: "date-time" },
    allocated: { type: "number" },
    committed: { type: "number", description: "Approved orders that have not finished yet." },
    spent: { type: "number", description: "Closed orders." },
    left: { type: "number", description: "Allocated less committed and spent. Goes negative when an admin approves over budget." },
    overspent: { type: "boolean" },
  },
};

schemas.BuyListRow = {
  type: "object",
  description: "One product worth buying, with every reason it is on the list gathered under it.",
  properties: {
    product: { type: "object" },
    fromRequests: { type: "integer", description: "Still needed by request lines a manager forwarded." },
    fromReorder: { type: "integer", description: "Suggested because stock fell below the product's reorder level." },
    available: { type: "integer" },
    onOrder: { type: "integer", description: "Already on a live purchase order." },
    suggested: { type: "integer" },
    demands: { type: "array", items: { type: "object" }, description: "Which request lines, for whom, and whether an order already covers them." },
  },
};

schemas.PurchaseOrder = {
  type: "object",
  description:
    "One order to one vendor.\n\n" +
    "Draft → Awaiting approval → Approved → With vendor → Accepted → Dispatched → Partly received → Received → Closed, " +
    "with Rejected, Cancelled and Short closed as the ways out.",
  properties: {
    id: { type: "integer" },
    poNo: { type: "string", example: "PO-2627-0001" },
    status: { type: "string" },
    taxMode: { type: "string", enum: ["intra", "inter", "none"] },
    subTotal: { type: "number" },
    grandTotal: { type: "number" },
    expectedDate: { type: "string", format: "date-time", nullable: true },
    deliverTo: { type: "string", nullable: true },
    overBudgetReason: { type: "string", nullable: true, description: "Set when an admin knowingly approved past what the budget had left." },
    vendor: ref("Vendor"),
    budget: ref("Budget"),
    lines: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "integer" },
          quantity: { type: "integer" },
          rate: { type: "number" },
          qtyReceived: { type: "integer" },
          qtyRejected: { type: "integer" },
          due: { type: "integer" },
          demands: { type: "array", items: { type: "object" }, description: "The request lines this line is buying for." },
        },
      },
    },
    deliveries: { type: "array", items: ref("Delivery") },
    grns: { type: "array", items: { type: "object" } },
    can: { type: "object", description: "What the caller may do to this order right now." },
  },
};

schemas.Delivery = {
  type: "object",
  description: "One dispatch against an order. The vendor fills it on the portal, or the asset manager fills it for a vendor who isn't on the portal — `onBehalf` says which.",
  properties: {
    id: { type: "integer" },
    challanNo: { type: "string", nullable: true },
    invoiceNo: { type: "string", nullable: true },
    transporter: { type: "string", nullable: true },
    vehicleNo: { type: "string", nullable: true, description: "The truck number." },
    lrNo: { type: "string", nullable: true },
    boxes: { type: "integer", nullable: true },
    dispatchedOn: { type: "string", format: "date-time", nullable: true },
    expectedOn: { type: "string", format: "date-time", nullable: true },
    status: { type: "string", enum: ["Dispatched", "Partly received", "Received", "Cancelled"] },
    onBehalf: { type: "boolean" },
    filledBy: ref("Person"),
  },
};

schemas.GoodsReceipt = {
  type: "object",
  description: "What was actually counted at the gate. Accepted units become stock; rejected ones never enter stock and never become payable.",
  properties: {
    grnNo: { type: "string", example: "GRN-2627-0001" },
    created: { type: "integer", description: "Assets created." },
    seats: { type: "integer", description: "Licence seats created." },
    due: { type: "integer", description: "Still owed on the order." },
    status: { type: "string", enum: ["Partly received", "Received"] },
  },
};

const paths = {
  "/health": {
    get: {
      tags: ["Health"],
      summary: "Is the server up?",
      description: "Says whether the database and Redis can be reached. The only route that needs no sign-in.",
      responses: { 200: { description: "Alive" } },
    },
  },

  
  "/users/me": {
    get: op({
      tag: "Users",
      summary: "Who am I?",
      who: "anyone signed in.",
      description: "The signed-in person, with `permissions`: the full list of what they may do. The app reads this to build the menu.",
      returns: ref("User"),
    }),
  },
  "/users": {
    get: op({ tag: "Users", summary: "Everyone", who: "`users.manage` or `permissions.manage`.", description: "Every account, for Setup → Users.", returns: arrayOf("User") }),
    post: op({
      tag: "Users",
      summary: "Add a person",
      who: "`users.manage`. Making somebody an admin also needs `permissions.manage`.",
      description: "Creates a sign-in with an email and a first password they can change later.",
      body: {
        type: "object",
        required: ["name", "email", "password"],
        properties: {
          name: { type: "string" },
          email: { type: "string" },
          password: { type: "string", minLength: 8 },
          role: { type: "string" },
          reportingToId: { type: "string", nullable: true, description: "Must be an active manager." },
        },
      },
      returns: ref("User"),
      codes: { 409: { description: "That email is already in use" } },
    }),
  },
  "/users/{id}": {
    get: op({ tag: "Users", summary: "One person", who: "`users.manage` or `permissions.manage`.", description: "One account.", params: [id], returns: ref("User") }),
    patch: op({
      tag: "Users",
      summary: "Change a person",
      who: "`users.manage`. Touching an admin also needs `permissions.manage`.",
      description:
        "Change their name, email, role, manager or status.\n\n" +
        "Two things happen on their own:\n" +
        "- **Switching someone off** returns every asset they hold to stock and revokes their software seats. The history stays, so the register still shows they had it. Switching them back on returns whatever is still sitting in stock.\n" +
        "- **A manager stepping down** (demoted or switched off) hands their team and their open requests to the admin, so nothing is left without a reviewer.",
      params: [id],
      body: {
        type: "object",
        properties: {
          name: { type: "string" },
          email: { type: "string" },
          role: { type: "string" },
          status: { type: "string", enum: ["Active", "Inactive"] },
          reportingToId: { type: "string", nullable: true },
        },
      },
      returns: ref("User"),
    }),
    delete: op({
      tag: "Users",
      summary: "Delete a person",
      who: "`users.manage`.",
      description:
        "Only for an account made by mistake: it is refused the moment anything is on record — a request, a complaint, " +
        "an asset in their hands, a licence seat, a work order either way, a request sent to them to review, somebody reporting " +
        "to them, or a handover. The answer lists what was found. Switch them off instead and all of it is dealt with properly.",
      params: [id],
      codes: { 204: { description: "Deleted" }, 409: { description: "They have records; switch them off instead" } },
    }),
  },
  "/roles": { get: op({ tag: "Users", summary: "The role list", who: "anyone signed in.", description: "The seven roles and their display names." }) },

  
  "/permissions": {
    get: op({
      tag: "Permissions",
      summary: "Every permission, and each role's defaults",
      who: "`permissions.manage`.",
      description: "What the Setup screen draws its checkboxes from.",
      returns: {
        type: "object",
        properties: { permissions: arrayOf("Permission"), roles: { type: "object", additionalProperties: { type: "array", items: { type: "string" } } } },
      },
    }),
  },
  "/permissions/users/{id}": {
    get: op({
      tag: "Permissions",
      summary: "One person's permissions",
      who: "`permissions.manage`.",
      description: "What they have, where each one comes from (their role, or given/taken for them), and the recent changes.",
      params: [id],
    }),
    delete: op({ tag: "Permissions", summary: "Back to their role", who: "`permissions.manage`.", description: "Removes every change made for this one person.", params: [id] }),
  },
  "/permissions/users/{id}/{key}": {
    put: op({
      tag: "Permissions",
      summary: "Turn one permission on or off",
      who: "`permissions.manage`. Nobody can change their own.",
      description:
        "On means they get it even if their role doesn't; off means they lose it even if their role does. Matching their role again simply clears the change.\n\n" +
        "Admins always have everything, so they cannot be changed, and `permissions.manage` itself is never given to one person.",
      params: [id, pathParam("key", "The permission, e.g. complaints.manage")],
      body: { type: "object", required: ["on"], properties: { on: { type: "boolean" }, until: { type: "string", format: "date", nullable: true, description: "Optional end date." } } },
    }),
  },

  
  "/products": {
    get: op({ tag: "Catalog", summary: "The product catalog", who: "anyone signed in. Prices are removed for people without `prices.view`.", description: "Everything that can be asked for." }),
  },

  "/products/{id}/reorder": {
    patch: op({
      tag: "Catalog",
      summary: "Set how much of a product to keep",
      who: "`inventory.reorder`.",
      description:
        "`reorderLevel` is the number to keep on the shelf; `reorderQty` is how many to buy at a time. " +
        "Anything below the level turns up on the buy list on its own, so this is the one number that makes restocking automatic. Zero switches it off.",
      params: [id],
      body: {
        type: "object",
        properties: {
          reorderLevel: { type: "integer", minimum: 0, maximum: 9999 },
          reorderQty: { type: "integer", minimum: 0, maximum: 9999 },
        },
      },
    }),
  },

  
  "/requests": {
    get: op({
      tag: "Requests",
      summary: "Requests",
      who: "anyone who can raise or handle them. People see all of them only with `requests.view_all`, `requests.route` or `requests.review`; everyone else sees their own.",
      description: "One row per request with what was asked for and where it has got to.",
      returns: arrayOf("Request"),
    }),
    post: op({
      tag: "Requests",
      summary: "Raise a request",
      who: "`requests.create`.",
      description:
        "Up to 20 products, up to 50 of each; software is one seat per person, so its quantity must be 1.\n\n" +
        "It goes to the admin first. A **manager's own** request skips that step, because nobody is above them: the admin reviews it directly.",
      body: {
        type: "object",
        required: ["items"],
        properties: {
          items: { type: "array", items: { type: "object", required: ["productId", "quantity"], properties: { productId: { type: "integer" }, quantity: { type: "integer" } } } },
          expectedDate: { type: "string", format: "date", nullable: true },
          remarks: { type: "string", nullable: true },
        },
      },
      codes: { 201: { description: "Raised" } },
    }),
  },
  "/requests/review": { get: op({ tag: "Requests", summary: "My review queue", who: "managers.", description: "The requests an admin sent to this manager.", returns: arrayOf("Request") }) },
  "/requests/stock-queue": {
    get: op({ tag: "Requests", summary: "What is waiting for stock", who: "`requests.restock` or `inventory.view`.", description: "Lines a manager could not fill, oldest first, with the note they left." }),
  },
  "/requests/{id}": {
    get: op({
      tag: "Requests",
      summary: "One request",
      who: "the person who raised it, the manager it was sent to, or anyone who may see all.",
      description: "The whole thing: lines, what is in stock for each, the timeline, and a `can` block saying what the person asking may do.",
      params: [id],
      returns: ref("Request"),
      codes: { 404: { description: "No such request — or not one you may see. Both answer the same way on purpose." } },
    }),
  },
  "/requests/{id}/route": {
    post: op({
      tag: "Requests",
      summary: "Send it to a manager",
      who: "`requests.route`.",
      description: "Hands the request to an active manager to review. A manager's own request cannot be routed; the admin handles it.",
      params: [id],
      body: { type: "object", required: ["managerId"], properties: { managerId: { type: "string" } } },
      codes: { 204: { description: "Sent" }, 409: { description: "Already closed, already with that manager, or raised by a manager" } },
    }),
  },
  "/requests/{id}/reject": {
    post: op({
      tag: "Requests",
      summary: "Turn it down",
      who: "the request's manager, or anyone with `requests.review`.",
      description: "Needs a reason. Only possible while nothing has been handed over yet.",
      params: [id],
      body: { type: "object", required: ["reason"], properties: { reason: { type: "string", minLength: 3, maxLength: 500 } } },
      codes: { 204: { description: "Turned down" }, 409: { description: "Something was already handed over" } },
    }),
  },
  "/requests/items/{itemId}/assign": {
    post: op({
      tag: "Requests",
      summary: "Hand over what is in stock",
      who: "the request's manager, anyone with `requests.review`, or the asset manager once stock has arrived.",
      description:
        "Hands over the exact units picked (`assetIds`), or as many as are free. Software gives one seat.\n\n" +
        "Two people cannot give away the same laptop: the rows are locked while they are taken.",
      params: [pathParam("itemId", "The request line", "integer")],
      body: { type: "object", properties: { assetIds: { type: "array", items: { type: "integer" }, description: "Hardware only: which shelf units to hand over." } } },
      codes: { 409: { description: "None in stock any more, or the line is already filled" } },
    }),
  },
  "/requests/items/{itemId}/ask-stock": {
    post: op({
      tag: "Requests",
      summary: "Ask the asset manager for it",
      who: "the request's manager, or anyone with `requests.review`.",
      description: "Marks the line as waiting for stock and leaves a note for whoever buys it.",
      params: [pathParam("itemId", "The request line", "integer")],
      body: { type: "object", required: ["note"], properties: { note: { type: "string", minLength: 3, maxLength: 500 } } },
      codes: { 204: { description: "Asked" } },
    }),
  },
  "/requests/items/{itemId}/restock": {
    post: op({
      tag: "Requests",
      summary: "The stock arrived",
      who: "`requests.restock`.",
      description: "Hardware: one serial number per item (blanks allowed). Software: the licence grows by the seats needed. Either way it goes straight to the person who asked.",
      params: [pathParam("itemId", "The request line", "integer")],
      body: { type: "object", properties: { serialNumbers: { type: "array", items: { type: "string" }, description: "Hardware only: one per item." } } },
      codes: { 204: { description: "Added and handed over" } },
    }),
  },

  
  "/assets/hardware": {
    get: op({
      tag: "Assets",
      summary: "Laptops and devices",
      who: "everyone signed in: their own, or all of them with `assets.view_all`, `assets.manage` or `assets.labels`.",
      description: "One row per physical item.",
      returns: arrayOf("Asset"),
    }),
  },
  "/assets/hardware/{id}": {
    patch: op({
      tag: "Assets",
      summary: "Hand it over, or take it back",
      who: "`assets.manage`.",
      description: "Send a person's id to hand it to them, or `null` to put it back in stock. Either way it is written into the asset's history.",
      params: [pathParam("id", "The asset", "integer")],
      body: { type: "object", properties: { assignedToId: { type: "string", nullable: true } } },
      returns: ref("Asset"),
    }),
  },
  "/assets/scan/{code}": {
    get: op({
      tag: "Assets",
      summary: "Scan a label",
      who: "`assets.scan`.",
      description: "Give what is printed on the QR label (`NT-…`) or the asset number (`AST-…`) and get everything about that item: who has it, its warranty, and its whole history.",
      params: [pathParam("code", "The barcode or asset number")],
      codes: { 404: { description: "Nothing with that code" } },
    }),
  },
  "/assets/people": {
    get: op({ tag: "Assets", summary: "Who can receive things", who: "`assets.manage`, `requests.route`, `users.manage`, `complaints.assign` or `workorders.manage`.", description: "Active people, names only.", returns: arrayOf("Person") }),
  },
  "/assets/given": { get: op({ tag: "Assets", summary: "What has been handed out", who: "managers (what they gave) and asset staff (everything).", description: "Returned items stay on the list, marked as returned." }) },
  "/assets/team": { get: op({ tag: "Assets", summary: "What my team holds", who: "managers.", description: "Everything the people reporting to them have right now." }) },
  "/assets/stock": { get: op({ tag: "Assets", summary: "Stock levels", who: "`inventory.view` or `assets.view_all`.", description: "Per product: free, in use, and still wanted by open requests." }) },
  "/assets/software/mine": { get: op({ tag: "Assets", summary: "My software seats", who: "anyone signed in.", description: "The licence seats this person holds." }) },
  "/assets/software/licenses": { get: op({ tag: "Assets", summary: "Licences", who: "`assets.view_all` or `assets.manage`.", description: "Every licence with its seats and who holds them." }) },
  "/assets/software/licenses/{id}/seats": {
    post: op({
      tag: "Assets",
      summary: "Give a seat",
      who: "`assets.manage`.",
      description: "One seat per person per licence.",
      params: [pathParam("id", "The licence", "integer")],
      body: { type: "object", required: ["userId"], properties: { userId: { type: "string" } } },
      codes: { 201: { description: "Given" }, 409: { description: "No free seats, or they already hold one" } },
    }),
  },
  "/assets/software/seats/{seatId}": {
    delete: op({
      tag: "Assets",
      summary: "Take a seat back",
      who: "`assets.manage`.",
      description: "The row stays, marked as taken back, so the history survives.",
      params: [pathParam("seatId", "The seat", "integer")],
      codes: { 204: { description: "Taken back" } },
    }),
  },

  
  "/complaints": {
    get: op({
      tag: "Complaints",
      summary: "Complaints",
      who: "everyone who may raise or handle them. All of them with `complaints.view_all`, `complaints.manage` or `complaints.assign`; a manager also sees their team's; everyone else their own.",
      description: "One row per reported problem.",
      returns: arrayOf("Complaint"),
    }),
    post: op({
      tag: "Complaints",
      summary: "Report a problem",
      who: "`complaints.create`.",
      description: "About one of your own laptops, one of your own software seats, or neither (`Other`, e.g. the office wifi).",
      body: {
        type: "object",
        required: ["kind", "title", "description"],
        properties: {
          kind: { type: "string", enum: ["HARDWARE", "SOFTWARE"] },
          title: { type: "string", minLength: 3, maxLength: 120 },
          description: { type: "string", minLength: 10, maxLength: 2000 },
          priority: { type: "string", enum: ["Low", "Medium", "High"] },
          assetId: { type: "integer", nullable: true, description: "Hardware: must be assigned to you." },
          licenseSeatId: { type: "integer", nullable: true, description: "Software: must be a seat you hold." },
          other: { type: "string", nullable: true, description: "When it is about neither." },
        },
      },
      codes: { 201: { description: "Raised" } },
    }),
  },
  "/complaints/my-items": { get: op({ tag: "Complaints", summary: "What I could complain about", who: "anyone who may raise one.", description: "The laptops and seats this person holds, for the form's picker." }) },
  "/complaints/{id}": {
    get: op({ tag: "Complaints", summary: "One complaint", who: "the person who raised it, their manager, or anyone who may see all.", description: "Everything: photos, timeline, warranty, and what the person asking may do.", params: [id], returns: ref("Complaint") }),
    patch: op({
      tag: "Complaints",
      summary: "Move it along",
      who: "`complaints.manage` changes status, priority and the note. The person who raised it may only close it once it is resolved, or reopen it.",
      description:
        "Marking it **Resolved** needs a note saying what was done. **Closed** is refused while a work order on it is still " +
        "live — a closed complaint is never reopened by a job finishing, so the work note would be lost. Cancel the job or wait " +
        "for it to be done.",
      params: [id],
      body: { type: "object", properties: { status: { type: "string", enum: ["Open", "In progress", "Resolved", "Closed"] }, priority: { type: "string" }, resolutionNote: { type: "string" } } },
      returns: ref("Complaint"),
    }),
  },
  "/complaints/{id}/attachments": {
    post: {
      tags: ["Complaints"],
      summary: "Add a photo or a video",
      description:
        "One file per call, as `multipart/form-data` in the field `file`. Up to 6 per complaint, 4 MB each (the host refuses anything bigger).\n\n" +
        "The file goes to ImageKit; only its link is kept here. If the upload succeeds but the database write fails, the file is deleted again so nothing is orphaned.\n\n" +
        "**Who can call it:** the person who raised it, or whoever handles complaints.",
      parameters: [id],
      requestBody: { required: true, content: { "multipart/form-data": { schema: { type: "object", properties: { file: { type: "string", format: "binary" } } } } } },
      responses: { 201: { description: "Added" }, 400: { description: "Not a photo or video, or too big" }, 503: { description: "ImageKit is not set up on this server" } },
    },
  },
  "/complaints/{id}/attachments/{attachmentId}": {
    delete: op({
      tag: "Complaints",
      summary: "Remove a photo",
      who: "whoever handles complaints, or the person who raised it while it is still open.",
      description: "Deletes it from ImageKit too.",
      params: [id, pathParam("attachmentId", "The photo or video", "integer")],
      codes: { 204: { description: "Removed" } },
    }),
  },

  
  "/team": {
    get: op({
      tag: "My team",
      summary: "The people who report to me",
      who: "managers. Nobody else has anyone reporting to them, so there is nothing for a permission to widen.",
      description:
        "One row per person, with the numbers that say whether they need attention: what they hold, how many of their complaints " +
        "and jobs are still live, and how many of their requests are sitting in this manager's own review queue. Nothing new is " +
        "recorded here — it gathers what the other modules already hold. No prices, the same as the Assets lists.",
      returns: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            email: { type: "string" },
            image: { type: "string", nullable: true },
            role: { type: "string" },
            status: { type: "string", enum: ["Active", "Inactive"] },
            since: { type: "string", format: "date-time", description: "When their account was made." },
            hardware: { type: "integer", description: "Laptops and devices with them now." },
            seats: { type: "integer", description: "Software seats they hold now." },
            openComplaints: { type: "integer", description: "Open or In progress." },
            liveJobs: { type: "integer", description: "Work orders on their complaints that are still running." },
            openRequests: { type: "integer", description: "Submitted, In review or Awaiting stock." },
            toReview: { type: "integer", description: "Of those, the ones waiting on this manager." },
          },
        },
      },
    }),
  },
  "/team/invitable": {
    get: op({
      tag: "My team",
      summary: "Who I may invite",
      who: "managers.",
      description:
        "Active people with no manager yet, in a role that reports to one — so no admins, no other managers and no vendors. " +
        "Anybody this manager has already asked and is still waiting on is left out, because the Send would only be refused.",
    }),
  },
  "/team/invites": {
    get: op({
      tag: "My team",
      summary: "What I have asked",
      who: "managers. Their own invitations only.",
      description: "Newest first, answered ones included, so a manager can see who said no as well as who hasn't answered.",
    }),
    post: op({
      tag: "My team",
      summary: "Invite somebody to my team",
      who: "managers.",
      description:
        "Asks somebody to join. **Nothing about them changes here** — their manager is written only when they accept, because " +
        "accepting moves where their own work goes: their requests come to this manager to review, and their complaints become " +
        "theirs to follow.\n\nOnly somebody with no manager yet can be asked. Pulling a person off another manager's team stays an " +
        "admin's job in Setup → Users. One unanswered invitation per manager per person, enforced by the database as well as here.",
      body: {
        type: "object",
        required: ["userId"],
        properties: { userId: { type: "string" }, note: { type: "string", maxLength: 300, description: "A line shown with the invitation." } },
      },
      codes: {
        201: { description: "Sent, and it is in their bell" },
        409: { description: "They already have a manager, their account is off, their role has no manager, or you have already asked them" },
      },
    }),
  },
  "/team/invites/mine": {
    get: op({
      tag: "My team",
      summary: "Invitations waiting on me",
      who: "anyone signed in. An invitation is answered by the person who was asked, who is usually an employee.",
      description: "Unanswered invitations addressed to the caller, from managers whose accounts are still active. Usually an empty list.",
    }),
  },
  "/team/invites/{id}/accept": {
    post: op({
      tag: "My team",
      summary: "Accept, and join the team",
      who: "only the person the invitation was sent to.",
      description:
        "Writes USER.reportingTo — the one place outside Setup → Users that does. Both sides are checked again first, because an " +
        "admin may have given them a manager while the invitation sat there and the manager's account may have been switched " +
        "off; either way the invitation is closed as **Lapsed** and the answer says why.\n\nThe manager is told they joined, and " +
        "the admins are told the org chart moved.",
      params: [pathParam("id", "The invitation", "integer")],
      codes: { 404: { description: "Not an invitation of yours" }, 409: { description: "Already answered, or it no longer applies" } },
    }),
  },
  "/team/invites/{id}/decline": {
    post: op({
      tag: "My team",
      summary: "Turn an invitation down",
      who: "only the person the invitation was sent to.",
      description: "Nothing about them changes. The manager is told, and may ask again later.",
      params: [pathParam("id", "The invitation", "integer")],
      codes: { 404: { description: "Not an invitation of yours" }, 409: { description: "Already answered" } },
    }),
  },
  "/team/invites/{id}": {
    delete: op({
      tag: "My team",
      summary: "Take an invitation back",
      who: "the manager who sent it, and only while it is unanswered.",
      description: "Marks it **Withdrawn**. The person is not pestered about it; the card simply stops being shown to them.",
      params: [pathParam("id", "The invitation", "integer")],
      codes: { 404: { description: "Not an invitation of yours" }, 409: { description: "It was already answered" } },
    }),
  },
  "/team/{id}": {
    get: op({
      tag: "My team",
      summary: "One person on my team",
      who: "the manager they report to. Anybody else is told the person is not on their team, not that they may not look.",
      description:
        "Everything they hold now, and every complaint, work order and request of theirs. Read only: the actions stay on the " +
        "complaint, the request and the job.\n\nA request opens only for the manager it was sent to, which is how requests have " +
        "always worked — so `requests[].reportingTo` says who it went to, and the page links only its own.",
      params: [pathParam("id", "The person")],
      returns: {
        type: "object",
        properties: {
          person: { $ref: "#/components/schemas/Person" },
          items: { type: "array", items: { type: "object" }, description: "Hardware and seats with them, newest first." },
          complaints: { type: "array", items: { type: "object" } },
          jobs: { type: "array", items: { type: "object" } },
          requests: { type: "array", items: { type: "object" } },
        },
      },
      codes: { 404: { description: "Not on your team" } },
    }),
  },

  
  "/activity": {
    get: op({
      tag: "Notifications",
      summary: "Your recent activity",
      who: "anyone signed in. It is always and only their own — no permission widens it.",
      description:
        "The dashboard feed: what they asked for, what they reported, the jobs handed to them, and the things handed over to them, newest first. " +
        "At most three of any one kind, so a batch of handovers on one day cannot push everything else off the list.\n\n" +
        "Each row carries a `link`, except an item with no label code, and asset rows for somebody without `assets.scan` — they would only be turned away at the door.",
      returns: {
        type: "array",
        items: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["request", "complaint", "work_order", "asset"] },
            title: { type: "string" },
            sub: { type: "string" },
            status: { type: "string" },
            at: { type: "string", format: "date-time" },
            link: { type: "string", nullable: true },
          },
        },
      },
    }),
  },

  
  "/work-orders": {
    get: op({
      tag: "Work orders",
      summary: "Work orders",
      who:
        "anyone signed in — the answer is scoped instead of refused. Every job with `workorders.manage` or `workorders.view_all`; " +
        "a manager also sees their team's, read only; everybody else sees only the jobs given to them.",
      description: "One row per job: who is fixing what, how far along it is, and what complaint it came from.",
      returns: arrayOf("WorkOrder"),
    }),
    post: op({
      tag: "Work orders",
      summary: "Raise a job",
      who: "`workorders.manage`. `complaints.assign` as well, but only off a complaint.",
      description:
        "Two shapes:\n" +
        "- **Off a complaint** — send `complaintId`. The item, the title and the priority come off the complaint, and an open complaint moves to **In progress**.\n" +
        "- **On its own** — send `assetId`, `licenseSeatId` or `other`, plus a `title`. For servicing that is due, or something found broken in stock.\n\n" +
        "Either way, say who does it:\n" +
        "- `internal` — somebody in-house, with `assigneeId`. They sign in and update it themselves\n" +
        "- `warranty` — the brand's own service. Only while the item really is in warranty\n" +
        "- `official` — an authorised service centre\n" +
        "- `unofficial` — a local repair shop\n\n" +
        "The last three take a `repairContactId`, and its kind has to match the route.",
      body: {
        type: "object",
        required: ["route"],
        properties: {
          complaintId: { type: "integer", nullable: true, description: "Off a complaint. Leave it out for a job nobody reported." },
          kind: { type: "string", enum: ["repair", "maintenance"] },
          title: { type: "string", minLength: 3, maxLength: 120, description: "Required on a job with no complaint." },
          details: { type: "string", maxLength: 2000 },
          priority: { type: "string", enum: ["Low", "Medium", "High"] },
          route: { type: "string", enum: ["internal", "warranty", "official", "unofficial"] },
          assigneeId: { type: "string", description: "internal route: an active user." },
          repairContactId: { type: "integer", description: "Every other route: a contact of the matching kind." },
          assetId: { type: "integer", nullable: true },
          licenseSeatId: { type: "integer", nullable: true },
          other: { type: "string", nullable: true, description: "When it is about neither (2 to 80 characters)." },
          dueOn: { type: "string", format: "date", nullable: true },
        },
      },
      codes: { 201: { description: "Raised" } },
    }),
  },
  "/work-orders/{id}": {
    get: op({
      tag: "Work orders",
      summary: "One job",
      who: "whoever it was given to, anyone who may see all, or a manager whose team the complaint came from. Anybody else gets a 404, not a 403.",
      description: "The job, plus the problem it came from — the complaint's description and photos travel with it, so it can be worked without opening the complaint.",
      params: [id],
      returns: ref("WorkOrder"),
    }),
    patch: op({
      tag: "Work orders",
      summary: "Move it along",
      who: "whoever it was given to, with `workorders.work`. Also `workorders.manage`, who moves the outside jobs nobody can sign in for.",
      description:
        "Marking it **Done** needs a `workNote` saying what was done; that note becomes the complaint's answer.\n\n" +
        "When the last live job on a complaint finishes, the complaint settles itself: **Resolved** if any job was done, back to **Open** if they were all cancelled.\n\n" +
        "`priority`, `dueOn` and `details` are `workorders.manage` only.",
      params: [id],
      body: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["Open", "In progress", "On hold", "Done"] },
          workNote: { type: "string", maxLength: 1000 },
          cost: { type: "number", nullable: true },
          priority: { type: "string", enum: ["Low", "Medium", "High"] },
          dueOn: { type: "string", format: "date", nullable: true },
          details: { type: "string", maxLength: 2000 },
        },
      },
      returns: ref("WorkOrder"),
      codes: { 409: { description: "Already done or cancelled" } },
    }),
  },
  "/work-orders/{id}/reassign": {
    post: op({
      tag: "Work orders",
      summary: "Hand it to somebody else",
      who: "`workorders.manage`.",
      description: "Same job, new fixer. Both of them are told. Picking the same person again changes nothing.",
      params: [id],
      body: {
        type: "object",
        required: ["route"],
        properties: {
          route: { type: "string", enum: ["internal", "warranty", "official", "unofficial"] },
          assigneeId: { type: "string" },
          repairContactId: { type: "integer" },
        },
      },
      returns: ref("WorkOrder"),
      codes: { 409: { description: "Already done or cancelled" } },
    }),
  },
  "/work-orders/{id}/cancel": {
    post: op({
      tag: "Work orders",
      summary: "Give up on it",
      who: "`workorders.manage`.",
      description: "The job stays on record. Its complaint goes back to **Open** unless another job on it is still live, and whoever sends complaints for repair is told.",
      params: [id],
      body: { type: "object", properties: { reason: { type: "string", maxLength: 500 } } },
      returns: ref("WorkOrder"),
      codes: { 409: { description: "Already done or cancelled" } },
    }),
  },

  "/work-orders/{id}/send-to-accounts": {
    post: op({
      tag: "Work orders",
      summary: "Tell accounts a charge is coming",
      who: "`workorders.manage`.",
      description:
        "Hands the job to whoever keeps the bills. It can go across as soon as the visit is arranged — they are told straight away — but it only appears in their billing queue once the job is **Done**.\n\n" +
        "An **internal** job is refused: our own people are on salary, so there is nothing to bill.",
      params: [id],
      body: { type: "object", properties: { note: { type: "string", maxLength: 500, description: "Anything the accountant should know." } } },
      returns: ref("WorkOrder"),
      codes: { 400: { description: "An in-house job, so nothing to bill" }, 409: { description: "Already with accounts, or cancelled" } },
    }),
  },

  "/work-orders/{id}/unsend-from-accounts": {
    post: op({
      tag: "Work orders",
      summary: "Take it back off the billing queue",
      who: "`workorders.manage`.",
      description:
        "Undoes **send to accounts** when it went across by mistake or the charge fell away. The job stays as it is; it simply leaves the billing queue, and whoever keeps the bills is told.\n\n" +
        "Once a bill has been raised against the job it can no longer be taken back — accounts cancel the bill first.",
      params: [id],
      body: { type: "object", properties: { note: { type: "string", maxLength: 500, description: "Why it is coming back." } } },
      returns: ref("WorkOrder"),
      codes: { 409: { description: "Never sent to accounts, or a bill already exists" } },
    }),
  },

  
  "/repair-contacts": {
    get: op({ tag: "Repair contacts", summary: "The repair phone book", who: "`repair.view`, `repair.manage`, `complaints.assign` or `workorders.manage`.", description: "Brand service, authorised centres and local shops, with phone numbers.", returns: arrayOf("RepairContact") }),
    post: op({
      tag: "Repair contacts",
      summary: "Add one",
      who: "`repair.manage` — which can be given to an office person who needs nothing else.",
      description: "Name, kind and phone are required. `brand` only matters for brand service.",
      body: { type: "object", required: ["name", "kind", "phone"], properties: { name: { type: "string" }, kind: { type: "string", enum: ["company", "official", "unofficial"] }, phone: { type: "string" }, brand: { type: "string" }, company: { type: "string" }, email: { type: "string" }, notes: { type: "string" } } },
      returns: ref("RepairContact"),
      codes: { 201: { description: "Added" } },
    }),
  },
  "/repair-contacts/{id}": {
    patch: op({ tag: "Repair contacts", summary: "Change one", who: "`repair.manage`.", description: "Including switching them to Inactive.", params: [pathParam("id", "The repair contact", "integer")], body: ref("RepairContact"), returns: ref("RepairContact") }),
    delete: op({
      tag: "Repair contacts",
      summary: "Remove one",
      who: "`repair.manage`.",
      description: "Only while no complaint points at them. Otherwise set them to Inactive, so the record survives.",
      params: [pathParam("id", "The repair contact", "integer")],
      codes: { 204: { description: "Removed" }, 409: { description: "They are on a complaint; set them Inactive instead" } },
    }),
  },

  
  "/notifications": {
    get: op({
      tag: "Notifications",
      summary: "My bell",
      who: "anyone signed in. You only ever see your own.",
      description: "The 30 most recent, newest first, and how many are unread.",
      returns: { type: "object", properties: { rows: arrayOf("Notification"), unread: { type: "integer" } } },
    }),
  },
  "/notifications/read": {
    post: op({
      tag: "Notifications",
      summary: "Mark as read",
      who: "anyone signed in.",
      description: "`ids` marks those. `link` marks everything pointing at one page — the app sends this when you open a request or a complaint, so the bell and the menu number both drop. An empty body marks everything.",
      body: { type: "object", properties: { ids: { type: "array", items: { type: "integer" } }, link: { type: "string", example: "/complaints/7" } } },
    }),
  },
  "/notifications/announce": {
    post: op({
      tag: "Notifications",
      summary: "Tell everybody something",
      who: "`notices.send`.",
      description:
        "One message, straight into every signed-in person's bell. Only active people get it, and the sender is left out — they know what they wrote.\n\n" +
        "`link` is optional; without one the bell simply marks it read when opened, instead of taking them somewhere.",
      body: {
        type: "object",
        required: ["title"],
        properties: {
          title: { type: "string", minLength: 3, maxLength: 120 },
          body: { type: "string", maxLength: 500, nullable: true },
          link: { type: "string", nullable: true, description: "Somewhere in the app, e.g. /requests" },
        },
      },
      returns: { type: "object", properties: { sent: { type: "integer", description: "How many people were told" } } },
      codes: { 201: { description: "Sent" }, 409: { description: "There is nobody else to tell" } },
    }),
  },
  
  "/bills": {
    get: op({
      tag: "Bills",
      summary: "Every bill",
      who: "`bills.view`, `bills.manage` or `bills.approve`.",
      description: "One row per bill, newest first: who it is from, what it comes to, and where it has got to.",
      returns: arrayOf("Bill"),
    }),
    post: op({
      tag: "Bills",
      summary: "Raise a bill",
      who: "`bills.manage` — the accountant.",
      description:
        "Two shapes:\n" +
        "- **Off a work order** — send `workOrderId`. It has to be **Done**, on an outside route, and not already billed. The party, the asset and the route come off the job, so nothing is retyped.\n" +
        "- **On its own** — send `repairContactId`, for something with no job behind it like a service contract.\n\n" +
        "Leave `lines` out on a **warranty** job and it opens with the one charge such a visit usually carries: the technician's conveyance. The brand covers parts and labour.\n\n" +
        "`taxMode` is worked out from their state and ours unless you say otherwise. A party with no GSTIN is forced to `none`, and asking for tax on them is refused.\n\n" +
        "It is saved as a **Draft**.",
      body: {
        type: "object",
        required: ["lines"],
        properties: {
          workOrderId: { type: "integer", nullable: true },
          repairContactId: { type: "integer", nullable: true, description: "Needed when there is no work order." },
          assetId: { type: "integer", nullable: true, description: "Only for a bill with no work order; otherwise the job's asset is used." },
          route: { type: "string", enum: ["warranty", "official", "unofficial"] },
          taxMode: { type: "string", enum: ["intra", "inter", "none"] },
          vendorInvoiceNo: { type: "string", maxLength: 40 },
          vendorInvoiceDate: { type: "string", format: "date" },
          notes: { type: "string", maxLength: 1000 },
          lines: {
            type: "array",
            maxItems: 30,
            items: {
              type: "object",
              required: ["rate"],
              properties: {
                kind: { type: "string", enum: ["visit", "labour", "parts", "transport", "other"] },
                description: { type: "string", maxLength: 200 },
                hsnSac: { type: "string", description: "4 to 8 digits. Service lines default to 998713." },
                quantity: { type: "number", default: 1 },
                rate: { type: "number" },
                gstRate: { type: "number", default: 18 },
              },
            },
          },
        },
      },
      codes: { 201: { description: "Raised as a draft" }, 409: { description: "The job isn't finished, or is already billed" } },
    }),
  },
  "/vendors": {
    get: op({
      tag: "Vendors",
      summary: "Everyone we buy from",
      who: "`vendors.view` or `vendors.manage`.",
      description: "Pass `?active=true` to leave out the switched-off ones, which is what the order form does.",
      returns: arrayOf("Vendor"),
    }),
    post: op({
      tag: "Vendors",
      summary: "Add a vendor",
      who: "`vendors.manage`.",
      description: "A GSTIN is checked for shape. Without one their orders carry no GST, and it cannot be forced on.",
      body: { type: "object", required: ["name", "phone"], properties: { name: { type: "string" }, phone: { type: "string" }, gstin: { type: "string" } } },
      returns: ref("Vendor"),
    }),
  },
  "/vendors/{id}": {
    get: op({ tag: "Vendors", summary: "One vendor", who: "`vendors.view` or `vendors.manage`.", description: "With their last twenty orders.", params: [pathParam("id", "The vendor's id", "integer")], returns: ref("Vendor") }),
    patch: op({
      tag: "Vendors",
      summary: "Change a vendor",
      who: "`vendors.manage`.",
      description: "Switching one off cancels their draft orders. Orders already with them carry on.",
      params: [pathParam("id", "The vendor's id", "integer")],
      body: { type: "object" },
      returns: ref("Vendor"),
    }),
  },
  "/vendors/{id}/portal": {
    post: op({
      tag: "Vendors",
      summary: "Switch their portal login on or off",
      who: "`vendors.manage`.",
      description:
        "Switching it on links the vendor to an existing account with the **vendor** role — add the person under Setup → Users first, so they set their own password. " +
        "Switching it off leaves their orders alone; we just go back to phoning them.",
      params: [pathParam("id", "The vendor's id", "integer")],
      body: { type: "object", properties: { enabled: { type: "boolean", default: true }, email: { type: "string", description: "The account they sign in with." } } },
      returns: ref("Vendor"),
    }),
  },

  "/budgets": {
    get: op({ tag: "Budgets", summary: "The budget heads", who: "`budget.view` or `budget.manage`.", description: "Each one with what is committed, spent and left. `?active=true` leaves out closed and out-of-period ones.", returns: arrayOf("Budget") }),
    post: op({ tag: "Budgets", summary: "Create a budget", who: "`budget.manage` — admins.", description: "Dates default to this financial year.", body: { type: "object", required: ["name", "allocated"], properties: { name: { type: "string" }, allocated: { type: "number" }, categoryId: { type: "integer", nullable: true } } }, returns: ref("Budget") }),
  },
  "/budgets/{id}": {
    get: op({ tag: "Budgets", summary: "One budget", who: "`budget.view` or `budget.manage`.", description: "With every order charged to it.", params: [pathParam("id", "The budget's id", "integer")], returns: ref("Budget") }),
    patch: op({
      tag: "Budgets",
      summary: "Change a budget",
      who: "`budget.manage` — admins.",
      description: "It cannot be set below what is already committed or spent against it. Close it and open a fresh one instead.",
      params: [pathParam("id", "The budget's id", "integer")],
      body: { type: "object" },
      returns: ref("Budget"),
      codes: { 400: { description: "Below what is already committed" } },
    }),
  },

  "/procurements/buy-list": {
    get: op({
      tag: "Purchasing",
      summary: "What is worth buying",
      who: "`po.create`, `po.view` or `grn.receive`.",
      description:
        "Two sources under one product: request lines a manager forwarded, and products that fell below their reorder level.\n\n" +
        "Ten people asking for a laptop show as one row for ten, so one order covers them all — and the app still remembers which two were whose.",
      returns: arrayOf("BuyListRow"),
    }),
  },
  "/procurements": {
    get: op({ tag: "Purchasing", summary: "Every purchase order", who: "`po.view`, `po.create`, `po.approve` or `grn.receive`.", description: "Newest first. `?mine=true` narrows it to the ones you raised.", returns: arrayOf("PurchaseOrder") }),
    post: op({
      tag: "Purchasing",
      summary: "Raise a purchase order",
      who: "`po.create` — the asset manager and the procurer.",
      description:
        "One order goes to one vendor. Each line may carry `demands`: the request lines it is buying for, which is what lets the original request close when the goods land.\n\n" +
        "A request line already covered by a live order is refused, so two people cannot buy the same thing twice.",
      body: {
        type: "object",
        required: ["vendorId", "lines"],
        properties: {
          vendorId: { type: "integer" },
          expectedDate: { type: "string", format: "date" },
          deliverTo: { type: "string", maxLength: 500 },
          taxMode: { type: "string", enum: ["intra", "inter", "none"] },
          lines: {
            type: "array",
            maxItems: 30,
            items: {
              type: "object",
              required: ["productId", "quantity"],
              properties: {
                productId: { type: "integer" },
                quantity: { type: "integer", maximum: 500 },
                rate: { type: "number", description: "What the vendor quoted. Defaults to the catalogue price." },
                gstRate: { type: "number" },
                demands: { type: "array", items: { type: "object", properties: { requestItemId: { type: "integer" }, quantity: { type: "integer" } } } },
              },
            },
          },
        },
      },
      returns: ref("PurchaseOrder"),
      codes: { 409: { description: "A request line on it is already covered by another order" } },
    }),
  },
  "/procurements/{id}": {
    get: op({ tag: "Purchasing", summary: "One order, end to end", who: "`po.view`, `po.create`, `po.approve` or `grn.receive`.", description: "Lines, who it is for, the budget, every dispatch, every receipt, the bills and the timeline.", params: [pathParam("id", "The order's id", "integer")], returns: ref("PurchaseOrder") }),
    patch: op({ tag: "Purchasing", summary: "Change a draft", who: "`po.create`.", description: "Only while it is a draft or has been sent back. Rewriting the lines re-attaches the request lines you pass.", params: [pathParam("id", "The order's id", "integer")], body: { type: "object" }, returns: ref("PurchaseOrder"), codes: { 409: { description: "Already past draft" } } }),
  },
  "/procurements/{id}/submit": {
    post: op({ tag: "Purchasing", summary: "Send it for approval", who: "`po.create`.", description: "Everyone who may approve orders is told.", params: [pathParam("id", "The order's id", "integer")], returns: ref("PurchaseOrder") }),
  },
  "/procurements/{id}/decide": {
    post: op({
      tag: "Purchasing",
      summary: "Approve it against a budget, or send it back",
      who: "`po.approve` — admins. Deliberately not whoever raised it.",
      description:
        "Approving needs a budget. If the order is bigger than what that budget has left, it still goes through — but only with a written reason, and the order is stamped over budget.\n\n" +
        "Sending it back needs a reason, and every request waiting behind the order is told, so a manager can tell their person the truth.",
      params: [pathParam("id", "The order's id", "integer")],
      body: { type: "object", properties: { approve: { type: "boolean", default: true }, budgetId: { type: "integer" }, overBudgetReason: { type: "string", maxLength: 500 }, reason: { type: "string", maxLength: 500 } } },
      returns: ref("PurchaseOrder"),
      codes: { 400: { description: "No budget picked, or over budget with no reason" } },
    }),
  },
  "/procurements/{id}/send": {
    post: op({
      tag: "Purchasing",
      summary: "Send it to the vendor",
      who: "`po.create`.",
      description: "A vendor on the portal gets it in their bell. A vendor who isn't gets it from you, and the timeline says so.",
      params: [pathParam("id", "The order's id", "integer")],
      returns: ref("PurchaseOrder"),
      codes: { 409: { description: "Not approved yet" } },
    }),
  },
  "/procurements/{id}/deliveries": {
    post: op({
      tag: "Purchasing",
      summary: "Record a dispatch for a vendor who isn't on the portal",
      who: "`delivery.record`.",
      description: "The same form the vendor would fill. It is stamped as filled on their behalf, with your name — the record should not pretend the vendor typed it.",
      params: [pathParam("id", "The order's id", "integer")],
      body: { type: "object", required: ["lines"], properties: { transporter: { type: "string" }, vehicleNo: { type: "string" }, lrNo: { type: "string" }, boxes: { type: "integer" }, invoiceNo: { type: "string" }, lines: { type: "array", items: { type: "object" } } } },
      returns: ref("Delivery"),
    }),
  },
  "/procurements/{id}/receive": {
    post: op({
      tag: "Purchasing",
      summary: "Receive the goods",
      who: "`grn.receive` — the asset manager.",
      description:
        "Count each line: accepted, rejected, and why. Accepted hardware becomes assets **in stock** with the order's rate as their cost, the vendor's warranty, a QR barcode and a line in their history. " +
        "Accepted software becomes a licence with its seats and key.\n\n" +
        "Rejected units never enter stock. Short deliveries are fine — the order sits at **Partly received** and the rest can come later.\n\n" +
        "Everyone waiting on a request behind this order is told the stock is in.",
      params: [pathParam("id", "The order's id", "integer")],
      body: {
        type: "object",
        required: ["lines"],
        properties: {
          deliveryId: { type: "integer", nullable: true },
          receivedOn: { type: "string", format: "date" },
          remarks: { type: "string", maxLength: 1000 },
          lines: {
            type: "array",
            items: {
              type: "object",
              properties: {
                poLineId: { type: "integer" },
                qtyAccepted: { type: "integer" },
                qtyRejected: { type: "integer" },
                rejectReason: { type: "string", description: "Required when anything is rejected." },
                serialNumbers: { type: "array", items: { type: "string" }, description: "One per accepted unit, or none at all." },
                licenseKey: { type: "string", description: "Software only." },
              },
            },
          },
        },
      },
      returns: ref("GoodsReceipt"),
      codes: { 400: { description: "More than is due, a missing reason, or the wrong number of serials" }, 409: { description: "A serial number is already in the register" } },
    }),
  },
  "/procurements/{id}/close": {
    post: op({ tag: "Purchasing", summary: "Close a finished order", who: "`po.create`.", description: "Only once everything is in **and** every request behind it has been handed over. Its money moves from committed to spent.", params: [pathParam("id", "The order's id", "integer")], returns: ref("PurchaseOrder"), codes: { 409: { description: "Still owed, or a request still needs handing over" } } }),
  },
  "/procurements/{id}/short-close": {
    post: op({ tag: "Purchasing", summary: "Give up on the rest", who: "`po.create`.", description: "For when part of an order arrived and the rest never will. Needs a reason.", params: [pathParam("id", "The order's id", "integer")], returns: ref("PurchaseOrder") }),
  },
  "/procurements/{id}/cancel": {
    post: op({ tag: "Purchasing", summary: "Cancel an order", who: "`po.create`.", description: "Only while nothing has been received. After that, short close it instead.", params: [pathParam("id", "The order's id", "integer")], returns: ref("PurchaseOrder"), codes: { 409: { description: "Something has already been received" } } }),
  },
  "/procurements/grn/{grnId}": {
    get: op({ tag: "Purchasing", summary: "One goods receipt", who: "`grn.receive` or `po.view`.", description: "What was counted, and every asset it created.", params: [pathParam("grnId", "The receipt's id", "integer")], returns: ref("GoodsReceipt") }),
  },

  "/my-orders": {
    get: op({
      tag: "Vendor portal",
      summary: "A vendor's own orders",
      who: "`po.own_view` — the vendor role, and only once their portal is switched on.",
      description: "Only orders placed with them, and only once sent. Drafts and orders still waiting on our approval are never visible.",
      returns: { type: "object", properties: { orders: arrayOf("PurchaseOrder"), counts: { type: "object" } } },
    }),
  },
  "/my-orders/{id}": {
    get: op({
      tag: "Vendor portal",
      summary: "One of their orders",
      who: "`po.own_view`.",
      description: "The same order, with our budget, our internal timeline and our bills stripped out. Another vendor's order answers 404.",
      params: [pathParam("id", "The order's id", "integer")],
      returns: ref("PurchaseOrder"),
    }),
  },
  "/my-orders/{id}/respond": {
    post: op({
      tag: "Vendor portal",
      summary: "Accept it, decline it, or ask for another date",
      who: "`po.own_respond`.",
      description: "Declining needs a reason and sends the order back to us, so another vendor can be tried.",
      params: [pathParam("id", "The order's id", "integer")],
      body: { type: "object", properties: { accept: { type: "boolean", default: true }, note: { type: "string", maxLength: 500 }, proposedDate: { type: "string", format: "date" } } },
    }),
  },
  "/my-orders/{id}/deliveries": {
    post: op({
      tag: "Vendor portal",
      summary: "Fill in a dispatch",
      who: "`delivery.create`.",
      description: "Transporter, vehicle number, LR number, boxes, and their own invoice. More than one dispatch per order is fine. Whoever receives the goods is told it is on the way.",
      params: [pathParam("id", "The order's id", "integer")],
      body: { type: "object", required: ["lines"], properties: { transporter: { type: "string" }, vehicleNo: { type: "string" }, lrNo: { type: "string" }, boxes: { type: "integer" }, invoiceNo: { type: "string" }, invoiceDate: { type: "string", format: "date" }, lines: { type: "array", items: { type: "object" } } } },
      returns: ref("Delivery"),
    }),
  },

  "/bills/queue": {
    get: op({
      tag: "Bills",
      summary: "Jobs waiting to be billed",
      who: "`bills.view`, `bills.manage` or `bills.approve`.",
      description: "Finished outside jobs an admin sent to accounts, with no bill on them yet. The accountant's inbox. A cancelled bill puts its job back here.",
      returns: arrayOf("WorkOrder"),
    }),
  },
  "/bills/asset/{assetId}": {
    get: op({
      tag: "Bills",
      summary: "What one asset has cost",
      who: "`bills.view`, `bills.manage` or `bills.approve`.",
      description: "Every bill ever raised against this asset, with what has been paid and what is still owed. Purchase cost plus this is what the machine has really cost.",
      params: [pathParam("assetId", "The asset's id", "integer")],
      returns: {
        type: "object",
        properties: { bills: arrayOf("Bill"), paid: { type: "number" }, pending: { type: "number" } },
      },
    }),
  },
  "/bills/{id}": {
    get: op({
      tag: "Bills",
      summary: "One bill",
      who: "`bills.view`, `bills.manage` or `bills.approve`.",
      description: "The bill in full: its lines, the invoice copies, who approved it, and its whole history.",
      params: [id],
      returns: ref("Bill"),
    }),
    patch: op({
      tag: "Bills",
      summary: "Change it",
      who: "`bills.manage`.",
      description:
        "Only while it is a **Draft** or has been sent back. Sending `lines` replaces all of them and the totals are worked out again; changing `taxMode` alone re-prices the lines it already has.\n\n" +
        "Any change puts a sent-back bill into **Draft** and clears the reason.",
      params: [id],
      body: {
        type: "object",
        properties: {
          taxMode: { type: "string", enum: ["intra", "inter", "none"] },
          vendorInvoiceNo: { type: "string", maxLength: 40, nullable: true },
          vendorInvoiceDate: { type: "string", format: "date", nullable: true },
          notes: { type: "string", maxLength: 1000, nullable: true },
          lines: { type: "array", maxItems: 30, items: { type: "object" } },
        },
      },
      returns: ref("Bill"),
      codes: { 409: { description: "Already approved, paid or cancelled" } },
    }),
  },
  "/bills/{id}/submit": {
    post: op({
      tag: "Bills",
      summary: "Send it for approval",
      who: "`bills.manage`.",
      description: "Needs at least one line. Everyone who may approve bills is told. Nothing can be paid before this.",
      params: [id],
      returns: ref("Bill"),
      codes: { 400: { description: "No lines on it yet" }, 409: { description: "Not a draft" } },
    }),
  },
  "/bills/{id}/decide": {
    post: op({
      tag: "Bills",
      summary: "Approve it, or send it back",
      who: "`bills.approve` — admins by default. Deliberately not the accountant, so nobody signs off their own bill.",
      description: "`approve: true` lets the accountant pay it. `approve: false` needs a reason, puts it back with them, and tells them why.",
      params: [id],
      body: {
        type: "object",
        properties: { approve: { type: "boolean", default: true }, reason: { type: "string", maxLength: 500, description: "Required when sending it back." } },
      },
      returns: ref("Bill"),
      codes: { 400: { description: "Sent back with no reason" }, 409: { description: "Not waiting for approval" } },
    }),
  },
  "/bills/{id}/pay": {
    post: op({
      tag: "Bills",
      summary: "Record the payment",
      who: "`bills.manage`.",
      description: "Only after somebody has approved it. Whoever approved it is told once it is paid.",
      params: [id],
      body: {
        type: "object",
        required: ["paymentMode"],
        properties: {
          paymentMode: { type: "string", enum: ["Bank transfer", "UPI", "Cheque", "Cash", "Card"] },
          paymentRef: { type: "string", maxLength: 60 },
          paidOn: { type: "string", format: "date", description: "Defaults to today. Cannot be in the future." },
        },
      },
      returns: ref("Bill"),
      codes: { 409: { description: "Not approved yet, or already paid" } },
    }),
  },
  "/bills/{id}/cancel": {
    post: op({
      tag: "Bills",
      summary: "Drop it",
      who: "`bills.manage`.",
      description: "The bill stays on record. Its work order goes back into the billing queue, so it can be billed again.",
      params: [id],
      body: { type: "object", properties: { reason: { type: "string", maxLength: 500 } } },
      returns: ref("Bill"),
      codes: { 409: { description: "Already paid or cancelled" } },
    }),
  },
  "/bills/{id}/attachments": {
    post: op({
      tag: "Bills",
      summary: "Attach their invoice",
      who: "`bills.manage`.",
      description:
        "**multipart/form-data**, field `file`, one at a time, up to 5 per bill. A PDF, or a photo of the paper one (JPG, PNG, WebP, HEIC).\n\n" +
        "The file goes to ImageKit under `bills/<asset>/`; only the link is kept here. Who uploaded it is saved with it, so a year from now it is clear who filed it.",
      params: [id],
      returns: ref("BillAttachment"),
      codes: {
        201: { description: "Attached" },
        400: { description: "Not a PDF or a photo, or over the size limit" },
        409: { description: "The bill is cancelled, or already has 5 files" },
        503: { description: "ImageKit keys are not set on the server" },
      },
    }),
  },
  "/bills/{id}/attachments/{fileId}": {
    delete: op({
      tag: "Bills",
      summary: "Take a copy off",
      who: "`bills.manage`.",
      description: "Removes it from ImageKit as well. A **paid** bill keeps its invoice copy: that is the record.",
      params: [id, pathParam("fileId", "The attachment's id", "integer")],
      codes: { 204: { description: "Gone" }, 409: { description: "The bill is paid" } },
    }),
  },

  "/counts": {
    get: op({
      tag: "Notifications",
      summary: "The numbers beside the menu",
      who: "anyone signed in.",
      description:
        "Six numbers, keyed the way the menu is.\n\n" +
        "`complaints` and `requests` are **news you have not opened**, so they clear when you open the thing. `approvals`, `review` and `inventory` are **work still waiting on you**, so they only drop when you actually do it.",
      returns: ref("Counts"),
    }),
  },
};



export const openapi = () => ({
  openapi: "3.1.0",
  info: {
    title: "NimitTech Assets API",
    version: "1.0.0",
    description:
      "The API behind NimitTech Assets: who asked for what, who has what, what is broken, and who may do what.\n\n" +
      "**Signing in.** Every route except `/health` needs a session. Sign in at `POST /api/auth/sign-in/email` with an email and password; the answer sets a cookie that the browser sends from then on.\n\n" +
      "**Being allowed.** A role gives a starting set of permissions, and an admin can add or remove single permissions for one person. Each operation below says who may call it. The server checks again every time — a hidden menu item is not security.\n\n" +
      "**When something is refused.** Anything you are not allowed to *see* answers 404, not 403, so the API never confirms that a record exists. Anything you are not allowed to *do* answers 403.",
  },
  servers: [
    { url: "/api", description: "This server" },
    { url: "http://localhost:3000/api", description: "Your laptop" },
  ],
  tags: [
    { name: "Health", description: "Is it up?" },
    { name: "Users", description: "Accounts, roles and who reports to whom." },
    { name: "Permissions", description: "What one person may do, on top of what their role gives." },
    { name: "Catalog", description: "The products that can be asked for." },
    { name: "Requests", description: "Asking for things, and the journey from asked to handed over." },
    { name: "Assets", description: "Laptops, devices and software seats: who holds them and their history." },
    { name: "Complaints", description: "Reported problems and their photos. Who fixes them is a work order." },
    { name: "Work orders", description: "The jobs: who is fixing what, how far along, and what it cost." },
    { name: "Repair contacts", description: "The phone book of people we call when something breaks." },
    { name: "My team", description: "A manager's own people, what each of them holds, and the invitations to join." },
    { name: "Bills", description: "What the people who fixed things charged us, their invoice, and what we paid." },
    { name: "Vendors", description: "Who we buy from, and whether they fill their own dispatches." },
    { name: "Budgets", description: "The money an order is approved against." },
    { name: "Purchasing", description: "Buying: the buy list, the order, the budget, the dispatch, the goods coming in and the stock they become." },
    { name: "Vendor portal", description: "What a vendor sees of their own orders, and nothing else." },
    { name: "Notifications", description: "The bell, and the numbers beside the menu." },
  ],
  components: {
    securitySchemes: { session: { type: "apiKey", in: "cookie", name: "better-auth.session_token", description: "Set for you by signing in." } },
    schemas,
  },
  security: [{ session: [] }],
  paths,
  
  "x-diagrams": DIAGRAMS,
  "x-permissions": PERMISSIONS,
});
