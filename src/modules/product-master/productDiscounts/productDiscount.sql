-- ============================================================================
-- PRODUCT DISCOUNTS SQL QUERIES
-- Reference queries for repository implementation (035_product_discounts.sql)
-- ============================================================================

-- Base query to fetch product discount details with relational joins
-- Note: SKUs are stored at product_variant_items level (028_product_variant_items.sql)
-- SELECT_PRODUCT_DISCOUNT_BASE
SELECT
    pd.id,
    pd.company_id,
    c.company_name,
    c.company_code,
    pd.product_id,
    p.product_name,
    p.product_code,
    pd.variant_id,
    pv.variant_code,
    (
      SELECT pvi.sku
      FROM product_variant_items pvi
      WHERE pvi.variant_id = pv.id
      ORDER BY pvi.is_default DESC, pvi.id ASC
      LIMIT 1
    ) AS variant_sku,
    pv.variant_name,
    pd.discount_id,
    d.discount_code,
    d.discount_name,
    d.discount_type,
    d.discount_value,
    d.minimum_quantity,
    d.maximum_discount,
    d.start_at AS discount_start_at,
    d.end_at AS discount_end_at,
    d.is_active AS discount_is_active,
    d.priority,
    d.is_stackable,
    pd.is_primary,
    pd.is_active,
    pd.created_by,
    u_creator.username AS created_by_name,
    pd.updated_by,
    u_updater.username AS updated_by_name,
    pd.created_at,
    pd.updated_at
FROM product_discounts pd
JOIN companies c ON pd.company_id = c.id
JOIN products p ON pd.product_id = p.id
LEFT JOIN product_variants pv ON pd.variant_id = pv.id
JOIN discounts d ON pd.discount_id = d.id
LEFT JOIN users u_creator ON pd.created_by = u_creator.id
LEFT JOIN users u_updater ON pd.updated_by = u_updater.id;

-- Resolve effective discount for checkout (variant-level precedence, primary precedence, priority DESC)
-- RESOLVE_EFFECTIVE_DISCOUNT
SELECT
    pd.id,
    pd.company_id,
    pd.product_id,
    p.product_name,
    p.product_code,
    pd.variant_id,
    pv.variant_code,
    (
      SELECT pvi.sku
      FROM product_variant_items pvi
      WHERE pvi.variant_id = pv.id
      ORDER BY pvi.is_default DESC, pvi.id ASC
      LIMIT 1
    ) AS variant_sku,
    pv.variant_name,
    pd.discount_id,
    d.discount_code,
    d.discount_name,
    d.discount_type,
    d.discount_value,
    d.minimum_quantity,
    d.maximum_discount,
    d.start_at AS discount_start_at,
    d.end_at AS discount_end_at,
    d.is_active AS discount_is_active,
    d.priority,
    d.is_stackable,
    pd.is_primary,
    pd.is_active
FROM product_discounts pd
JOIN products p ON pd.product_id = p.id
LEFT JOIN product_variants pv ON pd.variant_id = pv.id
JOIN discounts d ON pd.discount_id = d.id
WHERE pd.company_id = $1
  AND pd.product_id = $2
  AND (
    ($3::BIGINT IS NOT NULL AND pd.variant_id = $3::BIGINT)
    OR (pd.variant_id IS NULL)
  )
  AND pd.is_active = TRUE
  AND d.is_active = TRUE
  AND (d.start_at IS NULL OR d.start_at <= $4)
  AND (d.end_at IS NULL OR d.end_at >= $4)
ORDER BY
  (CASE WHEN pd.variant_id IS NOT NULL THEN 1 ELSE 0 END) DESC,
  pd.is_primary DESC,
  d.priority DESC,
  pd.id ASC
LIMIT 1;

-- Get product discount statistics per company (or globally when $1 IS NULL)
-- GET_PRODUCT_DISCOUNT_STATS
SELECT
    COUNT(*)::INT AS total,
    COUNT(*) FILTER (WHERE pd.is_active = TRUE)::INT AS active,
    COUNT(*) FILTER (WHERE pd.is_active = FALSE)::INT AS inactive,
    COUNT(*) FILTER (WHERE pd.is_primary = TRUE)::INT AS primary_mappings,
    COUNT(*) FILTER (WHERE pd.variant_id IS NULL)::INT AS product_level_mappings,
    COUNT(*) FILTER (WHERE pd.variant_id IS NOT NULL)::INT AS variant_level_mappings,
    COUNT(DISTINCT pd.product_id)::INT AS unique_products,
    COUNT(DISTINCT pd.discount_id)::INT AS unique_discounts
FROM product_discounts pd
WHERE ($1::BIGINT IS NULL OR pd.company_id = $1::BIGINT);
