--
-- PostgreSQL database dump
--

\restrict cKGysRolWUzwPswQagvPgrMc0gQEmqgwJ7XynwCPhRPKwOsbD2FMoM2deAjc1on

-- Dumped from database version 16.10
-- Dumped by pg_dump version 16.10

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: admin_audit; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.admin_audit (
    id bigint NOT NULL,
    admin_id bigint,
    admin_email text DEFAULT ''::text NOT NULL,
    action text NOT NULL,
    target text DEFAULT ''::text NOT NULL,
    detail jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.admin_audit OWNER TO postgres;

--
-- Name: agent_installs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.agent_installs (
    user_id bigint NOT NULL,
    agent_id bigint NOT NULL,
    paused boolean DEFAULT false NOT NULL,
    added_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.agent_installs OWNER TO postgres;

--
-- Name: agent_ratings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.agent_ratings (
    agent_id bigint NOT NULL,
    user_id bigint NOT NULL,
    stars smallint NOT NULL,
    comment text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT agent_ratings_stars_check CHECK (((stars >= 1) AND (stars <= 5)))
);


ALTER TABLE public.agent_ratings OWNER TO postgres;

--
-- Name: agent_runs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.agent_runs (
    id bigint NOT NULL,
    agent_id bigint NOT NULL,
    user_id bigint NOT NULL,
    project_id bigint,
    project_name text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'done'::text NOT NULL,
    result text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    trigger text DEFAULT 'manual'::text NOT NULL,
    changes jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT agent_runs_status_check CHECK ((status = ANY (ARRAY['done'::text, 'failed'::text])))
);


ALTER TABLE public.agent_runs OWNER TO postgres;

--
-- Name: agent_settings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.agent_settings (
    user_id bigint NOT NULL,
    rules jsonb DEFAULT '{}'::jsonb NOT NULL,
    matrix jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.agent_settings OWNER TO postgres;

--
-- Name: agents; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.agents (
    id bigint NOT NULL,
    owner_id bigint NOT NULL,
    title text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    grp text NOT NULL,
    spec jsonb NOT NULL,
    published_spec jsonb,
    status text DEFAULT 'draft'::text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    published_at timestamp with time zone,
    CONSTRAINT agents_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text, 'unpublished'::text])))
);


ALTER TABLE public.agents OWNER TO postgres;

--
-- Name: ai_usage; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.ai_usage (
    id bigint NOT NULL,
    user_id bigint,
    project_id bigint,
    source text DEFAULT 'ai'::text NOT NULL,
    model text DEFAULT ''::text NOT NULL,
    input_tokens integer DEFAULT 0 NOT NULL,
    output_tokens integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.ai_usage OWNER TO postgres;

--
-- Name: app_config; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.app_config (
    key text NOT NULL,
    value jsonb NOT NULL,
    updated_by bigint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.app_config OWNER TO postgres;

--
-- Name: app_secrets; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.app_secrets (
    key text NOT NULL,
    value text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.app_secrets OWNER TO postgres;

--
-- Name: billing_accounts; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.billing_accounts (
    id bigint NOT NULL,
    workspace_id bigint NOT NULL,
    plan_code text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'trial'::text NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    price_cents integer DEFAULT 0 NOT NULL,
    trial_end timestamp with time zone,
    period_start timestamp with time zone,
    period_end timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT billing_accounts_status_check CHECK ((status = ANY (ARRAY['trial'::text, 'active'::text, 'cancelled'::text])))
);


ALTER TABLE public.billing_accounts OWNER TO postgres;

--
-- Name: chat_log; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.chat_log (
    id bigint NOT NULL,
    user_id bigint,
    project_id bigint,
    kind text NOT NULL,
    category text,
    tool text,
    outcome text,
    input_tokens integer DEFAULT 0 NOT NULL,
    output_tokens integer DEFAULT 0 NOT NULL,
    billable boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.chat_log OWNER TO postgres;

--
-- Name: chat_messages; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.chat_messages (
    id bigint NOT NULL,
    thread_id bigint NOT NULL,
    role text NOT NULL,
    text text DEFAULT ''::text NOT NULL,
    tool_calls jsonb,
    card jsonb,
    feedback smallint,
    meta jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chat_messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text, 'tool'::text])))
);


ALTER TABLE public.chat_messages OWNER TO postgres;

--
-- Name: chat_suggest_state; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.chat_suggest_state (
    user_id bigint NOT NULL,
    project_id bigint DEFAULT 0 NOT NULL,
    rule text NOT NULL,
    sig text DEFAULT ''::text NOT NULL,
    mode text NOT NULL,
    until_day text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.chat_suggest_state OWNER TO postgres;

--
-- Name: chat_threads; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.chat_threads (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    project_id bigint,
    summary text DEFAULT ''::text NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    pinned boolean DEFAULT false NOT NULL
);


ALTER TABLE public.chat_threads OWNER TO postgres;

--
-- Name: dash_layouts; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.dash_layouts (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    scope text NOT NULL,
    name text NOT NULL,
    layout jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT dash_layouts_scope_check CHECK ((scope = ANY (ARRAY['portfolio'::text, 'project'::text])))
);


ALTER TABLE public.dash_layouts OWNER TO postgres;

--
-- Name: email_abuse; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.email_abuse (
    id bigint NOT NULL,
    share_id bigint,
    owner_id bigint,
    to_email text DEFAULT ''::text NOT NULL,
    template text DEFAULT ''::text NOT NULL,
    reason text DEFAULT ''::text NOT NULL,
    ip text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.email_abuse OWNER TO postgres;

--
-- Name: email_log; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.email_log (
    id bigint NOT NULL,
    template text NOT NULL,
    to_email text NOT NULL,
    user_id bigint,
    sender_id bigint,
    project_id bigint,
    subject text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'queued'::text NOT NULL,
    error text DEFAULT ''::text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    next_at timestamp with time zone,
    provider_id text,
    dedupe text,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    sent_at timestamp with time zone
);


ALTER TABLE public.email_log OWNER TO postgres;

--
-- Name: email_state; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.email_state (
    user_id bigint NOT NULL,
    verified_at timestamp with time zone,
    prefs jsonb DEFAULT '{}'::jsonb NOT NULL,
    paused_until timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.email_state OWNER TO postgres;

--
-- Name: email_suppressions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.email_suppressions (
    email text NOT NULL,
    reason text DEFAULT 'manual'::text NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.email_suppressions OWNER TO postgres;

--
-- Name: email_tokens; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.email_tokens (
    token_hash text NOT NULL,
    user_id bigint NOT NULL,
    kind text NOT NULL,
    email text DEFAULT ''::text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.email_tokens OWNER TO postgres;

--
-- Name: error_log; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.error_log (
    id bigint NOT NULL,
    user_id bigint,
    kind text NOT NULL,
    status integer,
    method text DEFAULT ''::text NOT NULL,
    path text DEFAULT ''::text NOT NULL,
    message text DEFAULT ''::text NOT NULL,
    stack text DEFAULT ''::text NOT NULL,
    ref text DEFAULT ''::text NOT NULL,
    agent text DEFAULT ''::text NOT NULL,
    resolved boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT error_log_kind_check CHECK ((kind = ANY (ARRAY['server'::text, 'browser'::text])))
);


ALTER TABLE public.error_log OWNER TO postgres;

--
-- Name: health_beats; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.health_beats (
    beat timestamp with time zone NOT NULL,
    db_ms integer DEFAULT 0 NOT NULL,
    mem_mb integer DEFAULT 0 NOT NULL
);


ALTER TABLE public.health_beats OWNER TO postgres;

--
-- Name: id_blocks; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.id_blocks
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.id_blocks OWNER TO postgres;

--
-- Name: meeting_audio; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.meeting_audio (
    meeting_id bigint NOT NULL,
    filename text,
    mime text,
    size integer NOT NULL,
    data bytea NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.meeting_audio OWNER TO postgres;

--
-- Name: meetings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.meetings (
    id bigint NOT NULL,
    project_id bigint NOT NULL,
    owner_id bigint NOT NULL,
    title text NOT NULL,
    meeting_at timestamp with time zone,
    duration_sec integer DEFAULT 0 NOT NULL,
    language text DEFAULT 'auto'::text NOT NULL,
    minutes_lang text DEFAULT 'auto'::text NOT NULL,
    source text DEFAULT 'upload'::text NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    stage text,
    error text,
    notes text,
    attendees jsonb DEFAULT '[]'::jsonb NOT NULL,
    speakers jsonb DEFAULT '{}'::jsonb NOT NULL,
    transcript jsonb DEFAULT '[]'::jsonb NOT NULL,
    minutes jsonb,
    applied jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT meetings_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'uploaded'::text, 'transcribing'::text, 'summarizing'::text, 'ready'::text, 'failed'::text])))
);


ALTER TABLE public.meetings OWNER TO postgres;

--
-- Name: notifications; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notifications (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    project_id bigint DEFAULT 0 NOT NULL,
    kind text NOT NULL,
    sig text DEFAULT ''::text NOT NULL,
    n integer DEFAULT 0 NOT NULL,
    extra jsonb DEFAULT '{}'::jsonb NOT NULL,
    read_at timestamp with time zone,
    dismissed boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    pinned boolean DEFAULT false NOT NULL
);


ALTER TABLE public.notifications OWNER TO postgres;

--
-- Name: oauth_states; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.oauth_states (
    state_hash text NOT NULL,
    user_id bigint NOT NULL,
    kind text NOT NULL,
    redirect_uri text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL
);


ALTER TABLE public.oauth_states OWNER TO postgres;

--
-- Name: org_audit; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.org_audit (
    id bigint NOT NULL,
    workspace_id bigint NOT NULL,
    actor_id bigint,
    action text NOT NULL,
    meta jsonb DEFAULT '{}'::jsonb NOT NULL,
    ip text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.org_audit OWNER TO postgres;

--
-- Name: password_resets; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.password_resets (
    token_hash text NOT NULL,
    user_id bigint NOT NULL,
    created_by bigint,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.password_resets OWNER TO postgres;

--
-- Name: payments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.payments (
    id bigint NOT NULL,
    user_id bigint,
    email text DEFAULT ''::text NOT NULL,
    amount_cents bigint NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    kind text DEFAULT 'payment'::text NOT NULL,
    status text DEFAULT 'paid'::text NOT NULL,
    method text DEFAULT ''::text NOT NULL,
    reference text DEFAULT ''::text NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    paid_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT payments_kind_check CHECK ((kind = ANY (ARRAY['payment'::text, 'refund'::text]))),
    CONSTRAINT payments_status_check CHECK ((status = ANY (ARRAY['paid'::text, 'demo'::text])))
);


ALTER TABLE public.payments OWNER TO postgres;

--
-- Name: plans; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.plans (
    code text NOT NULL,
    name text NOT NULL,
    audience text DEFAULT 'individual'::text NOT NULL,
    price_cents integer DEFAULT 0 NOT NULL,
    period_days integer DEFAULT 30 NOT NULL,
    units_included bigint DEFAULT 0 NOT NULL,
    entitlements jsonb DEFAULT '{}'::jsonb NOT NULL,
    active boolean DEFAULT true NOT NULL,
    CONSTRAINT plans_audience_check CHECK ((audience = ANY (ARRAY['individual'::text, 'organization'::text])))
);


ALTER TABLE public.plans OWNER TO postgres;

--
-- Name: project_files; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.project_files (
    id bigint NOT NULL,
    project_id bigint NOT NULL,
    doc_id bigint,
    filename text NOT NULL,
    mime text,
    size integer NOT NULL,
    data bytea NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.project_files OWNER TO postgres;

--
-- Name: project_handovers; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.project_handovers (
    id bigint NOT NULL,
    workspace_id bigint NOT NULL,
    project_id bigint NOT NULL,
    from_user_id bigint,
    to_user_id bigint,
    status text DEFAULT 'open'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    done_at timestamp with time zone,
    done_by bigint,
    CONSTRAINT project_handovers_status_check CHECK ((status = ANY (ARRAY['open'::text, 'done'::text])))
);


ALTER TABLE public.project_handovers OWNER TO postgres;

--
-- Name: project_members; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.project_members (
    project_id bigint NOT NULL,
    user_id bigint NOT NULL,
    role text NOT NULL,
    added_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT project_members_role_check CHECK ((role = ANY (ARRAY['manager'::text, 'editor'::text, 'viewer'::text])))
);


ALTER TABLE public.project_members OWNER TO postgres;

--
-- Name: project_parts; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.project_parts (
    project_id bigint NOT NULL,
    k text NOT NULL,
    data jsonb NOT NULL
);


ALTER TABLE public.project_parts OWNER TO postgres;

--
-- Name: project_rollups; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.project_rollups (
    project_id bigint NOT NULL,
    workspace_id bigint,
    parent_id bigint,
    status text DEFAULT ''::text NOT NULL,
    health text DEFAULT ''::text NOT NULL,
    progress numeric,
    planned numeric,
    spi numeric,
    overdue integer DEFAULT 0 NOT NULL,
    tasks integer DEFAULT 0 NOT NULL,
    pending_review integer DEFAULT 0 NOT NULL,
    value numeric DEFAULT 0 NOT NULL,
    currency text DEFAULT ''::text NOT NULL,
    forecast_end text,
    contract_end text,
    project_version integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.project_rollups OWNER TO postgres;

--
-- Name: project_snapshots; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.project_snapshots (
    project_id bigint NOT NULL,
    snap_date date NOT NULL,
    figures jsonb NOT NULL,
    taken_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.project_snapshots OWNER TO postgres;

--
-- Name: projects; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.projects (
    id bigint NOT NULL,
    owner_id bigint NOT NULL,
    data jsonb NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    workspace_id bigint,
    parent_id bigint
);


ALTER TABLE public.projects OWNER TO postgres;

--
-- Name: report_shares; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.report_shares (
    id bigint NOT NULL,
    token_hash text NOT NULL,
    owner_id bigint NOT NULL,
    project_id bigint,
    kind text DEFAULT 'report'::text NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    project_name text DEFAULT ''::text NOT NULL,
    report_type text DEFAULT ''::text NOT NULL,
    period text DEFAULT ''::text NOT NULL,
    status_line text DEFAULT ''::text NOT NULL,
    message text DEFAULT ''::text NOT NULL,
    filename text NOT NULL,
    mime text DEFAULT 'application/octet-stream'::text NOT NULL,
    size integer DEFAULT 0 NOT NULL,
    data bytea NOT NULL,
    recipients jsonb DEFAULT '[]'::jsonb NOT NULL,
    passcode_salt text,
    passcode_hash text,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    views integer DEFAULT 0 NOT NULL,
    downloads integer DEFAULT 0 NOT NULL,
    last_viewed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.report_shares OWNER TO postgres;

--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.schema_migrations (
    version integer NOT NULL,
    applied_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.schema_migrations OWNER TO postgres;

--
-- Name: scim_tokens; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.scim_tokens (
    id bigint NOT NULL,
    workspace_id bigint NOT NULL,
    token_hash text NOT NULL,
    created_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used timestamp with time zone,
    revoked boolean DEFAULT false NOT NULL
);


ALTER TABLE public.scim_tokens OWNER TO postgres;

--
-- Name: security_events; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.security_events (
    id bigint NOT NULL,
    type text NOT NULL,
    severity text DEFAULT 'info'::text NOT NULL,
    user_id bigint,
    email text,
    ip text DEFAULT ''::text NOT NULL,
    path text DEFAULT ''::text NOT NULL,
    detail jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.security_events OWNER TO postgres;

--
-- Name: sessions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.sessions (
    token_hash text NOT NULL,
    user_id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL
);


ALTER TABLE public.sessions OWNER TO postgres;

--
-- Name: structure_nodes; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.structure_nodes (
    id bigint NOT NULL,
    workspace_id bigint NOT NULL,
    kind text NOT NULL,
    parent_id bigint,
    name text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT structure_nodes_kind_check CHECK ((kind = ANY (ARRAY['portfolio'::text, 'program'::text])))
);


ALTER TABLE public.structure_nodes OWNER TO postgres;

--
-- Name: subscription_events; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.subscription_events (
    id bigint NOT NULL,
    billing_account_id bigint NOT NULL,
    kind text NOT NULL,
    from_plan text DEFAULT ''::text NOT NULL,
    to_plan text DEFAULT ''::text NOT NULL,
    amount_cents bigint DEFAULT 0 NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    effective_at timestamp with time zone DEFAULT now() NOT NULL,
    meta jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.subscription_events OWNER TO postgres;

--
-- Name: subscriptions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.subscriptions (
    user_id bigint NOT NULL,
    status text DEFAULT 'trial'::text NOT NULL,
    plan text DEFAULT 'Monthly'::text NOT NULL,
    trial_start timestamp with time zone DEFAULT now() NOT NULL,
    trial_end timestamp with time zone NOT NULL,
    period_start timestamp with time zone,
    period_end timestamp with time zone,
    price_cents integer DEFAULT 2500 NOT NULL,
    token_limit bigint DEFAULT 10000000 NOT NULL,
    auto_renew boolean DEFAULT true NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT subscriptions_status_check CHECK ((status = ANY (ARRAY['trial'::text, 'active'::text, 'cancelled'::text])))
);


ALTER TABLE public.subscriptions OWNER TO postgres;

--
-- Name: ticket_events; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.ticket_events (
    id bigint NOT NULL,
    ticket_id bigint NOT NULL,
    actor_kind text NOT NULL,
    actor_id bigint,
    type text NOT NULL,
    message text DEFAULT ''::text NOT NULL,
    detail jsonb DEFAULT '{}'::jsonb NOT NULL,
    visible boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ticket_events_actor_kind_check CHECK ((actor_kind = ANY (ARRAY['reporter'::text, 'admin'::text, 'ai'::text, 'system'::text])))
);


ALTER TABLE public.ticket_events OWNER TO postgres;

--
-- Name: ticket_numbers; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.ticket_numbers
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ticket_numbers OWNER TO postgres;

--
-- Name: tickets; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.tickets (
    id bigint NOT NULL,
    number bigint DEFAULT nextval('public.ticket_numbers'::regclass) NOT NULL,
    reporter_id bigint,
    kind text NOT NULL,
    source text DEFAULT 'manual'::text NOT NULL,
    title text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'reported'::text NOT NULL,
    severity text DEFAULT 'medium'::text NOT NULL,
    fingerprint text DEFAULT ''::text NOT NULL,
    duplicate_of bigint,
    occurrences integer DEFAULT 1 NOT NULL,
    context jsonb DEFAULT '{}'::jsonb NOT NULL,
    triage jsonb DEFAULT '{}'::jsonb NOT NULL,
    fix jsonb DEFAULT '{}'::jsonb NOT NULL,
    fix_attempts integer DEFAULT 0 NOT NULL,
    reopened integer DEFAULT 0 NOT NULL,
    reporter_unread boolean DEFAULT false NOT NULL,
    admin_unread boolean DEFAULT true NOT NULL,
    confirmed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    closed_at timestamp with time zone,
    CONSTRAINT tickets_kind_check CHECK ((kind = ANY (ARRAY['bug'::text, 'enhancement'::text, 'question'::text]))),
    CONSTRAINT tickets_severity_check CHECK ((severity = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'critical'::text]))),
    CONSTRAINT tickets_source_check CHECK ((source = ANY (ARRAY['manual'::text, 'auto_error'::text]))),
    CONSTRAINT tickets_status_check CHECK ((status = ANY (ARRAY['reported'::text, 'triaged'::text, 'needs_info'::text, 'fixing'::text, 'needs_attention'::text, 'fixed_dev'::text, 'ready_publish'::text, 'published'::text, 'wont_fix'::text, 'duplicate'::text])))
);


ALTER TABLE public.tickets OWNER TO postgres;

--
-- Name: token_ledger; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.token_ledger (
    id bigint NOT NULL,
    workspace_id bigint,
    user_id bigint,
    project_id bigint,
    program_id bigint,
    portfolio_id bigint,
    feature text DEFAULT 'ai'::text NOT NULL,
    model text DEFAULT ''::text NOT NULL,
    input_tokens integer DEFAULT 0 NOT NULL,
    output_tokens integer DEFAULT 0 NOT NULL,
    units numeric DEFAULT 0 NOT NULL,
    cost_micros bigint DEFAULT 0 NOT NULL,
    billable boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.token_ledger OWNER TO postgres;

--
-- Name: token_wallets; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.token_wallets (
    workspace_id bigint NOT NULL,
    period_start timestamp with time zone,
    period_end timestamp with time zone,
    units_included numeric DEFAULT 0 NOT NULL,
    units_purchased numeric DEFAULT 0 NOT NULL,
    overage_policy text DEFAULT 'stop'::text NOT NULL,
    overage_cap_units numeric DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT token_wallets_overage_policy_check CHECK ((overage_policy = ANY (ARRAY['stop'::text, 'capped'::text])))
);


ALTER TABLE public.token_wallets OWNER TO postgres;

--
-- Name: usage_events; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.usage_events (
    id bigint NOT NULL,
    user_id bigint,
    sid text NOT NULL,
    kind text NOT NULL,
    screen text DEFAULT ''::text NOT NULL,
    target text DEFAULT ''::text NOT NULL,
    ms integer DEFAULT 0 NOT NULL,
    device text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.usage_events OWNER TO postgres;

--
-- Name: user_flags; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_flags (
    user_id bigint NOT NULL,
    is_super boolean DEFAULT false NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    last_seen_at timestamp with time zone,
    CONSTRAINT user_flags_status_check CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text])))
);


ALTER TABLE public.user_flags OWNER TO postgres;

--
-- Name: users; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    email text NOT NULL,
    name text NOT NULL,
    pw_salt text NOT NULL,
    pw_hash text NOT NULL,
    prefs jsonb DEFAULT '{}'::jsonb NOT NULL,
    avatar text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.users OWNER TO postgres;

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO postgres;

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: widget_installs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.widget_installs (
    user_id bigint NOT NULL,
    widget_id bigint NOT NULL,
    scope text NOT NULL,
    added_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT widget_installs_scope_check CHECK ((scope = ANY (ARRAY['portfolio'::text, 'project'::text])))
);


ALTER TABLE public.widget_installs OWNER TO postgres;

--
-- Name: widget_ratings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.widget_ratings (
    widget_id bigint NOT NULL,
    user_id bigint NOT NULL,
    stars smallint NOT NULL,
    comment text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT widget_ratings_stars_check CHECK (((stars >= 1) AND (stars <= 5)))
);


ALTER TABLE public.widget_ratings OWNER TO postgres;

--
-- Name: widgets; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.widgets (
    id bigint NOT NULL,
    owner_id bigint NOT NULL,
    title text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    grp text NOT NULL,
    spec jsonb NOT NULL,
    published_spec jsonb,
    status text DEFAULT 'draft'::text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    published_at timestamp with time zone,
    CONSTRAINT widgets_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text, 'unpublished'::text])))
);


ALTER TABLE public.widgets OWNER TO postgres;

--
-- Name: workspace_invites; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.workspace_invites (
    id bigint NOT NULL,
    workspace_id bigint NOT NULL,
    email text NOT NULL,
    role text NOT NULL,
    invited_by bigint,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    decided_at timestamp with time zone,
    scope_type text DEFAULT 'organization'::text NOT NULL,
    scope_id bigint DEFAULT 0 NOT NULL,
    CONSTRAINT workspace_invites_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'pmo_director'::text, 'program_manager'::text, 'project_manager'::text, 'viewer'::text, 'auditor'::text]))),
    CONSTRAINT workspace_invites_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'revoked'::text])))
);


ALTER TABLE public.workspace_invites OWNER TO postgres;

--
-- Name: workspace_members; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.workspace_members (
    workspace_id bigint NOT NULL,
    user_id bigint NOT NULL,
    role text NOT NULL,
    scope_type text DEFAULT 'organization'::text NOT NULL,
    scope_id bigint DEFAULT 0 NOT NULL,
    granted_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT workspace_members_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'pmo_director'::text, 'program_manager'::text, 'project_manager'::text, 'viewer'::text, 'auditor'::text]))),
    CONSTRAINT workspace_members_scope_type_check CHECK ((scope_type = ANY (ARRAY['organization'::text, 'portfolio'::text, 'program'::text, 'project'::text])))
);


ALTER TABLE public.workspace_members OWNER TO postgres;

--
-- Name: workspaces; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.workspaces (
    id bigint NOT NULL,
    kind text DEFAULT 'personal'::text NOT NULL,
    name text DEFAULT ''::text NOT NULL,
    owner_id bigint,
    settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT workspaces_kind_check CHECK ((kind = ANY (ARRAY['personal'::text, 'business'::text])))
);


ALTER TABLE public.workspaces OWNER TO postgres;

--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Data for Name: admin_audit; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.admin_audit (id, admin_id, admin_email, action, target, detail, created_at) FROM stdin;
\.


--
-- Data for Name: agent_installs; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.agent_installs (user_id, agent_id, paused, added_at) FROM stdin;
\.


--
-- Data for Name: agent_ratings; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.agent_ratings (agent_id, user_id, stars, comment, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: agent_runs; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.agent_runs (id, agent_id, user_id, project_id, project_name, status, result, created_at, trigger, changes) FROM stdin;
\.


--
-- Data for Name: agent_settings; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.agent_settings (user_id, rules, matrix, updated_at) FROM stdin;
\.


--
-- Data for Name: agents; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.agents (id, owner_id, title, description, grp, spec, published_spec, status, version, created_at, updated_at, published_at) FROM stdin;
\.


--
-- Data for Name: ai_usage; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.ai_usage (id, user_id, project_id, source, model, input_tokens, output_tokens, created_at) FROM stdin;
\.


--
-- Data for Name: app_config; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.app_config (key, value, updated_by, updated_at) FROM stdin;
\.


--
-- Data for Name: app_secrets; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.app_secrets (key, value, created_at) FROM stdin;
\.


--
-- Data for Name: billing_accounts; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.billing_accounts (id, workspace_id, plan_code, status, currency, price_cents, trial_end, period_start, period_end, created_at) FROM stdin;
\.


--
-- Data for Name: chat_log; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.chat_log (id, user_id, project_id, kind, category, tool, outcome, input_tokens, output_tokens, billable, created_at) FROM stdin;
\.


--
-- Data for Name: chat_messages; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.chat_messages (id, thread_id, role, text, tool_calls, card, feedback, meta, created_at) FROM stdin;
\.


--
-- Data for Name: chat_suggest_state; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.chat_suggest_state (user_id, project_id, rule, sig, mode, until_day, created_at) FROM stdin;
\.


--
-- Data for Name: chat_threads; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.chat_threads (id, user_id, project_id, summary, archived, created_at, updated_at, title, pinned) FROM stdin;
\.


--
-- Data for Name: dash_layouts; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.dash_layouts (id, user_id, scope, name, layout, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: email_abuse; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.email_abuse (id, share_id, owner_id, to_email, template, reason, ip, status, created_at) FROM stdin;
\.


--
-- Data for Name: email_log; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.email_log (id, template, to_email, user_id, sender_id, project_id, subject, status, error, attempts, next_at, provider_id, dedupe, payload, created_at, sent_at) FROM stdin;
\.


--
-- Data for Name: email_state; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.email_state (user_id, verified_at, prefs, paused_until, updated_at) FROM stdin;
\.


--
-- Data for Name: email_suppressions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.email_suppressions (email, reason, note, created_at) FROM stdin;
\.


--
-- Data for Name: email_tokens; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.email_tokens (token_hash, user_id, kind, email, expires_at, used_at, created_at) FROM stdin;
\.


--
-- Data for Name: error_log; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.error_log (id, user_id, kind, status, method, path, message, stack, ref, agent, resolved, created_at) FROM stdin;
\.


--
-- Data for Name: health_beats; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.health_beats (beat, db_ms, mem_mb) FROM stdin;
2026-12-11 11:25:00+00	19	90
2026-12-11 11:26:00+00	13	95
2026-12-11 11:27:00+00	13	95
2026-12-11 11:28:00+00	10	96
2026-12-11 11:29:00+00	9	96
2026-12-11 11:30:00+00	14	96
2026-12-11 11:31:00+00	10	96
2026-12-11 11:32:00+00	18	96
2026-12-11 11:33:00+00	13	96
2026-12-11 11:34:00+00	11	96
2026-12-11 11:35:00+00	18	96
2026-12-11 11:36:00+00	12	96
2026-12-11 11:37:00+00	10	97
2026-12-11 11:38:00+00	11	97
2026-12-11 11:39:00+00	11	97
2026-12-11 11:40:00+00	9	97
2026-12-11 11:41:00+00	12	97
2026-12-11 11:42:00+00	12	97
2026-12-11 11:43:00+00	10	97
2026-12-11 11:44:00+00	10	97
2026-12-11 11:45:00+00	9	97
2026-12-11 11:46:00+00	10	97
2026-12-11 11:47:00+00	9	97
2026-12-11 11:48:00+00	9	97
2026-12-11 11:49:00+00	9	97
2026-12-11 11:50:00+00	15	97
2026-12-11 11:51:00+00	10	97
2026-12-11 11:52:00+00	9	97
2026-12-11 11:53:00+00	9	97
2026-12-11 11:54:00+00	10	97
2026-12-11 11:55:00+00	9	97
2026-12-11 11:56:00+00	10	97
2026-12-14 06:33:00+00	18	88
2026-12-14 06:34:00+00	21	94
2026-12-14 06:35:00+00	22	88
2026-12-14 06:36:00+00	26	87
2026-12-14 06:37:00+00	17	87
2026-12-14 06:38:00+00	10	87
2026-12-14 06:39:00+00	11	88
2026-12-14 06:40:00+00	10	88
2026-12-14 06:41:00+00	16	88
2026-12-14 06:42:00+00	9	88
2026-12-14 06:43:00+00	25	88
2026-12-14 06:44:00+00	13	89
2026-12-14 06:45:00+00	80	89
2026-12-14 06:46:00+00	22	89
2026-12-14 06:47:00+00	13	89
2026-12-14 06:48:00+00	15	90
2026-12-14 06:49:00+00	8	90
2026-12-14 06:50:00+00	12	90
2026-12-14 06:51:00+00	30	90
2026-12-14 06:52:00+00	17	90
2026-12-14 06:53:00+00	16	90
2026-12-14 06:54:00+00	17	90
2026-12-14 06:55:00+00	18	90
2026-12-14 06:56:00+00	22	90
2026-12-14 06:57:00+00	20	90
2026-12-14 06:58:00+00	16	90
2026-12-14 10:48:00+00	17	88
2026-12-14 10:49:00+00	18	87
2026-12-14 10:50:00+00	9	88
2026-12-14 10:51:00+00	18	88
2026-12-14 10:52:00+00	7	96
2026-12-14 10:53:00+00	1	97
2026-12-14 10:54:00+00	1	113
2026-12-14 10:55:00+00	11	113
2026-12-14 10:56:00+00	9	113
2026-12-14 10:57:00+00	15	113
2026-12-14 10:58:00+00	133	113
2026-12-14 10:59:00+00	9	113
2026-12-14 11:00:00+00	10	113
2026-12-14 11:01:00+00	9	113
2026-12-14 11:02:00+00	8	113
2026-12-14 11:03:00+00	9	113
2026-12-14 11:04:00+00	16	113
2026-12-14 11:05:00+00	9	113
2026-12-14 11:06:00+00	13	113
2026-12-14 11:07:00+00	8	113
2026-12-14 11:08:00+00	141	113
2026-12-14 11:09:00+00	9	113
2026-12-14 11:10:00+00	13	113
2026-12-14 11:11:00+00	10	113
2026-12-14 11:12:00+00	9	113
2026-12-14 11:13:00+00	15	113
2026-12-14 11:14:00+00	8	113
2026-12-14 11:15:00+00	21	113
2026-12-14 11:16:00+00	9	113
2026-12-14 11:17:00+00	9	113
2026-12-14 11:18:00+00	90	113
2026-12-14 11:19:00+00	11	113
2026-12-14 11:20:00+00	13	113
2026-12-14 11:21:00+00	20	113
2026-12-14 11:22:00+00	9	114
2026-12-14 11:23:00+00	10	114
2026-12-14 11:24:00+00	15	114
2026-12-14 11:25:00+00	8	114
2026-12-14 11:26:00+00	13	114
2026-12-14 11:27:00+00	9	114
2026-12-14 11:28:00+00	85	114
2026-12-14 11:29:00+00	23	114
2026-12-14 11:30:00+00	9	114
2026-12-14 11:31:00+00	9	114
2026-12-14 11:32:00+00	8	114
2026-12-14 11:33:00+00	8	114
2026-12-14 11:34:00+00	8	114
2026-12-14 11:35:00+00	16	114
2026-12-14 11:36:00+00	9	114
2026-12-14 11:37:00+00	10	114
2026-12-14 11:38:00+00	94	114
2026-12-14 11:39:00+00	10	114
2026-12-14 11:40:00+00	16	114
2026-12-14 11:41:00+00	25	76
2026-12-14 11:42:00+00	8	114
2026-12-14 11:43:00+00	8	114
2026-12-14 11:44:00+00	18	114
2026-12-14 11:45:00+00	9	114
2026-12-14 11:46:00+00	9	114
2026-12-14 11:47:00+00	10	114
2026-12-14 11:48:00+00	98	115
2026-12-14 11:49:00+00	20	115
2026-12-14 11:50:00+00	9	115
2026-12-14 11:51:00+00	8	115
2026-12-14 11:52:00+00	23	115
2026-12-14 11:53:00+00	8	115
2026-12-14 11:54:00+00	10	115
2026-12-14 11:55:00+00	21	76
2026-12-14 11:56:00+00	12	80
2026-12-14 11:57:00+00	24	81
2026-12-14 11:58:00+00	9	86
2026-12-14 11:59:00+00	13	86
2026-12-14 12:00:00+00	1	99
2026-12-14 12:01:00+00	16	99
2026-12-14 12:02:00+00	15	100
2026-12-14 12:03:00+00	16	100
2026-12-14 12:04:00+00	10	100
2026-12-14 12:05:00+00	10	100
2026-12-14 12:06:00+00	16	100
2026-12-14 12:07:00+00	9	100
2026-12-14 12:08:00+00	17	101
2026-12-14 12:09:00+00	10	101
2026-12-14 12:10:00+00	10	101
2026-12-14 12:11:00+00	9	101
2026-12-14 12:12:00+00	16	101
2026-12-14 12:13:00+00	9	101
2026-12-14 12:14:00+00	10	101
2026-12-14 12:15:00+00	10	101
2026-12-14 12:16:00+00	13	101
2026-12-14 12:17:00+00	13	101
2026-12-14 12:18:00+00	24	101
2026-12-14 12:19:00+00	19	101
2026-12-14 12:20:00+00	19	101
2026-12-14 12:21:00+00	14	101
2026-12-14 12:22:00+00	10	101
2026-12-14 12:23:00+00	11	101
2026-12-14 12:24:00+00	14	102
2026-12-14 12:25:00+00	16	102
2026-12-14 12:26:00+00	13	102
2026-12-14 12:27:00+00	14	103
2026-12-14 12:28:00+00	20	103
2026-12-14 12:29:00+00	14	102
2026-12-14 12:30:00+00	13	103
2026-12-14 12:31:00+00	12	103
2026-12-14 12:32:00+00	12	103
2026-12-14 12:33:00+00	15	103
2026-12-14 12:34:00+00	12	102
2026-12-14 12:35:00+00	12	102
2026-12-14 12:36:00+00	12	102
2026-12-14 12:37:00+00	15	102
2026-12-14 12:38:00+00	16	102
2026-12-14 12:39:00+00	11	103
2026-12-14 12:40:00+00	31	103
2026-12-14 12:41:00+00	11	103
2026-12-14 12:42:00+00	13	103
2026-12-14 12:43:00+00	16	104
2026-12-14 12:44:00+00	12	104
2026-12-14 12:45:00+00	10	104
2026-12-14 12:46:00+00	16	104
2026-12-14 12:47:00+00	15	104
2026-12-14 12:48:00+00	14	104
2026-12-14 12:49:00+00	12	104
2026-12-14 12:50:00+00	13	103
2026-12-14 12:51:00+00	15	103
2026-12-14 12:52:00+00	11	103
2026-12-14 12:53:00+00	10	103
2026-12-14 12:54:00+00	18	104
2026-12-14 12:55:00+00	2	104
2026-12-14 12:56:00+00	14	104
2026-12-14 12:57:00+00	12	104
2026-12-14 12:58:00+00	13	104
2026-12-14 12:59:00+00	14	105
2026-12-14 13:00:00+00	10	105
2026-12-14 13:01:00+00	11	105
2026-12-14 13:02:00+00	13	106
2026-12-14 13:03:00+00	9	105
2026-12-14 13:04:00+00	14	105
2026-12-14 13:05:00+00	14	105
2026-12-14 13:06:00+00	16	105
2026-12-14 13:07:00+00	11	105
2026-12-14 13:08:00+00	26	104
2026-12-14 13:09:00+00	15	104
2026-12-14 13:10:00+00	17	105
2026-12-14 13:11:00+00	15	104
2026-12-14 13:12:00+00	9	104
2026-12-14 13:13:00+00	10	105
2026-12-14 13:14:00+00	11	105
2026-12-14 13:15:00+00	13	105
2026-12-14 13:16:00+00	14	106
2026-12-14 13:17:00+00	16	106
2026-12-14 13:18:00+00	15	106
2026-12-14 13:19:00+00	14	106
2026-12-14 13:20:00+00	15	106
2026-12-14 13:21:00+00	11	106
2026-12-14 13:22:00+00	9	106
2026-12-14 13:23:00+00	10	106
2026-12-14 13:24:00+00	15	106
2026-12-14 13:25:00+00	12	105
2026-12-14 13:26:00+00	16	105
2026-12-14 13:27:00+00	26	105
2026-12-14 13:28:00+00	13	106
2026-12-14 13:29:00+00	9	106
2026-12-14 13:30:00+00	14	106
2026-12-14 13:31:00+00	14	106
2026-12-14 13:32:00+00	8	106
2026-12-14 13:33:00+00	12	106
2026-12-14 13:34:00+00	14	107
2026-12-14 13:35:00+00	14	107
2026-12-14 13:36:00+00	9	107
2026-12-14 13:37:00+00	14	107
2026-12-14 13:38:00+00	12	107
2026-12-14 13:39:00+00	12	107
2026-12-14 13:40:00+00	10	107
2026-12-14 13:41:00+00	12	107
2026-12-14 13:42:00+00	16	107
2026-12-14 13:43:00+00	10	107
2026-12-14 13:44:00+00	17	106
2026-12-14 13:45:00+00	14	107
2026-12-14 13:46:00+00	14	107
2026-12-14 13:47:00+00	12	107
2026-12-14 13:48:00+00	18	107
2026-12-14 13:49:00+00	15	107
2026-12-14 13:50:00+00	9	108
2026-12-14 13:51:00+00	21	108
2026-12-14 13:52:00+00	9	107
2026-12-14 13:53:00+00	11	107
2026-12-14 13:54:00+00	12	107
2026-12-14 13:55:00+00	3	107
2026-12-14 13:56:00+00	15	107
2026-12-14 13:57:00+00	8	107
2026-12-14 13:58:00+00	18	107
2026-12-14 13:59:00+00	15	107
2026-12-14 14:00:00+00	11	107
2026-12-14 14:01:00+00	8	107
2026-12-14 14:02:00+00	10	107
2026-12-14 14:03:00+00	13	108
2026-12-14 14:04:00+00	12	108
2026-12-14 14:05:00+00	21	108
2026-12-14 14:06:00+00	10	108
2026-12-14 14:07:00+00	13	108
2026-12-14 14:08:00+00	11	108
2026-12-14 14:09:00+00	12	108
2026-12-14 14:10:00+00	13	108
2026-12-14 14:11:00+00	12	108
2026-12-14 14:12:00+00	10	107
2026-12-14 14:13:00+00	12	107
2026-12-14 14:14:00+00	13	108
2026-12-14 14:15:00+00	9	108
2026-12-14 14:16:00+00	11	107
2026-12-14 14:17:00+00	13	108
2026-12-14 14:18:00+00	18	108
2026-12-14 14:19:00+00	12	108
2026-12-14 14:20:00+00	10	109
2026-12-14 14:21:00+00	11	109
2026-12-14 14:22:00+00	17	109
2026-12-14 14:23:00+00	12	109
2026-12-14 14:24:00+00	28	107
2026-12-14 14:25:00+00	12	108
2026-12-14 14:26:00+00	9	108
2026-12-14 14:27:00+00	12	108
2026-12-14 14:28:00+00	15	108
2026-12-14 14:29:00+00	18	108
2026-12-14 14:30:00+00	11	108
2026-12-14 14:31:00+00	10	108
2026-12-14 14:32:00+00	13	108
2026-12-14 14:33:00+00	10	108
2026-12-14 14:34:00+00	13	108
2026-12-14 14:35:00+00	19	108
2026-12-14 14:36:00+00	11	108
2026-12-14 14:37:00+00	13	108
2026-12-14 14:38:00+00	20	109
2026-12-14 14:39:00+00	10	109
2026-12-14 14:40:00+00	12	109
2026-12-14 14:41:00+00	13	108
2026-12-14 14:42:00+00	14	108
2026-12-14 14:43:00+00	8	108
2026-12-14 14:44:00+00	11	108
2026-12-14 14:45:00+00	12	108
2026-12-14 14:46:00+00	10	108
2026-12-14 14:47:00+00	18	108
2026-12-14 14:48:00+00	13	108
2026-12-14 14:49:00+00	10	108
2026-12-14 14:50:00+00	10	108
2026-12-14 14:51:00+00	10	108
2026-12-14 14:52:00+00	10	108
2026-12-14 14:53:00+00	16	108
2026-12-14 14:54:00+00	13	108
2026-12-14 14:55:00+00	2	109
2026-12-14 14:56:00+00	17	109
2026-12-14 14:57:00+00	11	109
2026-12-14 14:58:00+00	14	108
2026-12-14 14:59:00+00	14	108
2026-12-14 15:00:00+00	8	108
2026-12-14 15:01:00+00	13	108
2026-12-14 15:02:00+00	15	108
2026-12-14 15:03:00+00	15	108
2026-12-14 15:04:00+00	10	108
2026-12-14 15:05:00+00	21	108
2026-12-14 15:06:00+00	14	108
2026-12-14 15:07:00+00	16	108
2026-12-14 15:08:00+00	13	108
2026-12-14 15:09:00+00	9	108
2026-12-14 15:10:00+00	12	108
2026-12-14 15:11:00+00	11	109
2026-12-14 15:12:00+00	11	109
2026-12-14 15:13:00+00	11	110
2026-12-14 15:14:00+00	10	110
2026-12-14 15:15:00+00	16	109
2026-12-14 15:16:00+00	11	109
2026-12-14 15:17:00+00	13	109
2026-12-14 15:18:00+00	14	109
2026-12-14 15:19:00+00	15	108
2026-12-14 15:20:00+00	12	109
2026-12-14 15:21:00+00	11	109
2026-12-14 15:22:00+00	17	109
2026-12-14 15:23:00+00	16	109
2026-12-14 15:24:00+00	15	109
2026-12-14 15:25:00+00	15	109
2026-12-14 15:26:00+00	11	109
2026-12-14 15:27:00+00	11	109
2026-12-14 15:28:00+00	14	109
2026-12-14 15:29:00+00	12	110
2026-12-14 15:30:00+00	19	110
2026-12-14 15:31:00+00	10	109
2026-12-14 15:32:00+00	11	109
2026-12-14 15:33:00+00	11	109
2026-12-14 15:34:00+00	9	109
2026-12-14 15:35:00+00	11	109
2026-12-14 15:36:00+00	11	109
2026-12-14 15:37:00+00	10	109
2026-12-14 15:38:00+00	21	109
2026-12-14 15:39:00+00	10	109
2026-12-14 15:40:00+00	11	108
2026-12-14 15:41:00+00	10	109
2026-12-14 15:42:00+00	21	109
2026-12-14 15:43:00+00	9	109
2026-12-14 15:44:00+00	9	109
2026-12-14 15:45:00+00	12	109
2026-12-14 15:46:00+00	16	110
2026-12-14 15:47:00+00	15	110
2026-12-14 15:48:00+00	12	110
2026-12-14 15:49:00+00	14	110
2026-12-14 15:50:00+00	12	109
2026-12-14 15:51:00+00	8	109
2026-12-14 15:52:00+00	13	109
2026-12-14 15:53:00+00	11	109
2026-12-14 15:54:00+00	13	108
2026-12-14 15:55:00+00	3	109
2026-12-14 15:56:00+00	17	109
2026-12-14 15:57:00+00	12	109
2026-12-14 15:58:00+00	14	109
2026-12-14 15:59:00+00	8	110
2026-12-14 16:00:00+00	8	110
2026-12-14 16:01:00+00	10	110
2026-12-14 16:02:00+00	10	110
2026-12-14 16:03:00+00	10	109
2026-12-14 16:04:00+00	12	109
2026-12-14 16:05:00+00	22	109
2026-12-14 16:06:00+00	10	109
2026-12-14 16:07:00+00	10	109
2026-12-14 16:08:00+00	16	109
2026-12-14 16:09:00+00	14	109
2026-12-14 16:10:00+00	11	109
2026-12-14 16:11:00+00	13	109
2026-12-14 16:12:00+00	10	109
2026-12-14 16:13:00+00	12	109
2026-12-14 16:14:00+00	21	109
2026-12-14 16:15:00+00	9	109
2026-12-14 16:16:00+00	12	109
2026-12-14 16:17:00+00	11	109
2026-12-14 16:18:00+00	13	110
2026-12-14 16:19:00+00	11	110
2026-12-14 16:20:00+00	12	110
2026-12-14 16:21:00+00	10	109
2026-12-14 16:22:00+00	14	109
2026-12-14 16:23:00+00	10	109
2026-12-14 16:24:00+00	20	109
2026-12-14 16:25:00+00	14	109
2026-12-14 16:26:00+00	14	109
2026-12-14 16:27:00+00	11	109
2026-12-14 16:28:00+00	13	109
2026-12-14 16:29:00+00	10	109
2026-12-14 16:30:00+00	14	109
2026-12-14 16:31:00+00	10	109
2026-12-14 16:32:00+00	14	109
2026-12-14 16:33:00+00	10	109
2026-12-14 16:34:00+00	12	109
2026-12-14 16:35:00+00	14	110
2026-12-14 16:36:00+00	11	110
2026-12-14 16:37:00+00	12	110
2026-12-14 16:38:00+00	13	110
2026-12-14 16:39:00+00	11	110
2026-12-14 16:40:00+00	17	110
2026-12-14 16:41:00+00	13	110
2026-12-14 16:42:00+00	10	110
2026-12-14 16:43:00+00	9	110
2026-12-14 16:44:00+00	20	109
2026-12-14 16:45:00+00	10	109
2026-12-14 16:46:00+00	18	109
2026-12-14 16:47:00+00	12	109
2026-12-14 16:48:00+00	12	109
2026-12-14 16:49:00+00	11	109
2026-12-14 16:50:00+00	12	109
2026-12-14 16:51:00+00	10	109
2026-12-14 16:52:00+00	12	110
2026-12-14 16:53:00+00	12	110
2026-12-14 16:54:00+00	12	110
2026-12-14 16:55:00+00	2	110
2026-12-14 16:56:00+00	15	110
2026-12-14 16:57:00+00	13	110
2026-12-14 16:58:00+00	14	110
2026-12-14 16:59:00+00	12	110
2026-12-14 17:00:00+00	15	109
2026-12-14 17:01:00+00	13	109
2026-12-14 17:02:00+00	9	109
2026-12-14 17:03:00+00	14	109
2026-12-14 17:04:00+00	16	110
2026-12-14 17:05:00+00	12	109
2026-12-14 17:06:00+00	10	109
2026-12-14 17:07:00+00	12	109
2026-12-14 17:08:00+00	11	110
2026-12-14 17:09:00+00	12	110
2026-12-14 17:10:00+00	14	110
2026-12-14 17:11:00+00	19	111
2026-12-14 17:12:00+00	25	111
2026-12-14 17:13:00+00	12	111
2026-12-14 17:14:00+00	14	110
2026-12-14 17:15:00+00	8	110
2026-12-14 17:16:00+00	10	110
2026-12-14 17:17:00+00	8	110
2026-12-14 17:18:00+00	15	110
2026-12-14 17:19:00+00	11	110
2026-12-14 17:20:00+00	14	110
2026-12-14 17:21:00+00	9	110
2026-12-14 17:22:00+00	11	110
2026-12-14 17:23:00+00	10	111
2026-12-14 17:24:00+00	9	111
2026-12-14 17:25:00+00	13	111
2026-12-14 17:26:00+00	11	111
2026-12-14 17:27:00+00	11	111
2026-12-14 17:28:00+00	14	111
2026-12-14 17:29:00+00	11	111
2026-12-14 17:30:00+00	14	111
2026-12-14 17:31:00+00	12	111
2026-12-14 17:32:00+00	9	110
2026-12-14 17:33:00+00	10	110
2026-12-14 17:34:00+00	10	111
2026-12-14 17:35:00+00	10	111
2026-12-14 17:36:00+00	9	111
2026-12-14 17:37:00+00	15	111
2026-12-14 17:38:00+00	14	111
2026-12-14 17:39:00+00	11	111
2026-12-14 17:40:00+00	18	111
2026-12-14 17:41:00+00	9	111
2026-12-14 17:43:00+00	15	112
2026-12-14 17:44:00+00	11	112
2026-12-14 17:45:00+00	9	112
2026-12-14 17:46:00+00	10	112
2026-12-14 17:47:00+00	10	112
2026-12-14 17:48:00+00	13	112
2026-12-14 17:49:00+00	13	112
2026-12-14 17:50:00+00	11	112
2026-12-14 17:51:00+00	16	112
2026-12-14 17:52:00+00	9	112
2026-12-14 17:53:00+00	12	111
2026-12-14 17:54:00+00	12	111
2026-12-14 17:55:00+00	13	111
2026-12-14 17:56:00+00	2	112
2026-12-14 17:57:00+00	15	111
2026-12-14 17:58:00+00	18	111
2026-12-14 17:59:00+00	12	111
2026-12-14 18:00:00+00	9	111
2026-12-14 18:01:00+00	9	112
2026-12-14 18:02:00+00	12	112
2026-12-14 18:03:00+00	14	112
2026-12-14 18:04:00+00	9	112
2026-12-14 18:05:00+00	17	113
2026-12-14 18:06:00+00	16	113
2026-12-14 18:07:00+00	14	113
2026-12-14 18:08:00+00	9	112
2026-12-14 18:09:00+00	12	112
2026-12-14 18:10:00+00	12	112
2026-12-14 18:11:00+00	12	112
2026-12-14 18:12:00+00	11	112
2026-12-14 18:13:00+00	11	112
2026-12-14 18:14:00+00	11	112
2026-12-14 18:15:00+00	12	112
2026-12-14 18:16:00+00	13	112
2026-12-14 18:17:00+00	10	112
2026-12-14 18:18:00+00	10	112
2026-12-14 18:19:00+00	15	112
2026-12-14 18:20:00+00	11	112
2026-12-14 18:21:00+00	10	112
2026-12-14 18:22:00+00	12	112
2026-12-14 18:23:00+00	11	112
2026-12-14 18:24:00+00	20	112
2026-12-14 18:25:00+00	13	112
2026-12-14 18:26:00+00	15	112
2026-12-14 18:27:00+00	11	112
2026-12-14 18:28:00+00	11	112
2026-12-14 18:29:00+00	20	112
2026-12-14 18:30:00+00	10	112
2026-12-14 18:31:00+00	11	112
2026-12-14 18:32:00+00	13	112
2026-12-14 18:33:00+00	16	112
2026-12-14 18:34:00+00	9	112
2026-12-14 18:35:00+00	10	112
2026-12-14 18:36:00+00	10	112
2026-12-14 18:37:00+00	12	112
2026-12-14 18:38:00+00	9	112
2026-12-14 18:39:00+00	13	112
2026-12-14 18:40:00+00	10	112
2026-12-14 18:41:00+00	14	112
2026-12-14 18:42:00+00	15	112
2026-12-14 18:43:00+00	10	112
2026-12-14 18:44:00+00	9	112
2026-12-14 18:45:00+00	13	112
2026-12-14 18:46:00+00	12	112
2026-12-14 18:47:00+00	12	112
2026-12-14 18:48:00+00	10	112
2026-12-14 18:49:00+00	19	112
2026-12-14 18:50:00+00	11	112
2026-12-14 18:51:00+00	13	113
2026-12-14 18:52:00+00	14	112
2026-12-14 18:53:00+00	9	112
2026-12-14 18:54:00+00	10	112
2026-12-14 18:55:00+00	9	112
2026-12-14 18:56:00+00	2	112
2026-12-14 18:57:00+00	9	112
2026-12-14 18:58:00+00	13	112
2026-12-14 18:59:00+00	12	112
2026-12-14 19:00:00+00	11	112
2026-12-14 19:01:00+00	18	112
2026-12-14 19:02:00+00	9	112
2026-12-14 19:03:00+00	11	112
2026-12-14 19:04:00+00	10	112
2026-12-14 19:05:00+00	13	112
2026-12-14 19:06:00+00	10	112
2026-12-14 19:07:00+00	11	112
2026-12-14 19:08:00+00	11	112
2026-12-14 19:09:00+00	13	112
2026-12-14 19:10:00+00	12	112
2026-12-14 19:11:00+00	15	112
2026-12-14 19:12:00+00	9	112
2026-12-14 19:13:00+00	9	112
2026-12-14 19:14:00+00	10	112
2026-12-14 19:15:00+00	16	112
2026-12-14 19:16:00+00	9	113
2026-12-14 19:17:00+00	9	112
2026-12-14 19:18:00+00	12	112
2026-12-14 19:19:00+00	20	112
2026-12-14 19:20:00+00	13	112
2026-12-14 19:21:00+00	16	112
2026-12-14 19:22:00+00	12	113
2026-12-14 19:23:00+00	9	112
2026-12-14 19:24:00+00	13	112
2026-12-14 19:25:00+00	9	112
2026-12-14 19:26:00+00	11	112
2026-12-14 19:27:00+00	12	112
2026-12-14 19:28:00+00	8	112
2026-12-14 19:29:00+00	12	112
2026-12-14 19:30:00+00	18	112
2026-12-14 19:31:00+00	10	112
2026-12-14 19:32:00+00	11	112
2026-12-14 19:33:00+00	11	112
2026-12-14 19:34:00+00	19	112
2026-12-14 19:35:00+00	10	112
2026-12-14 19:36:00+00	9	112
2026-12-14 19:37:00+00	11	112
2026-12-14 19:38:00+00	11	112
2026-12-14 19:39:00+00	19	112
2026-12-14 19:40:00+00	13	112
2026-12-14 19:41:00+00	11	112
2026-12-14 19:42:00+00	10	112
2026-12-14 19:43:00+00	8	112
2026-12-14 19:44:00+00	18	112
2026-12-14 19:45:00+00	11	112
2026-12-14 19:46:00+00	12	112
2026-12-14 19:47:00+00	13	112
2026-12-14 19:48:00+00	9	112
2026-12-14 19:49:00+00	21	112
2026-12-14 19:50:00+00	11	112
2026-12-14 19:51:00+00	9	112
2026-12-14 19:52:00+00	11	112
2026-12-14 19:53:00+00	11	112
2026-12-14 19:54:00+00	14	112
2026-12-14 19:55:00+00	12	112
2026-12-14 19:56:00+00	3	112
2026-12-14 19:57:00+00	9	112
2026-12-14 19:58:00+00	17	112
2026-12-14 19:59:00+00	13	113
2026-12-14 20:00:00+00	10	112
2026-12-14 20:01:00+00	11	112
2026-12-14 20:02:00+00	9	112
2026-12-14 20:03:00+00	13	112
2026-12-14 20:04:00+00	9	112
2026-12-14 20:05:00+00	9	112
2026-12-14 20:06:00+00	14	112
2026-12-14 20:07:00+00	15	112
2026-12-14 20:08:00+00	11	112
2026-12-14 20:09:00+00	11	112
2026-12-14 20:10:00+00	10	112
2026-12-14 20:11:00+00	9	112
2026-12-14 20:12:00+00	10	112
2026-12-14 20:13:00+00	13	112
2026-12-14 20:14:00+00	11	112
2026-12-14 20:15:00+00	12	112
2026-12-14 20:16:00+00	11	112
2026-12-14 20:17:00+00	16	112
2026-12-14 20:18:00+00	11	112
2026-12-14 20:19:00+00	14	112
2026-12-14 20:20:00+00	11	112
2026-12-14 20:21:00+00	12	112
2026-12-14 20:22:00+00	8	112
2026-12-14 20:23:00+00	13	112
2026-12-14 20:24:00+00	11	112
2026-12-14 20:25:00+00	11	112
2026-12-14 20:26:00+00	9	112
2026-12-14 20:27:00+00	10	112
2026-12-14 20:28:00+00	16	112
2026-12-14 20:29:00+00	12	112
2026-12-14 20:30:00+00	12	112
2026-12-14 20:31:00+00	15	112
2026-12-14 20:32:00+00	12	112
2026-12-14 20:33:00+00	12	112
2026-12-14 20:34:00+00	9	112
2026-12-14 20:35:00+00	9	112
2026-12-14 20:36:00+00	12	112
2026-12-14 20:37:00+00	21	112
2026-12-14 20:38:00+00	9	112
2026-12-14 20:39:00+00	13	112
2026-12-14 20:40:00+00	10	112
2026-12-14 20:41:00+00	10	112
2026-12-14 20:42:00+00	14	112
2026-12-14 20:43:00+00	11	112
2026-12-14 20:44:00+00	17	113
2026-12-14 20:45:00+00	11	113
2026-12-14 20:46:00+00	10	113
2026-12-14 20:47:00+00	10	113
2026-12-14 20:48:00+00	9	113
2026-12-14 20:49:00+00	14	113
2026-12-14 20:50:00+00	10	113
2026-12-14 20:51:00+00	11	113
2026-12-14 20:52:00+00	11	113
2026-12-14 20:53:00+00	22	113
2026-12-14 20:54:00+00	8	113
2026-12-14 20:55:00+00	11	112
2026-12-14 20:56:00+00	1	112
2026-12-14 20:57:00+00	10	112
2026-12-14 20:58:00+00	12	112
2026-12-14 20:59:00+00	15	112
2026-12-14 21:00:00+00	15	112
2026-12-14 21:01:00+00	13	112
2026-12-14 21:02:00+00	10	112
2026-12-14 21:03:00+00	13	112
2026-12-14 21:04:00+00	11	112
2026-12-14 21:05:00+00	9	112
2026-12-14 21:06:00+00	9	112
2026-12-14 21:07:00+00	9	112
2026-12-14 21:08:00+00	11	112
2026-12-14 21:09:00+00	13	112
2026-12-14 21:10:00+00	11	112
2026-12-14 21:11:00+00	8	112
2026-12-14 21:12:00+00	14	112
2026-12-14 21:13:00+00	13	112
2026-12-14 21:14:00+00	14	112
2026-12-14 21:15:00+00	8	112
2026-12-15 06:48:00+00	24	76
2026-12-15 06:49:00+00	14	71
2026-12-15 06:50:00+00	9	72
\.


--
-- Data for Name: meeting_audio; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.meeting_audio (meeting_id, filename, mime, size, data, created_at) FROM stdin;
\.


--
-- Data for Name: meetings; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.meetings (id, project_id, owner_id, title, meeting_at, duration_sec, language, minutes_lang, source, status, stage, error, notes, attendees, speakers, transcript, minutes, applied, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: notifications; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notifications (id, user_id, project_id, kind, sig, n, extra, read_at, dismissed, created_at, updated_at, pinned) FROM stdin;
\.


--
-- Data for Name: oauth_states; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.oauth_states (state_hash, user_id, kind, redirect_uri, created_at, expires_at) FROM stdin;
\.


--
-- Data for Name: org_audit; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.org_audit (id, workspace_id, actor_id, action, meta, ip, created_at) FROM stdin;
\.


--
-- Data for Name: password_resets; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.password_resets (token_hash, user_id, created_by, expires_at, used_at, created_at) FROM stdin;
\.


--
-- Data for Name: payments; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.payments (id, user_id, email, amount_cents, currency, kind, status, method, reference, note, paid_at, created_by, created_at) FROM stdin;
\.


--
-- Data for Name: plans; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.plans (code, name, audience, price_cents, period_days, units_included, entitlements, active) FROM stdin;
\.


--
-- Data for Name: project_files; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.project_files (id, project_id, doc_id, filename, mime, size, data, created_at) FROM stdin;
\.


--
-- Data for Name: project_handovers; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.project_handovers (id, workspace_id, project_id, from_user_id, to_user_id, status, created_at, done_at, done_by) FROM stdin;
\.


--
-- Data for Name: project_members; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.project_members (project_id, user_id, role, added_at) FROM stdin;
\.


--
-- Data for Name: project_parts; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.project_parts (project_id, k, data) FROM stdin;
\.


--
-- Data for Name: project_rollups; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.project_rollups (project_id, workspace_id, parent_id, status, health, progress, planned, spi, overdue, tasks, pending_review, value, currency, forecast_end, contract_end, project_version, updated_at) FROM stdin;
\.


--
-- Data for Name: project_snapshots; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.project_snapshots (project_id, snap_date, figures, taken_at) FROM stdin;
\.


--
-- Data for Name: projects; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.projects (id, owner_id, data, version, created_at, updated_at, workspace_id, parent_id) FROM stdin;
\.


--
-- Data for Name: report_shares; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.report_shares (id, token_hash, owner_id, project_id, kind, title, project_name, report_type, period, status_line, message, filename, mime, size, data, recipients, passcode_salt, passcode_hash, expires_at, revoked_at, views, downloads, last_viewed_at, created_at) FROM stdin;
\.


--
-- Data for Name: schema_migrations; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.schema_migrations (version, applied_at) FROM stdin;
1	2026-12-11 11:25:51.306686+00
2	2026-12-11 11:25:51.342101+00
3	2026-12-11 11:25:51.355074+00
4	2026-12-11 11:25:51.390909+00
5	2026-12-11 11:25:51.40148+00
6	2026-12-11 11:25:51.436757+00
7	2026-12-11 11:25:51.508009+00
8	2026-12-11 11:25:51.52125+00
9	2026-12-11 11:25:51.550705+00
10	2026-12-11 11:25:51.568726+00
11	2026-12-11 11:25:51.572938+00
12	2026-12-11 11:25:51.581279+00
13	2026-12-11 11:25:51.589374+00
14	2026-12-11 11:25:51.60317+00
15	2026-12-11 11:25:51.62527+00
16	2026-12-11 11:25:51.646797+00
17	2026-12-11 11:25:51.65037+00
18	2026-12-11 11:25:51.733043+00
19	2026-12-11 11:25:51.752459+00
20	2026-12-11 11:25:51.756032+00
21	2026-12-11 11:25:51.779197+00
22	2026-12-11 11:25:51.814183+00
23	2026-12-11 11:25:51.81763+00
\.


--
-- Data for Name: scim_tokens; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.scim_tokens (id, workspace_id, token_hash, created_by, created_at, last_used, revoked) FROM stdin;
\.


--
-- Data for Name: security_events; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.security_events (id, type, severity, user_id, email, ip, path, detail, created_at) FROM stdin;
40000001	login_failed	warn	\N	ameenim@gmail.com	178.20.189.232	/api/auth/login	{"reason": "unknown_email"}	2026-12-14 10:53:47.436656+00
40000002	login_failed	warn	\N	ameenim@gmail.com	178.20.189.232	/api/auth/login	{"reason": "unknown_email"}	2026-12-14 10:54:39.225525+00
60000001	login_failed	warn	\N	ameenim@gmail.com	178.20.189.232	/api/auth/login	{"reason": "unknown_email"}	2026-12-14 11:58:27.115633+00
60000002	login_failed	warn	\N	ameenim@gmail.com	178.20.189.232	/api/auth/login	{"reason": "unknown_email"}	2026-12-14 12:00:49.670176+00
\.


--
-- Data for Name: sessions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.sessions (token_hash, user_id, created_at, expires_at) FROM stdin;
\.


--
-- Data for Name: structure_nodes; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.structure_nodes (id, workspace_id, kind, parent_id, name, status, created_at) FROM stdin;
\.


--
-- Data for Name: subscription_events; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.subscription_events (id, billing_account_id, kind, from_plan, to_plan, amount_cents, currency, effective_at, meta, created_at) FROM stdin;
\.


--
-- Data for Name: subscriptions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.subscriptions (user_id, status, plan, trial_start, trial_end, period_start, period_end, price_cents, token_limit, auto_renew, notes, updated_at) FROM stdin;
\.


--
-- Data for Name: ticket_events; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.ticket_events (id, ticket_id, actor_kind, actor_id, type, message, detail, visible, created_at) FROM stdin;
\.


--
-- Data for Name: tickets; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.tickets (id, number, reporter_id, kind, source, title, description, status, severity, fingerprint, duplicate_of, occurrences, context, triage, fix, fix_attempts, reopened, reporter_unread, admin_unread, confirmed_at, created_at, updated_at, closed_at) FROM stdin;
\.


--
-- Data for Name: token_ledger; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.token_ledger (id, workspace_id, user_id, project_id, program_id, portfolio_id, feature, model, input_tokens, output_tokens, units, cost_micros, billable, created_at) FROM stdin;
\.


--
-- Data for Name: token_wallets; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.token_wallets (workspace_id, period_start, period_end, units_included, units_purchased, overage_policy, overage_cap_units, updated_at) FROM stdin;
\.


--
-- Data for Name: usage_events; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.usage_events (id, user_id, sid, kind, screen, target, ms, device, created_at) FROM stdin;
\.


--
-- Data for Name: user_flags; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.user_flags (user_id, is_super, status, last_seen_at) FROM stdin;
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.users (id, email, name, pw_salt, pw_hash, prefs, avatar, created_at) FROM stdin;
\.


--
-- Data for Name: widget_installs; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.widget_installs (user_id, widget_id, scope, added_at) FROM stdin;
\.


--
-- Data for Name: widget_ratings; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.widget_ratings (widget_id, user_id, stars, comment, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: widgets; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.widgets (id, owner_id, title, description, grp, spec, published_spec, status, version, created_at, updated_at, published_at) FROM stdin;
\.


--
-- Data for Name: workspace_invites; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.workspace_invites (id, workspace_id, email, role, invited_by, status, created_at, decided_at, scope_type, scope_id) FROM stdin;
\.


--
-- Data for Name: workspace_members; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.workspace_members (workspace_id, user_id, role, scope_type, scope_id, granted_by, created_at) FROM stdin;
\.


--
-- Data for Name: workspaces; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.workspaces (id, kind, name, owner_id, settings, created_at) FROM stdin;
\.


--
-- Name: id_blocks; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.id_blocks', 7, true);


--
-- Name: ticket_numbers; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.ticket_numbers', 1, false);


--
-- Name: users_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.users_id_seq', 1, false);


--
-- Name: admin_audit admin_audit_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.admin_audit
    ADD CONSTRAINT admin_audit_pkey PRIMARY KEY (id);


--
-- Name: agent_installs agent_installs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agent_installs
    ADD CONSTRAINT agent_installs_pkey PRIMARY KEY (user_id, agent_id);


--
-- Name: agent_ratings agent_ratings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agent_ratings
    ADD CONSTRAINT agent_ratings_pkey PRIMARY KEY (agent_id, user_id);


--
-- Name: agent_runs agent_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agent_runs
    ADD CONSTRAINT agent_runs_pkey PRIMARY KEY (id);


--
-- Name: agent_settings agent_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agent_settings
    ADD CONSTRAINT agent_settings_pkey PRIMARY KEY (user_id);


--
-- Name: agents agents_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agents
    ADD CONSTRAINT agents_pkey PRIMARY KEY (id);


--
-- Name: ai_usage ai_usage_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ai_usage
    ADD CONSTRAINT ai_usage_pkey PRIMARY KEY (id);


--
-- Name: app_config app_config_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.app_config
    ADD CONSTRAINT app_config_pkey PRIMARY KEY (key);


--
-- Name: app_secrets app_secrets_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.app_secrets
    ADD CONSTRAINT app_secrets_pkey PRIMARY KEY (key);


--
-- Name: billing_accounts billing_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.billing_accounts
    ADD CONSTRAINT billing_accounts_pkey PRIMARY KEY (id);


--
-- Name: billing_accounts billing_accounts_workspace_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.billing_accounts
    ADD CONSTRAINT billing_accounts_workspace_id_key UNIQUE (workspace_id);


--
-- Name: chat_log chat_log_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.chat_log
    ADD CONSTRAINT chat_log_pkey PRIMARY KEY (id);


--
-- Name: chat_messages chat_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_pkey PRIMARY KEY (id);


--
-- Name: chat_suggest_state chat_suggest_state_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.chat_suggest_state
    ADD CONSTRAINT chat_suggest_state_pkey PRIMARY KEY (user_id, project_id, rule);


--
-- Name: chat_threads chat_threads_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.chat_threads
    ADD CONSTRAINT chat_threads_pkey PRIMARY KEY (id);


--
-- Name: dash_layouts dash_layouts_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.dash_layouts
    ADD CONSTRAINT dash_layouts_pkey PRIMARY KEY (id);


--
-- Name: email_abuse email_abuse_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.email_abuse
    ADD CONSTRAINT email_abuse_pkey PRIMARY KEY (id);


--
-- Name: email_log email_log_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.email_log
    ADD CONSTRAINT email_log_pkey PRIMARY KEY (id);


--
-- Name: email_state email_state_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.email_state
    ADD CONSTRAINT email_state_pkey PRIMARY KEY (user_id);


--
-- Name: email_suppressions email_suppressions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.email_suppressions
    ADD CONSTRAINT email_suppressions_pkey PRIMARY KEY (email);


--
-- Name: email_tokens email_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.email_tokens
    ADD CONSTRAINT email_tokens_pkey PRIMARY KEY (token_hash);


--
-- Name: error_log error_log_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.error_log
    ADD CONSTRAINT error_log_pkey PRIMARY KEY (id);


--
-- Name: health_beats health_beats_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.health_beats
    ADD CONSTRAINT health_beats_pkey PRIMARY KEY (beat);


--
-- Name: meeting_audio meeting_audio_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.meeting_audio
    ADD CONSTRAINT meeting_audio_pkey PRIMARY KEY (meeting_id);


--
-- Name: meetings meetings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_user_id_project_id_kind_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_project_id_kind_key UNIQUE (user_id, project_id, kind);


--
-- Name: oauth_states oauth_states_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.oauth_states
    ADD CONSTRAINT oauth_states_pkey PRIMARY KEY (state_hash);


--
-- Name: org_audit org_audit_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.org_audit
    ADD CONSTRAINT org_audit_pkey PRIMARY KEY (id);


--
-- Name: password_resets password_resets_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.password_resets
    ADD CONSTRAINT password_resets_pkey PRIMARY KEY (token_hash);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);


--
-- Name: plans plans_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.plans
    ADD CONSTRAINT plans_pkey PRIMARY KEY (code);


--
-- Name: project_files project_files_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_files
    ADD CONSTRAINT project_files_pkey PRIMARY KEY (id);


--
-- Name: project_handovers project_handovers_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_handovers
    ADD CONSTRAINT project_handovers_pkey PRIMARY KEY (id);


--
-- Name: project_members project_members_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_members
    ADD CONSTRAINT project_members_pkey PRIMARY KEY (project_id, user_id);


--
-- Name: project_parts project_parts_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_parts
    ADD CONSTRAINT project_parts_pkey PRIMARY KEY (project_id, k);


--
-- Name: project_rollups project_rollups_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_rollups
    ADD CONSTRAINT project_rollups_pkey PRIMARY KEY (project_id);


--
-- Name: project_snapshots project_snapshots_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_snapshots
    ADD CONSTRAINT project_snapshots_pkey PRIMARY KEY (project_id, snap_date);


--
-- Name: projects projects_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_pkey PRIMARY KEY (id);


--
-- Name: report_shares report_shares_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.report_shares
    ADD CONSTRAINT report_shares_pkey PRIMARY KEY (id);


--
-- Name: report_shares report_shares_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.report_shares
    ADD CONSTRAINT report_shares_token_hash_key UNIQUE (token_hash);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: scim_tokens scim_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.scim_tokens
    ADD CONSTRAINT scim_tokens_pkey PRIMARY KEY (id);


--
-- Name: scim_tokens scim_tokens_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.scim_tokens
    ADD CONSTRAINT scim_tokens_token_hash_key UNIQUE (token_hash);


--
-- Name: security_events security_events_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.security_events
    ADD CONSTRAINT security_events_pkey PRIMARY KEY (id);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (token_hash);


--
-- Name: structure_nodes structure_nodes_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.structure_nodes
    ADD CONSTRAINT structure_nodes_pkey PRIMARY KEY (id);


--
-- Name: subscription_events subscription_events_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.subscription_events
    ADD CONSTRAINT subscription_events_pkey PRIMARY KEY (id);


--
-- Name: subscriptions subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_pkey PRIMARY KEY (user_id);


--
-- Name: ticket_events ticket_events_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ticket_events
    ADD CONSTRAINT ticket_events_pkey PRIMARY KEY (id);


--
-- Name: tickets tickets_number_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_number_key UNIQUE (number);


--
-- Name: tickets tickets_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_pkey PRIMARY KEY (id);


--
-- Name: token_ledger token_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.token_ledger
    ADD CONSTRAINT token_ledger_pkey PRIMARY KEY (id);


--
-- Name: token_wallets token_wallets_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.token_wallets
    ADD CONSTRAINT token_wallets_pkey PRIMARY KEY (workspace_id);


--
-- Name: usage_events usage_events_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.usage_events
    ADD CONSTRAINT usage_events_pkey PRIMARY KEY (id);


--
-- Name: user_flags user_flags_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_flags
    ADD CONSTRAINT user_flags_pkey PRIMARY KEY (user_id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: widget_installs widget_installs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.widget_installs
    ADD CONSTRAINT widget_installs_pkey PRIMARY KEY (user_id, widget_id, scope);


--
-- Name: widget_ratings widget_ratings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.widget_ratings
    ADD CONSTRAINT widget_ratings_pkey PRIMARY KEY (widget_id, user_id);


--
-- Name: widgets widgets_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.widgets
    ADD CONSTRAINT widgets_pkey PRIMARY KEY (id);


--
-- Name: workspace_invites workspace_invites_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.workspace_invites
    ADD CONSTRAINT workspace_invites_pkey PRIMARY KEY (id);


--
-- Name: workspace_members workspace_members_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.workspace_members
    ADD CONSTRAINT workspace_members_pkey PRIMARY KEY (workspace_id, user_id, role, scope_type, scope_id);


--
-- Name: workspaces workspaces_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.workspaces
    ADD CONSTRAINT workspaces_pkey PRIMARY KEY (id);


--
-- Name: admin_audit_time_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX admin_audit_time_idx ON public.admin_audit USING btree (created_at);


--
-- Name: agent_installs_agent_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX agent_installs_agent_idx ON public.agent_installs USING btree (agent_id);


--
-- Name: agent_runs_agent_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX agent_runs_agent_idx ON public.agent_runs USING btree (agent_id, user_id, created_at DESC);


--
-- Name: agents_owner_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX agents_owner_idx ON public.agents USING btree (owner_id);


--
-- Name: agents_status_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX agents_status_idx ON public.agents USING btree (status, published_at);


--
-- Name: ai_usage_time_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ai_usage_time_idx ON public.ai_usage USING btree (created_at);


--
-- Name: ai_usage_user_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ai_usage_user_idx ON public.ai_usage USING btree (user_id, created_at);


--
-- Name: chat_log_kind_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX chat_log_kind_idx ON public.chat_log USING btree (kind, created_at);


--
-- Name: chat_log_time_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX chat_log_time_idx ON public.chat_log USING btree (created_at);


--
-- Name: chat_log_user_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX chat_log_user_idx ON public.chat_log USING btree (user_id, created_at);


--
-- Name: chat_messages_thread_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX chat_messages_thread_idx ON public.chat_messages USING btree (thread_id, id);


--
-- Name: chat_threads_active_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX chat_threads_active_idx ON public.chat_threads USING btree (user_id, COALESCE(project_id, (0)::bigint)) WHERE (archived = false);


--
-- Name: chat_threads_project_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX chat_threads_project_idx ON public.chat_threads USING btree (project_id);


--
-- Name: dash_layouts_name_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX dash_layouts_name_idx ON public.dash_layouts USING btree (user_id, scope, lower(name));


--
-- Name: email_abuse_time_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX email_abuse_time_idx ON public.email_abuse USING btree (created_at DESC);


--
-- Name: email_log_dedupe_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX email_log_dedupe_idx ON public.email_log USING btree (dedupe);


--
-- Name: email_log_provider_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX email_log_provider_idx ON public.email_log USING btree (provider_id);


--
-- Name: email_log_queue_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX email_log_queue_idx ON public.email_log USING btree (status, next_at);


--
-- Name: email_log_sender_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX email_log_sender_idx ON public.email_log USING btree (sender_id, created_at);


--
-- Name: email_log_time_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX email_log_time_idx ON public.email_log USING btree (created_at DESC);


--
-- Name: email_tokens_user_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX email_tokens_user_idx ON public.email_tokens USING btree (user_id, kind);


--
-- Name: error_log_ref_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX error_log_ref_idx ON public.error_log USING btree (ref);


--
-- Name: error_log_time_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX error_log_time_idx ON public.error_log USING btree (created_at);


--
-- Name: files_project_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX files_project_idx ON public.project_files USING btree (project_id, doc_id);


--
-- Name: meeting_audio_created_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX meeting_audio_created_idx ON public.meeting_audio USING btree (created_at);


--
-- Name: meetings_project_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX meetings_project_idx ON public.meetings USING btree (project_id, meeting_at DESC);


--
-- Name: members_user_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX members_user_idx ON public.project_members USING btree (user_id);


--
-- Name: notifications_user_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX notifications_user_idx ON public.notifications USING btree (user_id, updated_at);


--
-- Name: org_audit_ws_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX org_audit_ws_idx ON public.org_audit USING btree (workspace_id, id DESC);


--
-- Name: password_resets_user_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX password_resets_user_idx ON public.password_resets USING btree (user_id);


--
-- Name: payments_paid_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX payments_paid_idx ON public.payments USING btree (paid_at);


--
-- Name: payments_user_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX payments_user_idx ON public.payments USING btree (user_id);


--
-- Name: project_handovers_ws_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX project_handovers_ws_idx ON public.project_handovers USING btree (workspace_id, status);


--
-- Name: project_rollups_parent_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX project_rollups_parent_idx ON public.project_rollups USING btree (parent_id);


--
-- Name: project_rollups_ws_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX project_rollups_ws_idx ON public.project_rollups USING btree (workspace_id);


--
-- Name: projects_owner_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX projects_owner_idx ON public.projects USING btree (owner_id);


--
-- Name: projects_parent_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX projects_parent_idx ON public.projects USING btree (parent_id);


--
-- Name: projects_sync_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX projects_sync_idx ON public.projects USING btree ((((data -> 'sync_cfg'::text) ->> 'mode'::text))) WHERE (((data -> 'sync_cfg'::text) ->> 'mode'::text) IS NOT NULL);


--
-- Name: projects_workspace_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX projects_workspace_idx ON public.projects USING btree (workspace_id);


--
-- Name: report_shares_expiry_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX report_shares_expiry_idx ON public.report_shares USING btree (expires_at);


--
-- Name: report_shares_owner_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX report_shares_owner_idx ON public.report_shares USING btree (owner_id, created_at DESC);


--
-- Name: scim_tokens_ws_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX scim_tokens_ws_idx ON public.scim_tokens USING btree (workspace_id);


--
-- Name: security_events_time_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX security_events_time_idx ON public.security_events USING btree (created_at DESC);


--
-- Name: security_events_type_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX security_events_type_idx ON public.security_events USING btree (type, created_at DESC);


--
-- Name: sessions_expires_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX sessions_expires_idx ON public.sessions USING btree (expires_at);


--
-- Name: sessions_user_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX sessions_user_idx ON public.sessions USING btree (user_id);


--
-- Name: snapshots_date_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX snapshots_date_idx ON public.project_snapshots USING btree (snap_date);


--
-- Name: structure_nodes_parent_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX structure_nodes_parent_idx ON public.structure_nodes USING btree (parent_id);


--
-- Name: structure_nodes_ws_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX structure_nodes_ws_idx ON public.structure_nodes USING btree (workspace_id, kind);


--
-- Name: subscription_events_acct_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX subscription_events_acct_idx ON public.subscription_events USING btree (billing_account_id, effective_at);


--
-- Name: ticket_events_ticket_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ticket_events_ticket_idx ON public.ticket_events USING btree (ticket_id, id);


--
-- Name: tickets_dup_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX tickets_dup_idx ON public.tickets USING btree (duplicate_of);


--
-- Name: tickets_fp_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX tickets_fp_idx ON public.tickets USING btree (fingerprint);


--
-- Name: tickets_reporter_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX tickets_reporter_idx ON public.tickets USING btree (reporter_id, updated_at);


--
-- Name: tickets_status_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX tickets_status_idx ON public.tickets USING btree (status, updated_at);


--
-- Name: token_ledger_user_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX token_ledger_user_idx ON public.token_ledger USING btree (user_id, created_at);


--
-- Name: token_ledger_ws_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX token_ledger_ws_idx ON public.token_ledger USING btree (workspace_id, created_at);


--
-- Name: usage_events_time_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX usage_events_time_idx ON public.usage_events USING btree (created_at);


--
-- Name: usage_events_user_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX usage_events_user_idx ON public.usage_events USING btree (user_id, created_at);


--
-- Name: widget_installs_widget_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX widget_installs_widget_idx ON public.widget_installs USING btree (widget_id);


--
-- Name: widgets_owner_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX widgets_owner_idx ON public.widgets USING btree (owner_id);


--
-- Name: widgets_status_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX widgets_status_idx ON public.widgets USING btree (status, published_at);


--
-- Name: workspace_invites_email_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX workspace_invites_email_idx ON public.workspace_invites USING btree (email, status);


--
-- Name: workspace_invites_ws_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX workspace_invites_ws_idx ON public.workspace_invites USING btree (workspace_id, status);


--
-- Name: workspace_members_user_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX workspace_members_user_idx ON public.workspace_members USING btree (user_id);


--
-- Name: workspaces_personal_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX workspaces_personal_idx ON public.workspaces USING btree (owner_id) WHERE (kind = 'personal'::text);


--
-- Name: agent_installs agent_installs_agent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agent_installs
    ADD CONSTRAINT agent_installs_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.agents(id) ON DELETE CASCADE;


--
-- Name: agent_installs agent_installs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agent_installs
    ADD CONSTRAINT agent_installs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: agent_ratings agent_ratings_agent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agent_ratings
    ADD CONSTRAINT agent_ratings_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.agents(id) ON DELETE CASCADE;


--
-- Name: agent_ratings agent_ratings_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agent_ratings
    ADD CONSTRAINT agent_ratings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: agent_runs agent_runs_agent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agent_runs
    ADD CONSTRAINT agent_runs_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.agents(id) ON DELETE CASCADE;


--
-- Name: agent_runs agent_runs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agent_runs
    ADD CONSTRAINT agent_runs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: agent_settings agent_settings_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agent_settings
    ADD CONSTRAINT agent_settings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: agents agents_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agents
    ADD CONSTRAINT agents_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ai_usage ai_usage_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ai_usage
    ADD CONSTRAINT ai_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: billing_accounts billing_accounts_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.billing_accounts
    ADD CONSTRAINT billing_accounts_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: chat_log chat_log_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.chat_log
    ADD CONSTRAINT chat_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: chat_messages chat_messages_thread_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_thread_id_fkey FOREIGN KEY (thread_id) REFERENCES public.chat_threads(id) ON DELETE CASCADE;


--
-- Name: chat_suggest_state chat_suggest_state_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.chat_suggest_state
    ADD CONSTRAINT chat_suggest_state_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: chat_threads chat_threads_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.chat_threads
    ADD CONSTRAINT chat_threads_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: chat_threads chat_threads_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.chat_threads
    ADD CONSTRAINT chat_threads_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: dash_layouts dash_layouts_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.dash_layouts
    ADD CONSTRAINT dash_layouts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: email_state email_state_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.email_state
    ADD CONSTRAINT email_state_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: email_tokens email_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.email_tokens
    ADD CONSTRAINT email_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: error_log error_log_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.error_log
    ADD CONSTRAINT error_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: meeting_audio meeting_audio_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.meeting_audio
    ADD CONSTRAINT meeting_audio_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.meetings(id) ON DELETE CASCADE;


--
-- Name: meetings meetings_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id);


--
-- Name: meetings meetings_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: oauth_states oauth_states_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.oauth_states
    ADD CONSTRAINT oauth_states_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: password_resets password_resets_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.password_resets
    ADD CONSTRAINT password_resets_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: payments payments_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: project_files project_files_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_files
    ADD CONSTRAINT project_files_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: project_members project_members_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_members
    ADD CONSTRAINT project_members_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: project_members project_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_members
    ADD CONSTRAINT project_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: project_parts project_parts_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_parts
    ADD CONSTRAINT project_parts_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: project_snapshots project_snapshots_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.project_snapshots
    ADD CONSTRAINT project_snapshots_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: projects projects_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id);


--
-- Name: report_shares report_shares_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.report_shares
    ADD CONSTRAINT report_shares_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: scim_tokens scim_tokens_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.scim_tokens
    ADD CONSTRAINT scim_tokens_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: sessions sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: structure_nodes structure_nodes_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.structure_nodes
    ADD CONSTRAINT structure_nodes_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: subscription_events subscription_events_billing_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.subscription_events
    ADD CONSTRAINT subscription_events_billing_account_id_fkey FOREIGN KEY (billing_account_id) REFERENCES public.billing_accounts(id) ON DELETE CASCADE;


--
-- Name: subscriptions subscriptions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ticket_events ticket_events_ticket_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ticket_events
    ADD CONSTRAINT ticket_events_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES public.tickets(id) ON DELETE CASCADE;


--
-- Name: tickets tickets_duplicate_of_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_duplicate_of_fkey FOREIGN KEY (duplicate_of) REFERENCES public.tickets(id) ON DELETE SET NULL;


--
-- Name: tickets tickets_reporter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_reporter_id_fkey FOREIGN KEY (reporter_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: token_wallets token_wallets_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.token_wallets
    ADD CONSTRAINT token_wallets_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: usage_events usage_events_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.usage_events
    ADD CONSTRAINT usage_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_flags user_flags_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_flags
    ADD CONSTRAINT user_flags_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: widget_installs widget_installs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.widget_installs
    ADD CONSTRAINT widget_installs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: widget_installs widget_installs_widget_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.widget_installs
    ADD CONSTRAINT widget_installs_widget_id_fkey FOREIGN KEY (widget_id) REFERENCES public.widgets(id) ON DELETE CASCADE;


--
-- Name: widget_ratings widget_ratings_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.widget_ratings
    ADD CONSTRAINT widget_ratings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: widget_ratings widget_ratings_widget_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.widget_ratings
    ADD CONSTRAINT widget_ratings_widget_id_fkey FOREIGN KEY (widget_id) REFERENCES public.widgets(id) ON DELETE CASCADE;


--
-- Name: widgets widgets_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.widgets
    ADD CONSTRAINT widgets_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: workspace_invites workspace_invites_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.workspace_invites
    ADD CONSTRAINT workspace_invites_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: workspace_members workspace_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.workspace_members
    ADD CONSTRAINT workspace_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: workspace_members workspace_members_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.workspace_members
    ADD CONSTRAINT workspace_members_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: workspaces workspaces_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.workspaces
    ADD CONSTRAINT workspaces_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict cKGysRolWUzwPswQagvPgrMc0gQEmqgwJ7XynwCPhRPKwOsbD2FMoM2deAjc1on

