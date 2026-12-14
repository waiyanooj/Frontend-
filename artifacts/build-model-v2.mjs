import fs from "node:fs/promises";
import { resources } from "../src/lib/resourceConfig.js";
import { migrateData } from "../src/lib/model.js";
const data = migrateData(null);
const extras = {
  roles: ["id", "name"],
  auth_sessions: [
    "id",
    "user_id",
    "role",
    "created_at",
    "expires_at",
    "revoked_at",
  ],
  staff_work_attendance: [
    "id",
    "staff_id",
    "date",
    "scheduled_in",
    "scheduled_out",
    "actual_in",
    "actual_out",
    "status",
    "notes",
    "recorded_by",
  ],
  class_attendance: [
    "id",
    "class_id",
    "member_id",
    "booking_id",
    "guest_name",
    "guest_phone",
    "attendance_date",
    "checked_in_at",
    "status",
    "recorded_by",
  ],
  staff_reports: [
    "id",
    "submitted_by_user_id",
    "related_class_id",
    "reviewed_by_user_id",
    "title",
    "content",
    "report_type",
    "status",
    "reviewed_at",
    "class_revision_snapshot",
    "created_at",
  ],
  notification_recipients: [
    "id",
    "notification_id",
    "recipient_user_id",
    "status",
    "read_at",
  ],
  notifications: [
    "id",
    "created_by_user_id",
    "related_class_id",
    "report_id",
    "title",
    "message",
    "type",
    "target_role",
    "created_at",
  ],
  subscriptions: [
    "renewed_from_subscription_id",
    "created_by",
    "duration_months_snapshot",
    "facilities_snapshot",
    "tier_snapshot",
    "registration_fee_snapshot",
    "bonus_days",
    "promotion_code_snapshot",
    "discount_type_snapshot",
    "discount_value_snapshot",
  ],
  payments: [
    "member_id",
    "daily_pass_id",
    "payment_type",
    "receipt_no",
    "status",
    "idempotency_key",
    "print_count",
    "receipt_printed",
    "pass_name_snapshot",
    "guest_name",
    "note",
    "reference_no",
  ],
  bookings: ["booked_by", "booked_at", "cancelled_by", "cancelled_at"],
  attendance: [
    "checked_in_by",
    "checked_out_by",
    "exception_authorized_by",
    "exception_reason",
  ],
  expenses: ["recorded_by"],
  classes: ["created_by"],
  users: ["role_id"],
};
const edges = [
  ["roles", "users", "role_id", "1"],
  ["users", "auth_sessions", "user_id", "1"],
  ["users", "staff", "user_id", "0..1", "0..1"],
  ["staff", "trainers", "staff_id", "1", "0..1"],
  ["staff", "staff_work_attendance", "staff_id", "1"],
  ["users", "staff_work_attendance", "recorded_by", "1"],
  ["members", "subscriptions", "member_id", "1"],
  ["plans", "subscriptions", "plan_id", "1"],
  ["promotions", "subscriptions", "promotion_id", "0..1"],
  [
    "subscriptions",
    "subscriptions",
    "renewed_from_subscription_id",
    "0..1",
    "0..1",
  ],
  ["users", "subscriptions", "created_by", "0..1"],
  ["subscriptions", "payments", "subscription_id", "0..1"],
  ["members", "payments", "member_id", "0..1"],
  ["daily_passes", "payments", "daily_pass_id", "0..1"],
  ["users", "payments", "received_by", "1"],
  ["members", "attendance", "member_id", "1"],
  ["subscriptions", "attendance", "subscription_id", "0..1"],
  ["users", "attendance", "checked_in_by", "0..1"],
  ["users", "attendance", "checked_out_by", "0..1"],
  ["users", "attendance", "exception_authorized_by", "0..1"],
  ["trainers", "classes", "trainer_id", "1"],
  ["users", "classes", "created_by", "0..1"],
  ["classes", "bookings", "class_id", "1"],
  ["members", "bookings", "member_id", "1"],
  ["users", "bookings", "booked_by", "0..1"],
  ["users", "bookings", "cancelled_by", "0..1"],
  ["classes", "class_attendance", "class_id", "1"],
  ["members", "class_attendance", "member_id", "0..1"],
  ["bookings", "class_attendance", "booking_id", "0..1", "0..1"],
  ["users", "class_attendance", "recorded_by", "0..1"],
  ["categories", "expenses", "category_id", "1"],
  ["users", "expenses", "recorded_by", "0..1"],
  ["users", "staff_reports", "submitted_by_user_id", "1"],
  ["users", "staff_reports", "reviewed_by_user_id", "0..1"],
  ["classes", "staff_reports", "related_class_id", "0..1"],
  ["users", "notifications", "created_by_user_id", "0..1"],
  ["classes", "notifications", "related_class_id", "0..1"],
  ["staff_reports", "notifications", "report_id", "0..1"],
  ["notifications", "notification_recipients", "notification_id", "1"],
  ["users", "notification_recipients", "recipient_user_id", "1"],
  ["plans", "promotions", "plan_id", "0..1"],
];
const entities = Object.fromEntries(
  Object.entries(data)
    .filter(([, v]) => Array.isArray(v))
    .map(([k, v]) => [
      k,
      [
        ...new Set([
          "id",
          ...(extras[k] || []),
          ...(resources[k]?.fields.map((f) => f.key) || []),
          ...v.flatMap((r) => Object.keys(r)),
        ]),
      ].filter(
        (f) =>
          ![
            "recipient_auth_id",
            "is_read",
            "attended_at",
            "attendance_recorded_by",
          ].includes(f),
      ),
    ]),
);
function fields(k) {
  return entities[k].map((name) => ({
    name,
    key:
      name === "id"
        ? "PK"
        : edges.some((e) => e[1] === k && e[2] === name)
          ? "FK"
          : "",
    type: name.endsWith("_at")
      ? "datetime"
      : name.endsWith("_date") || name === "date"
        ? "date"
        : [
              "price",
              "amount",
              "final_price",
              "base_price",
              "discount_amount",
              "base_salary",
              "session_rate",
              "registration_fee",
              "registration_fee_snapshot",
            ].includes(name)
          ? "decimal"
          : [
                "capacity",
                "quantity",
                "bonus_days",
                "print_count",
                "max_uses",
                "duration_months",
                "duration_months_snapshot",
              ].includes(name)
            ? "int"
            : "string",
  }));
}
let m = "erDiagram\n direction LR\n";
for (const [a, b, f, left, right = "0..N"] of edges)
  m += ` ${a} ${left === "1" ? "||" : "|o"}..${right === "0..1" ? "o|" : "o{"} ${b} : "${f}"\n`;
for (const k of Object.keys(entities))
  m += ` ${k} {\n${fields(k)
    .map((f) => `  ${f.type} ${f.name} ${f.key}`)
    .join("\n")}\n }\n`;
await fs.writeFile(new URL("ironpulse-model-v2.mmd", import.meta.url), m);
const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const groups = [
  [
    "Membership & payments",
    [
      "members",
      "subscriptions",
      "payments",
      "plans",
      "promotions",
      "daily_passes",
    ],
  ],
  [
    "People & work attendance",
    [
      "roles",
      "users",
      "auth_sessions",
      "staff",
      "trainers",
      "staff_work_attendance",
    ],
  ],
  [
    "Class booking & attendance",
    [
      "trainers",
      "classes",
      "bookings",
      "members",
      "attendance",
      "class_attendance",
    ],
  ],
  [
    "Reports & notifications",
    [
      "users",
      "staff_reports",
      "notifications",
      "classes",
      "notification_recipients",
    ],
  ],
  ["Operations", ["categories", "expenses", "equipment"]],
];
const pages = groups.map(([title, names], i) => {
  const pos = Object.fromEntries(
    names.map((n, j) => [
      n,
      { x: (j % 3) * 470 + 10, y: Math.floor(j / 3) * 420 + 20 },
    ]),
  );
  let svg = "";
  const links = edges.filter((e) => pos[e[0]] && pos[e[1]] && e[0] !== e[1]);
  links.forEach(([a, b, , left, right = "0..N"], j) => {
    const p = pos[a],
      q = pos[b];
    if (p.y === q.y) {
      const forward = p.x < q.x,
        x1 = p.x + (forward ? 360 : 0),
        x2 = q.x + (forward ? 0 : 360),
        y = p.y + 65 + (j % 6) * 28;
      svg += `<path d="M${x1} ${y} H${x2}"/><text x="${Math.min(x1, x2) + 12}" y="${y - 6}">${left} : ${right}</text>`;
    } else {
      const x1 = p.x + 180,
        x2 = q.x + 180,
        y1 = p.y + (p.y < q.y ? 320 : 0),
        y2 = q.y + (p.y < q.y ? 0 : 320),
        mid = (y1 + y2) / 2 + (j % 3) * 8;
      svg += `<path d="M${x1} ${y1} V${mid} H${x2} V${y2}"/><text x="${x2 + 8}" y="${mid - 5}">${left} : ${right}</text>`;
    }
  });
  names.forEach((n) => {
    const p = pos[n],
      all = fields(n);
    const visible = [
      ...all.filter((f) => f.key),
      ...all.filter((f) => !f.key),
    ].slice(0, 10);
    svg += `<g transform="translate(${p.x},${p.y})"><rect width="360" height="320" rx="7" fill="white"/><rect width="360" height="38" rx="7" fill="#183c55"/><text x="12" y="26" class="title">${n}</text>${visible.map((f, j) => `<text x="12" y="${61 + j * 23}" class="field">${f.key.padEnd(3)} ${f.name}</text>`).join("")}<text x="12" y="308" class="hint">${all.length} fields · complete list in Mermaid source</text></g>`;
  });
  return `<section><header>IRONPULSE / MODEL V2 <span>${i + 1} / 6</span></header><h1>${title}</h1><p>Logical frontend model · 1 = one · 0..1 = optional one · 0..N = many. Keys describe references, not database enforcement.</p><svg viewBox="0 0 1320 790">${svg}</svg><div class="relations">${links.map(([a, b, f, l, r = "0..N"]) => `<div><b>${a}</b> (${l}) → <b>${b}.${f}</b> (${r})</div>`).join("")}</div></section>`;
});
pages.push(
  `<section><header>IRONPULSE / IMPLEMENTATION NOTES <span>6 / 6</span></header><h1>Page flow & implementation boundary</h1><h2>Implemented flows</h2><p>Trainer creates a draft timetable → submits ClassTimetable report → Admin reviews → approved class becomes Scheduled → Receptionist receives notification → books members → records class attendance.</p><p>Admin configures daily/trial passes → Receptionist or Accountant records manual payment → receipt view → print request. Pass payments appear in financial reports.</p><p>Reception records staff work attendance. Admin sends announcements → separate recipients retain individual read state. Memberships retain price/fee/facility snapshots, promotion limits and bonus days, renewal links and eligibility checks.</p><h2>Migration & naming</h2><p>Existing v1 browser data is retained under its original storage key. v2 migrates numeric audit identities to stable user IDs and converts old booking attendance to class_attendance. The app uses plans = membership_plans, classes = gym_classes, bookings = class_bookings, attendance = gym_member_attendance, categories = expense_categories.</p><h2>Still a local demo</h2><p>This app does not have a database/API server. Login remains explicitly labelled demo access. auth_sessions records local sessions; it does not implement password hashing, signed tokens or refresh-token rotation. Stripe billing, webhook processing, production authentication and server authorization remain backend integration work.</p><h2>Differences from the supplied reference</h2><p>Trainer is the existing role used for lead-trainer timetable submission. Promotions use one optional eligible plan plus discount, bonus days and usage cap instead of arbitrary JSON plan_benefits. Historical seed records may lack audit references. SQL numeric IDs and production-only Stripe columns are not fabricated in local records.</p><h2>Evidence</h2><p>src/lib/model.js · src/lib/resourceConfig.js · src/lib/subscriptionRules.js · src/config/permissions.js · src/features/operations/OperationsPage.jsx</p><p>The Mermaid source contains all 22 collections and cross-domain references. This PDF repeats shared entities and shows selected fields for readability; the relation list identifies each FK where connector lines overlap.</p></section>`,
);
const html = `<!doctype html><meta charset="utf-8"><title>IronPulse Model V2</title><style>@page{size:A3 landscape;margin:12mm}*{box-sizing:border-box}body{font-family:Arial;color:#183c55;margin:0}section{height:272mm;break-after:page}section:last-child{break-after:auto}header{font-size:12px;letter-spacing:2px;color:#537489}header span{float:right}h1{font-size:30px;margin:14px 0 7px}p{font-size:15px;line-height:1.7}svg{width:100%;height:205mm}svg path{stroke:#628aa1;stroke-width:2;fill:none;stroke-dasharray:5 3}svg rect{stroke:#9fb5c3}svg text{font-size:13px;fill:#365d74}svg .title{font-size:19px;fill:white;font-weight:bold}svg .field{font-family:Consolas,monospace;font-size:14px;white-space:pre}svg .hint{font-size:12px;fill:#728694}.relations{columns:3;font-size:11px;line-height:1.7}h2{margin-top:25px}</style>${pages.join("")}`;
await fs.writeFile(new URL("IronPulse-Model-V2.html", import.meta.url), html);
const target = await (
  await fetch("http://localhost:9333/json/new?about:blank", { method: "PUT" })
).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let seq = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (pending.has(m.id)) {
    const [r, j] = pending.get(m.id);
    pending.delete(m.id);
    m.error ? j(m.error) : r(m.result);
  }
};
const call = (method, params = {}) =>
  new Promise((r, j) => {
    pending.set(++seq, [r, j]);
    ws.send(JSON.stringify({ id: seq, method, params }));
  });
await call("Page.navigate", {
  url: new URL("IronPulse-Model-V2.html", import.meta.url).href,
});
await new Promise((r) => setTimeout(r, 700));
await call("Runtime.evaluate", {
  expression: "document.fonts.ready",
  awaitPromise: true,
});
const pdf = await call("Page.printToPDF", {
  printBackground: true,
  preferCSSPageSize: true,
});
await fs.writeFile(
  new URL("IronPulse-Model-V2.pdf", import.meta.url),
  Buffer.from(pdf.data, "base64"),
);
console.log(
  Object.keys(entities).length,
  "collections; PDF bytes",
  Buffer.from(pdf.data, "base64").length,
);
await call("Page.close");
ws.close();
