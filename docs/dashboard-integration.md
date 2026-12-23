# Dashboard integration

The Dashboard reads `GET /api/dashboard` using the authenticated session and a session-scoped TanStack Query. It renders only sections returned by the server; Trainer class and booking data is scoped by the backend. Loading and errors are distinct from successful zero counts, and failed requests can be retried. Follow-up records and popularity use the bounded backend results.

Revenue is explicitly unavailable until backend reconciliation is complete. The backend currently documents `monthly: null` and does not define an available monthly response. The chart accepts six dated decimal-string points when that contract is established, and must be reconciled with the final API before enabling revenue.
