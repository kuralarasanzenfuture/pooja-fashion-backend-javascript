-- ============================================================================
-- Migration 081: Sales Exchange Items
-- Order 11 of 11
-- ============================================================================

CREATE TABLE IF NOT EXISTS sales_exchange_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    sales_exchange_id BIGINT NOT NULL,

    sales_return_item_id BIGINT NOT NULL,
    replacement_sale_item_id BIGINT,

    returned_quantity NUMERIC(18,3) NOT NULL
        CHECK (returned_quantity > 0),

    replacement_quantity NUMERIC(18,3) NOT NULL DEFAULT 0
        CHECK (replacement_quantity >= 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    FOREIGN KEY (company_id, sales_exchange_id)
        REFERENCES sales_exchanges(company_id, id),

    FOREIGN KEY (company_id, sales_return_item_id)
        REFERENCES sales_return_items(company_id, id),

    FOREIGN KEY (company_id, replacement_sale_item_id)
        REFERENCES sales_items(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_sales_exchange_items_exchange
    ON sales_exchange_items(company_id, sales_exchange_id);

CREATE INDEX IF NOT EXISTS idx_sales_exchange_items_ret_item
    ON sales_exchange_items(company_id, sales_return_item_id);
