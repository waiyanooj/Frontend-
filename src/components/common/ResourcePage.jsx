import SubscriptionDateFields from "../../features/subscriptions/components/SubscriptionDateFields";
import { useState } from "react";
import {
  subscriptionSnapshot,
  subscriptionDates,
} from "../../lib/subscriptionRules";
import { useData } from "../../lib/useData";
import { resources, recordLabel } from "../../lib/resourceConfig";
import { useAuth } from "../../features/auth/hooks/useAuth";
import { canCreate, canUpdate } from "../../config/permissions";
import PageHeader from "./PageHeader";
import Icon from "../ui/Icon";
import Badge from "../ui/Badge";
import Modal from "../ui/Modal";
import money from "../../utils/formatCurrency";
import ExportButton from "./ExportButton";
export default function ResourcePage({ resource }) {
  const { data, save } = useData();
  const { user } = useAuth();
  const cfg = resources[resource];
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");
  const feature = resource === "daily_passes" ? "daily-passes" : resource;
  const canCreateResource = canCreate(user.role, feature);
  const canUpdateResource = canUpdate(user.role, feature);
  const rows = data[resource].filter(
    (r) =>
      JSON.stringify(r).toLowerCase().includes(query.toLowerCase()) &&
      (filter === "All" ||
        r.status === filter ||
        r.condition_status === filter),
  );
  const shown = rows.slice((page - 1) * 8, page * 8);
  function display(row, field) {
    const value = row[field.key];
    if (field.ref)
      return recordLabel(
        data[field.ref].find((r) => r.id === value) || { id: value },
        field.ref,
      );
    if (["price", "amount"].includes(field.key)) return money(value);
    if (["status", "condition_status"].includes(field.key))
      return <Badge>{value}</Badge>;
    return value || "â€”";
  }
  function submit(e) {
    e.preventDefault();
    if (editing.id ? !canUpdateResource : !canCreateResource) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    for (const f of cfg.fields)
      if (f.type === "number") values[f.key] = Number(values[f.key]);
    if (resource === "subscriptions") {
      try {
        const plan = data.plans.find((p) => p.id === values.plan_id);
        Object.assign(
          values,
          subscriptionDates(values.start_date, plan?.duration_months),
        );
      } catch (err) {
        setError(err.message);
        return;
      }
    }
    if (
      ["start_date", "starts_at", "valid_from"].some(
        (k, i) =>
          values[k] &&
          values[["end_date", "ends_at", "valid_until"][i]] < values[k],
      )
    ) {
      setError("The end must be on or after the start.");
      return;
    }
    if (resource === "classes" && values.ends_at <= values.starts_at) {
      setError("Class end time must be after the start time.");
      return;
    }
    if (
      resource === "promotions" &&
      values.discount_type === "Percentage" &&
      values.discount_value > 100
    ) {
      setError("Percentage discounts cannot exceed 100%.");
      return;
    }
    const unique = {
      plans: "name",
      promotions: "code",
      users: "email",
      categories: "name",
      trainers: "staff_id",
    }[resource];
    if (
      unique &&
      data[resource].some(
        (r) =>
          r.id !== editing.id &&
          String(r[unique]).toLowerCase() ===
            String(values[unique]).toLowerCase(),
      )
    ) {
      setError("This " + unique.replaceAll("_", " ") + " already exists.");
      return;
    }
    if (
      resource === "staff" &&
      values.user_id &&
      data.staff.some(
        (r) => r.id !== editing.id && r.user_id === values.user_id,
      )
    ) {
      setError("This account is already linked to staff.");
      return;
    }
    if (
      resource === "equipment" &&
      values.last_maintenance_on &&
      values.next_maintenance_on < values.last_maintenance_on
    ) {
      setError("Next maintenance must follow the last maintenance date.");
      return;
    }
    let row = { ...editing, ...values };
    if (resource === "users") {
      row.role_id = data.roles.find((r) => r.name === row.role)?.id;
      if (
        editing.id === user.id &&
        (row.status !== "Active" || row.role !== "Admin") &&
        user.role === "Admin" &&
        !data.users.some(
          (u) =>
            u.id !== user.id && u.role === "Admin" && u.status === "Active",
        )
      ) {
        setError("Keep at least one active administrator.");
        return;
      }
    }
    if (resource === "expenses") row.recorded_by = user.id;
    if (resource === "classes") {
      row.created_by = editing.created_by || user.id;
      if (user.role === "Trainer") row.status = "Draft";
    }
    if (["plans", "expenses"].includes(resource)) row.currency = "MMK";
    if (resource === "subscriptions") {
      const plan = data.plans.find((p) => p.id === values.plan_id);
      try {
        row = {
          ...row,
          ...subscriptionSnapshot(
            plan,
            data.promotions.find((p) => p.id === values.promotion_id),
            values.start_date,
            {
              usedCount: data.subscriptions.filter(
                (s) => s.promotion_id === values.promotion_id,
              ).length,
            },
          ),
          created_by: user.auth_id,
        };
        if (row.bonus_days) {
          const expiry = new Date(row.end_date + "T00:00:00Z");
          expiry.setUTCDate(expiry.getUTCDate() + row.bonus_days);
          row.end_date = expiry.toISOString().slice(0, 10);
        }
      } catch (err) {
        setError(err.message);
        return;
      }
    }
    if (resource === "payments") {
      const sub = data.subscriptions.find(
        (s) => s.id === values.subscription_id,
      );
      const paid = data.payments
        .filter((p) => p.subscription_id === sub.id)
        .reduce((s, p) => s + p.amount, 0);
      if (values.amount > sub.final_price - paid) {
        setError(
          "Amount exceeds the outstanding balance (" +
            money(sub.final_price - paid) +
            ").",
        );
        return;
      }
      row = {
        ...row,
        payment_type: "Subscription",
        member_id: sub.member_id,
        status: "Paid",
        receipt_no: "RC-" + crypto.randomUUID(),
        provider: "Manual",
        currency: sub.currency,
        paid_at: new Date().toISOString(),
        received_by: user.auth_id,
        idempotency_key: crypto.randomUUID(),
      };
    }
    if (resource === "members" && !row.id)
      row.member_code = "MB-" + crypto.randomUUID().slice(0, 8).toUpperCase();
    save(resource, row);
    setEditing(null);
    setError("");
  }
  const columns = cfg.fields.slice(0, 5);
  return (
    <>
      <PageHeader title={cfg.title} description={cfg.description}>
        <ExportButton name={resource} title={cfg.title} rows={rows} />
        {canCreateResource && (
          <button
            className="button primary"
            onClick={() => {
              setEditing({});
              setError("");
            }}
          >
            <Icon name="plus" size={17} />
            Add {cfg.singular}
          </button>
        )}
      </PageHeader>
      {resource === "plans" ? (
        <div className="plan-grid">
          {rows.map((r, i) => (
            <article
              className={"plan-card " + (i === 1 ? "featured" : "")}
              key={r.id}
            >
              <div className="eyebrow">
                {i === 1 ? "MOST POPULAR" : "MEMBERSHIP"}
              </div>
              <Icon name="trainers" size={36} />
              <h2>{r.name}</h2>
              <p>{r.description}</p>
              <div className="plan-price">{money(r.price)}</div>
              <p>
                for {r.duration_months} month{r.duration_months > 1 ? "s" : ""}
              </p>
              <hr />
              {String(r.facilities || "")
                .split(/\r?\n/)
                .map((item) => item.trim())
                .filter(Boolean)
                .map((item, index) => (
                  <p key={index}>
                    <span aria-hidden="true">✓ </span>
                    {item}
                  </p>
                ))}
              <Badge>{r.status}</Badge>
              <button
                className="button secondary full"
                onClick={() => {
                  canUpdateResource ? setEditing(r) : setDetail(r);
                }}
              >
                {canUpdateResource ? "Edit plan" : "View plan"}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <section className="panel">
          <div className="table-toolbar">
            <div className="search-box">
              <Icon name="search" size={18} />
              <input
                aria-label={"Search " + cfg.title}
                placeholder={"Search " + cfg.title.toLowerCase() + "â€¦"}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            {cfg.fields.some((f) => f.key === "status") && (
              <select
                aria-label="Filter status"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option>All</option>
                {cfg.fields
                  .find((f) => f.key === "status")
                  .options.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
              </select>
            )}
            <span className="muted">{rows.length} records</span>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Reference</th>
                  {columns.map((f) => (
                    <th key={f.key}>{f.label}</th>
                  ))}
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={row.id}>
                    <td className="reference">{row.id}</td>
                    {columns.map((f, i) => (
                      <td key={f.key} className={i === 0 ? "strong-cell" : ""}>
                        {i === 0 && resource === "members" ? (
                          <span className="person">
                            <span className="avatar">
                              {row.full_name
                                .split(" ")
                                .map((n) => n[0])
                                .slice(0, 2)
                                .join("")}
                            </span>
                            {display(row, f)}
                          </span>
                        ) : (
                          display(row, f)
                        )}
                      </td>
                    ))}
                    <td>
                      <button
                        className="text-button"
                        onClick={() => setDetail(row)}
                      >
                        View
                      </button>
                      {resource === "payments" && (
                        <a
                          className="text-button"
                          href={
                            "#/receipt?payment=" + encodeURIComponent(row.id)
                          }
                        >
                          Receipt
                        </a>
                      )}
                      {canUpdateResource &&
                        !["payments", "subscriptions"].includes(resource) && (
                          <button
                            className="text-button"
                            onClick={() => {
                              setEditing(row);
                              setError("");
                            }}
                          >
                            Edit
                          </button>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!shown.length && (
              <div className="empty-state">
                <Icon name="search" size={32} />
                <h3>No matching records</h3>
                <p>Try another search or add your first {cfg.singular}.</p>
              </div>
            )}
          </div>
          <div className="table-footer">
            <span>
              {rows.length ? (page - 1) * 8 + 1 : 0}â€“
              {Math.min(page * 8, rows.length)} of {rows.length} records
            </span>
            <div>
              <button
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>{page}</span>
              <button
                disabled={page * 8 >= rows.length}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}
      {editing && (
        <Modal
          title={(editing.id ? "Edit " : "Add ") + cfg.singular}
          onClose={() => setEditing(null)}
        >
          <form onSubmit={submit} className="record-form">
            {cfg.fields
              .filter(
                (f) =>
                  resource !== "subscriptions" ||
                  !["start_date", "end_date"].includes(f.key),
              )
              .map((f) =>
                resource === "subscriptions" && f.key === "plan_id" ? (
                  <SubscriptionDateFields key={f.key} plans={data.plans} />
                ) : (
                  <label key={f.key}>
                    {f.label}
                    {f.optional && <small> optional</small>}
                    {f.options || f.ref ? (
                      <select
                        name={f.key}
                        defaultValue={editing[f.key] || ""}
                        required={!f.optional}
                      >
                        <option value="" disabled={!f.optional}>
                          {f.optional
                            ? "None"
                            : "Select " + f.label.toLowerCase()}
                        </option>
                        {resource === "staff" && f.key === "position" &&
                          editing.position && !f.options.includes(editing.position) && (
                            <option value={editing.position}>{editing.position}</option>
                          )}
                        {f.options
                          ? f.options.map((o) => <option key={o}>{o}</option>)
                          : data[f.ref].map((r) => (
                              <option key={r.id} value={r.id}>
                                {recordLabel(r, f.ref)}
                              </option>
                            ))}
                      </select>
                    ) : f.type === "textarea" ? (
                      <textarea
                        name={f.key}
                        rows={5}
                        required={!f.optional}
                        defaultValue={editing[f.key] || ""}
                        placeholder={f.placeholder}
                        maxLength={2000}
                      />
                    ) : (
                      <input
                        name={f.key}
                        type={f.type || "text"}
                        min={f.min}
                        step={f.type === "number" ? "1" : undefined}
                        required={!f.optional}
                        defaultValue={editing[f.key] || ""}
                        maxLength={200}
                      />
                    )}
                  </label>
                ),
              )}
            {error && (
              <div className="alert" role="alert">
                {error}
              </div>
            )}
            <div className="form-actions">
              <button
                type="button"
                className="button secondary"
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
              <button className="button primary">Save {cfg.singular}</button>
            </div>
          </form>
        </Modal>
      )}
      {detail && (
        <Modal
          title={cfg.singular + " details"}
          onClose={() => setDetail(null)}
        >
          <dl className="detail-list">
            {Object.entries(detail).map(([k, v]) => (
              <div key={k}>
                <dt>{k.replaceAll("_", " ")}</dt>
                <dd>{String(v ?? "â€”")}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}
    </>
  );
}
