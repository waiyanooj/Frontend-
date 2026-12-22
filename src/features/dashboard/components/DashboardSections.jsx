import Icon from '../../../components/ui/Icon';
import Badge from '../../../components/ui/Badge';
import PopularClasses from './PopularClasses';
import { canAccess } from '../../../config/permissions';
import {
  FilterBar,
  RevenueMixSvg,
  PlanDonutSvg,
  PromoCompareSvg,
} from './DashboardWidgets';

const fmtNum = (n) => Number(n || 0).toLocaleString('en-US');

export function OperationsSection({occupied, capacity, occPct, activeMembers, members, gaugeRadius, gaugeDash, gaugeCirc, user, checkedIn, totalUnsettled, unsettledPayments, expiring7d, setSheetType}) {
  return (
    <>
      <section className="exec-shell">
        <div className="exec-section-head">
          <span className="exec-section-label">REAL-TIME OPERATIONS</span>
          <span className="exec-live-text">
            <span className="exec-dot" />
            Live Floor
          </span>
        </div>

        <div className="exec-ops-grid">
          <article className="exec-hero-card">
            <div>
              <div className="exec-hero-badges">
                <span>CURRENTLY IN GYM</span>
                <span className="exec-solid-pill">Live</span>
              </div>
              <div className="exec-hero-value tabular-nums">
                {occupied} <small>/ {capacity}</small>
              </div>
              <div className="exec-hero-sub">{occPct}% Occupied · Peak 6 PM</div>
              <div className="exec-muted-sm">{activeMembers} Active Members · {members.length} Total</div>
            </div>
            <div className="exec-gauge">
              <svg viewBox="0 0 88 88" aria-hidden="true">
                <circle className="exec-gauge-track" cx="44" cy="44" r={gaugeRadius} />
                <circle
                  className="exec-gauge-fill"
                  cx="44"
                  cy="44"
                  r={gaugeRadius}
                  strokeDasharray={`${gaugeDash} ${gaugeCirc}`}
                  transform="rotate(-90 44 44)"
                />
              </svg>
              <span>{occPct}%</span>
            </div>
          </article>

          <div className="exec-ops-side">
            <article className="exec-panel exec-staff-strip">
              <div className="exec-staff-left">
                <span className="exec-shift-tag">SHIFT</span>
                <div>
                  <div className="exec-muted-xs">Staff on Duty</div>
                  <div className="exec-staff-name">{user?.name || 'Staff'} · {user?.role || 'Member'}</div>
                </div>
              </div>
              <div className="exec-staff-count">
                <strong className="tabular-nums">{checkedIn}</strong>
                <span>in</span>
              </div>
            </article>

            <div className="exec-action-tiles">
              <article className="exec-panel exec-tile" onClick={() => setSheetType('unsettled')}>
                <div className="exec-tile-top">
                  <span>Unsettled Balances</span>
                  <span className="exec-chip is-accent">Due</span>
                </div>
                <div className="exec-tile-value tabular-nums">
                  {fmtNum(totalUnsettled)} <small>MMK</small>
                </div>
                <div className="exec-tile-foot">
                  <span>{unsettledPayments.length} partial rows</span>
                  <strong className="is-accent">Open →</strong>
                </div>
              </article>

              <article className="exec-panel exec-tile" onClick={() => setSheetType('expiring')}>
                <div className="exec-tile-top">
                  <span>Expiring (≤ 7d)</span>
                  <span className="exec-chip is-red">Renewal</span>
                </div>
                <div className="exec-tile-value tabular-nums">
                  {expiring7d.length} <small>members</small>
                </div>
                <div className="exec-tile-foot">
                  <span>Follow-up queue</span>
                  <strong className="is-red">Open →</strong>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>


    </>
  );
}

export function FinancialSection({isFinanceView, finCards, setSheetType}) {
  return (
    <>
      {isFinanceView && (
        <section className="exec-block">
          <div className="exec-section-head">
            <span className="exec-section-label">VERIFIED FINANCIALS</span>
            <span className="exec-muted-xs">Click card to inspect records</span>
          </div>
          <div className="exec-fin-grid">
            {finCards.map((card) => (
              <article
                key={card.key}
                className={`${card.accent ? 'exec-hero-card' : 'exec-panel'} exec-fin-card ${card.sheet ? 'is-clickable' : ''}`}
                onClick={() => card.sheet && setSheetType(card.sheet)}
              >
                <div className="exec-fin-top">
                  <div className="exec-fin-head">
                    <span>{card.title}</span>
                    <span className={`exec-chip is-${card.tone}`}>{card.tag}</span>
                  </div>
                  <FilterBar filter={card.filter} onChange={card.setFilter} />
                </div>
                <div>
                  <div className={`exec-fin-value tabular-nums ${card.key === 'net' && card.value < 0 ? 'is-red' : ''}`}>
                    {fmtNum(card.value)} <small>MMK</small>
                  </div>
                  <div className="exec-fin-foot">
                    <span>{card.slice.label}</span>
                    <strong>{card.action}</strong>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}


    </>
  );
}

export function AnalyticsSection({isFinanceView, chartFilter, setChartFilter, chartSlice, plansFilter, setPlansFilter, planRows, user}) {
  return (
    <>
      {isFinanceView ? (
        <section className="exec-analytics-grid">
          <article className="exec-shell exec-chart-card">
            <div className="exec-card-head">
              <div>
                <h3>Revenue Mix</h3>
                <p>Breakdown by Membership, Daily Pass &amp; Class</p>
              </div>
              <FilterBar filter={chartFilter} onChange={setChartFilter} />
            </div>
            <RevenueMixSvg values={chartSlice.mix} label={chartSlice.label} />
          </article>

          <article className="exec-shell exec-plans-card">
            <div className="exec-card-head">
              <div>
                <h3>Plan Breakdown</h3>
                <p>User share &amp; verified revenue</p>
              </div>
              <FilterBar filter={plansFilter} onChange={setPlansFilter} />
            </div>
            <PlanDonutSvg rows={planRows} />
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Plan</th>
                    <th className="is-right">Users</th>
                    <th className="is-right">Verified MMK</th>
                  </tr>
                </thead>
                <tbody>
                  {planRows.map((p) => (
                    <tr key={p.name}>
                      <td>
                        <span className="exec-plan-cell">
                          <i style={{ background: p.color }} />
                          {p.name}
                        </span>
                      </td>
                      <td className="is-right tabular-nums muted">{fmtNum(p.users)}</td>
                      <td className="is-right tabular-nums"><strong>{fmtNum(p.revenue)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </section>
      ) : (
        <div className="dashboard-grid">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Keep the momentum going</h2>
                <p>A good day starts with a clear plan.</p>
              </div>
              <Icon name="trainers" />
            </div>
            <div className="workflow-links">
              {[
                ['classes', 'Manage class schedule', 'Bring your training community together.'],
                ['attendance', 'Member check-in', 'A warm welcome for every workout.'],
                ['members', 'Your members', 'Build lasting connections.'],
              ]
                .filter(([id]) => canAccess(user?.role, id))
                .map(([id, title, desc]) => (
                  <a key={id} href={`#/${id}`}>
                    <span className="stat-icon"><Icon name={id} /></span>
                    <div>
                      <strong>{title}</strong>
                      <p>{desc}</p>
                    </div>
                    <Icon name="chevron" />
                  </a>
                ))}
            </div>
          </section>
          <PopularClasses />
        </div>
      )}


    </>
  );
}

export function PromotionSection({isFinanceView, promoCode, setPromoCode, promo, promotions}) {
  return (
    <>
      {isFinanceView && (
        promo ? <section className="exec-shell exec-promo-section">
          <div className="exec-promo-head">
            <div className="exec-promo-title-row">
              <h2>{promoCode}</h2>
              <span className="exec-date-pill">{promo.dates}</span>
              <Badge tone={promo.tone}>{promo.badge}</Badge>
            </div>
            <div className="exec-promo-select">
              <label htmlFor="promoSelect">Campaign:</label>
              <select
                id="promoSelect"
                className="exec-date-input"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
              >
                {promotions.map((item) => (
                  <option key={item.promotion_id ?? item.id ?? item.code} value={item.code}>{item.code}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="exec-promo-kpis">
            <div className="exec-panel exec-promo-kpi">
              <span>Sign-ups</span>
              <strong className="tabular-nums">{promo.signups}</strong>
              <small>Base {promo.baseSignups} · <em className={promo.upSignups ? 'is-green' : 'is-red'}>{promo.deltaSignups}</em></small>
            </div>
            <div className="exec-panel exec-promo-kpi">
              <span>Net Revenue</span>
              <strong className="tabular-nums">{fmtNum(promo.net)} <small>MMK</small></strong>
              <small>Base {fmtNum(promo.baseNet)} · <em className={promo.upNet ? 'is-green' : 'is-red'}>{promo.deltaNet}</em></small>
            </div>
            <div className="exec-panel exec-promo-kpi">
              <span>ARPU</span>
              <strong className="tabular-nums">{fmtNum(promo.arpu)} <small>MMK</small></strong>
              <small>Base {fmtNum(promo.baseArpu)} · <em className={promo.upArpu ? 'is-green' : 'is-red'}>{promo.deltaArpu}</em></small>
            </div>
            <div className="exec-panel exec-promo-kpi">
              <span>Discount Given</span>
              <strong className="tabular-nums">{fmtNum(promo.discount)} <small>MMK</small></strong>
              <small>{promo.pct}</small>
            </div>
          </div>

          <div className="exec-promo-bottom">
            <div className="exec-panel exec-promo-chart">
              <div className="exec-promo-chart-head">
                <span>BASELINE VS CAMPAIGN COMPARISON</span>
                <small>Net Revenue (MMK)</small>
              </div>
              <PromoCompareSvg baseNet={promo.baseNet} actualNet={promo.net} label={promoCode} />
            </div>
            <div className="exec-hero-card exec-verdict">
              <span className="exec-verdict-icon" aria-hidden="true">💡</span>
              <div>
                <small>CAMPAIGN VERDICT</small>
                <p>{promo.verdict}</p>
              </div>
            </div>
          </div>
        </section> : <section className="exec-shell exec-promo-section">
          <div className="exec-section-head">
            <span className="exec-section-label">PROMOTION PERFORMANCE</span>
            <span className="exec-muted-xs">No promotions found</span>
          </div>
        </section>
      )}


    </>
  );
}

export function FollowUpSection({isFinanceView, user, expiring7d, members}) {
  return (
    <>
      {!isFinanceView && canAccess(user?.role, 'subscriptions') && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Memberships to follow up</h2>
              <p>A timely reminder keeps progress on track.</p>
            </div>
            <a className="text-button" href="#/subscriptions">All subscriptions</a>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Membership plan</th>
                  <th>Expires on</th>
                  <th>Status</th>
                  <th>Subscription</th>
                </tr>
              </thead>
              <tbody>
                {expiring7d.map((sub) => {
                  const member = members.find((m) => m?.id === sub?.member_id);
                  return (
                    <tr key={sub.id}>
                      <td>{member?.full_name || 'Member'}</td>
                      <td>{sub.plan_name_snapshot}</td>
                      <td>{sub.end_date}</td>
                      <td><Badge>Expiring soon</Badge></td>
                      <td className="reference">{sub.id}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!expiring7d.length && <div className="empty-state">No memberships expire in the next 7 days.</div>}
          </div>
        </section>
      )}


    </>
  );
}

export function DetailSheet({sheetData, setSheetType}) {
  return (
    <>
      {sheetData && (
        <div className="exec-backdrop" onClick={(e) => e.target === e.currentTarget && setSheetType(null)}>
          <div className="exec-modal">
            <div className="exec-modal-head">
              <h3>{sheetData.title}</h3>
              <button type="button" className="exec-close-btn" onClick={() => setSheetType(null)}>Close</button>
            </div>
            <div className="exec-modal-body table-scroll">
              <table>
                <thead>
                  <tr>
                    {sheetData.headers.map((h, i) => (
                      <th key={h} className={i === sheetData.headers.length - 1 ? 'is-right' : ''}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sheetData.rows.map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, i) => (
                        <td key={i} className={i === row.length - 1 ? 'is-right tabular-nums' : ''}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {!sheetData.rows.length && <div className="empty-state">No records found.</div>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

