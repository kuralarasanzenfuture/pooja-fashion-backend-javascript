-- ============================================================================
-- Migration 071: POS Registers (src/modules/POS/posRegisters)
-- Order 1 of 11 in POS / Billing / Returns / Exchanges dependency chain
-- ============================================================================

CREATE TABLE IF NOT EXISTS pos_registers (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,

    register_code VARCHAR(50) NOT NULL,
    register_name VARCHAR(150) NOT NULL,

    stock_location_id BIGINT NOT NULL,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,

    created_by BIGINT,
    updated_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    UNIQUE (company_id, branch_id, register_code),

    FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    FOREIGN KEY (company_id, stock_location_id)
        REFERENCES stock_locations(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_pos_registers_company_branch
    ON pos_registers(company_id, branch_id);

CREATE INDEX IF NOT EXISTS idx_pos_registers_location
    ON pos_registers(company_id, stock_location_id);

CREATE INDEX IF NOT EXISTS idx_pos_registers_active
    ON pos_registers(company_id, is_active);
