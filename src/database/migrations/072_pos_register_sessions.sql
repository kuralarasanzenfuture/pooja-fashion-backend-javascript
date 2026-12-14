-- ============================================================================
-- Migration 072: POS Register Sessions (src/modules/POS/posSessions)
-- Order 2 of 11
-- ============================================================================

CREATE TABLE IF NOT EXISTS pos_register_sessions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    pos_register_id BIGINT NOT NULL,

    session_number VARCHAR(50) NOT NULL,
    cashier_user_id BIGINT NOT NULL,

    opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    opening_cash NUMERIC(18,2) NOT NULL DEFAULT 0,

    closed_at TIMESTAMPTZ,

    expected_cash NUMERIC(18,2) NOT NULL DEFAULT 0,
    actual_cash NUMERIC(18,2),
    cash_difference NUMERIC(18,2),

    status VARCHAR(20) NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'closed', 'cancelled')),

    opening_notes TEXT,
    closing_notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    UNIQUE (company_id, branch_id, session_number),

    FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    FOREIGN KEY (company_id, pos_register_id)
        REFERENCES pos_registers(company_id, id)
);

-- Only one open session per register at a time.
CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_one_open_session
    ON pos_register_sessions(company_id, pos_register_id)
    WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_pos_sessions_status
    ON pos_register_sessions(company_id, status, opened_at DESC);

CREATE INDEX IF NOT EXISTS idx_pos_sessions_cashier
    ON pos_register_sessions(company_id, cashier_user_id, opened_at DESC);
