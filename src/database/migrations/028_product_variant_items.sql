CREATE TABLE
    IF NOT EXISTS product_variant_items (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        company_id BIGINT NOT NULL,
        product_id BIGINT NOT NULL,
        variant_id BIGINT NOT NULL,
        -- Optional attributes
        size_group_id BIGINT,
        size_id BIGINT,
        -- Actual sellable item identification
        sku VARCHAR(100) NOT NULL,
        unit_id BIGINT NOT NULL,
        -- Item-level inventory settings
        track_stock BOOLEAN NOT NULL DEFAULT TRUE,
        allow_negative_stock BOOLEAN NOT NULL DEFAULT FALSE,
        is_default BOOLEAN NOT NULL DEFAULT FALSE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_by BIGINT,
        updated_by BIGINT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_variant_items_company FOREIGN KEY (company_id) REFERENCES companies (id),
        CONSTRAINT fk_variant_items_product FOREIGN KEY (product_id) REFERENCES products (id),
        CONSTRAINT fk_variant_items_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id),
        CONSTRAINT fk_variant_items_size_group FOREIGN KEY (size_group_id) REFERENCES size_groups (id),
        CONSTRAINT fk_variant_items_size FOREIGN KEY (size_id) REFERENCES sizes (id),
        CONSTRAINT fk_variant_items_unit FOREIGN KEY (unit_id) REFERENCES units (id),
        CONSTRAINT chk_variant_item_sku CHECK (BTRIM (sku) <> ''),
        CONSTRAINT chk_variant_item_size_group CHECK (
            size_id IS NULL
            OR size_group_id IS NOT NULL
        )
    );

CREATE UNIQUE INDEX uq_variant_items_company_sku ON product_variant_items (company_id, LOWER(sku));

CREATE UNIQUE INDEX uq_variant_items_variant_size ON product_variant_items (variant_id, size_id)
WHERE
    size_id IS NOT NULL;

CREATE UNIQUE INDEX uq_variant_items_default ON product_variant_items (variant_id)
WHERE
    is_default = TRUE;

CREATE INDEX idx_variant_items_product ON product_variant_items (product_id);

CREATE INDEX idx_variant_items_variant ON product_variant_items (variant_id);