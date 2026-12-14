-- ============================================================================
-- Migration 073: Payment Methods (src/modules/POS/paymentMethods)
-- Order 3 of 11
-- ============================================================================

CREATE TABLE IF NOT EXISTS payment_methods (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,

    method_code VARCHAR(40) NOT NULL,
    method_name VARCHAR(100) NOT NULL,

    method_type VARCHAR(30) NOT NULL
        CHECK (method_type IN (
            'cash',
            'upi',
            'card',
            'bank_transfer',
            'cheque',
            'customer_credit',
            'gift_card',
            'other'
        )),

    requires_reference BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    display_order INTEGER NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    UNIQUE (company_id, method_code)
);

CREATE INDEX IF NOT EXISTS idx_payment_methods_active
    ON payment_methods(company_id, is_active, display_order);
