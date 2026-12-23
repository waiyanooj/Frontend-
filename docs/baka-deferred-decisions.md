# Baka integration: deferred decisions

- **Daily-pass plan creation:** The daily-pass management page has no creation control. Decide whether a browser creation workflow is required; the backend already exposes a creation endpoint.
- **Intermediate settlement:** The backend accepts an intermediate payment against an outstanding membership balance, while the browser settlement screen requires the full remaining amount. Confirm whether installments beyond the documented two-payment example are supported before changing either behavior.
