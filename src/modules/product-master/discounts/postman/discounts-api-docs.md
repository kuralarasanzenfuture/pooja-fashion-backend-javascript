# Discounts API Documentation

Module responsible for promotional campaigns, coupon slabs, and discount calculations (`034_discounts.sql`). Supports percentage and fixed amount discounts, maximum discount caps, volume purchase minimum quantity thresholds, campaign start/end windows, priority & stacking evaluation, strict JWT multi-tenancy, and audit logging.

## Base URLs
- `/api/discounts`
- `/api/v1/discounts`
- `/api/product-master/discounts`

*All endpoints require `Authorization: Bearer <token>` header.*

---

## Endpoints Summary

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/discounts` | List discounts with search, campaign status filters, & pagination |
| `GET` | `/api/discounts/all` | List all discounts without pagination (for dropdowns / POS selectors) |
| `GET` | `/api/discounts/stats` | Get aggregate campaign counts and discount metrics |
| `GET` | `/api/discounts/check-name` | Check whether a discount name already exists in company scope |
| `GET` | `/api/discounts/check-code` | Check whether a discount code already exists in company scope |
| `GET` | `/api/discounts/company/:companyId` | List all discounts belonging to a specific company |
| `GET` | `/api/discounts/code/:companyId/:discountCode` | Fetch discount by company ID and discount code |
| `GET` | `/api/discounts/code/:discountCode` | Fetch discount by code in authenticated user's company scope |
| `GET` | `/api/discounts/:id` | Get single discount by ID |
| `POST` | `/api/discounts` | Create custom discount campaign (auto-generates code if omitted) |
| `PUT` | `/api/discounts/:id` | Update discount details |
| `PATCH` | `/api/discounts/:id/status` | Toggle discount active status |
| `DELETE` | `/api/discounts/:id` | Delete discount (checks if referenced by `product_discounts`) |
| `POST` | `/api/discounts/seed-defaults` | Seed standard retail promotional discounts for user's company |
| `POST` | `/api/discounts/seed/:companyId` | Seed standard retail promotional discounts for specific company |
| `POST` | `/api/discounts/calculate` | Real-time POS discount deduction, caps, & multi-discount stacking calculator |

---

## 1. Seed Standard Promotional Discounts
**`POST /api/discounts/seed-defaults`** or **`POST /api/discounts/seed/:companyId`**

Seeds 8 standard retail promotional discounts:
- `SUMMER10`: Summer Sale 10% (PERCENTAGE 10, Max ₹500 cap)
- `FESTIVE15`: Festival Offer 15% (PERCENTAGE 15, Max ₹1,000 cap)
- `SHIRT100`: Shirt Discount ₹100 (FIXED_AMOUNT 100, Min Qty: 1)
- `BUY2GET10`: Buy 2 Get 10% Off (PERCENTAGE 10, Min Qty: 2, Max ₹300 cap)
- `CLEARANCE20`: Clearance Sale 20% (PERCENTAGE 20, Max ₹2,000 cap)
- `FLAT200`: Flat ₹200 Discount (FIXED_AMOUNT 200)
- `KIDS5`: Kids Wear 5% Off (PERCENTAGE 5, Max ₹250 cap)
- `FABRIC50`: Fabric Discount ₹50 (FIXED_AMOUNT 50, Min Qty: 2)

---

## 2. Calculate Discount (POS Engine)
**`POST /api/discounts/calculate`**

Evaluates single or stacked discounts against checkout line items or cart amounts using `discount_id`, `discount_code`, `discount_ids` array (honoring `priority` and `is_stackable`), or direct parameters.

### Request Body (By Discount ID or Code)
```json
{
  "amount": 2000.00,
  "quantity": 2,
  "discount_id": "1"
}
```

### Request Body (Stacked Discounts)
```json
{
  "amount": 5000.00,
  "quantity": 5,
  "discount_ids": ["5", "1"]
}
```

### Request Body (Direct Parameters)
```json
{
  "amount": 10000.00,
  "quantity": 1,
  "discount_type": "PERCENTAGE",
  "discount_value": 20.0,
  "maximum_discount": 1000.0
}
```

### Response (200 OK)
```json
{
  "success": true,
  "message": "Discount calculated successfully",
  "data": {
    "original_amount": 10000.00,
    "quantity": 1,
    "discount_type": "PERCENTAGE",
    "discount_value": 20.0,
    "raw_discount": 2000.00,
    "applied_discount": 1000.00,
    "maximum_discount_cap": 1000.00,
    "final_amount": 9000.00,
    "savings_percentage": 10.00,
    "is_applicable": true
  }
}
```

---

## 3. Create Custom Discount
**`POST /api/discounts`**

### Request Body
```json
{
  "company_id": "1",
  "discount_code": "FLASH30",
  "discount_name": "Flash Sale 30% Off",
  "discount_type": "PERCENTAGE",
  "discount_value": 30.0,
  "minimum_quantity": 1,
  "maximum_discount": 1500.0,
  "start_at": "2026-09-23T00:00:00.000Z",
  "end_at": "2026-09-30T23:59:59.000Z",
  "priority": 10,
  "is_stackable": false,
  "is_active": true
}
```
*Note: `discount_code` is optional and auto-generated from `discount_name` if omitted. `company_id` is resolved automatically from the authenticated JWT token.*

---

## 4. List & Filter Discounts
**`GET /api/discounts?company_id=1&campaign_status=ACTIVE&page=1&limit=20&sort_by=priority&sort_order=desc`**

Supports filtering by:
- `discount_type`: `PERCENTAGE` | `FIXED_AMOUNT`
- `campaign_status`: `ACTIVE` | `UPCOMING` | `EXPIRED` | `INACTIVE`
- `currently_valid`: `true` | `false`
- `is_active`, `is_stackable`, `as_of`, `search`
