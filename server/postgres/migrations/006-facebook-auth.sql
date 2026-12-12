-- Widen the allowlist without changing pending flows, identities or sessions.
ALTER TABLE identity.auth_flows DROP CONSTRAINT auth_flows_provider_check;
ALTER TABLE identity.auth_flows ADD CONSTRAINT auth_flows_provider_check
 CHECK(provider IN('google','apple','facebook'));
