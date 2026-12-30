# AMBER Phase 6 — Known Limitations

1. **External Cloud Hosting Pending Credentials:** Public URLs are not yet provisioned because no hosting account, API token, or persistent-disk billing authorization is configured in this environment.
2. **Development-Mode Operator Identity:** `X-Operator-Id` / `operator_id` provides audit attribution only; it is **not** production authentication (JWT/OIDC is deferred).
3. **No External Emergency Dispatch:** Alert issuance records `delivery_status = "internal_authorized"` internally and does not send SMS, email, or CAP public alerts. AMBER is a research/demonstration platform, not a certified emergency warning system.
4. **SQLite Single-Writer Concurrency:** Suitable for demonstration and single-instance deployments; multi-worker horizontal scaling requires migrating to PostgreSQL + PostGIS.
5. **Real-Data Correlation Overlap:** Existing camera detections (`2026-12-26`) and live FIRMS observations (`2026-12-27`) do not overlap within 180 minutes, so `0` real correlation pairs exist in the current database.
