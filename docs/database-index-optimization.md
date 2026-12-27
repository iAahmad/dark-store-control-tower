
# Database Indexing & Query Optimization

## 1. Overview

This document describes the database indexing strategy, query
performance analysis, and optimization decisions for the
Dark Store Control Tower backend.

Database:
- PostgreSQL 16
- PostGIS 3.5
- Prisma ORM 7
- pg_stat_statements 1.10

The objective is to support efficient queries for:
- Organizations
- Cities
- Stores
- Products
- Inventory
- Service zones
- Orders
- Order status history

## 2. Existing Index Inventory

### Organizations
- Primary key
- Unique slug index

### Cities
- Primary key
- Unique composite index on name, state, country
- State index

### Stores
- Primary key
- Unique store code index
- Organization-city index
- Store status index

### Products
- Primary key
- Unique composite index on organization_id and SKU
- Organization index
- Product status index

### Inventory
- Primary key
- Unique composite index on store_id and product_id
- Store ID index
- Product ID index

### Service Zones
- Primary key
- Store ID index
- Status index
- Custom GiST spatial index on boundary geometry

### Orders
- Primary key
- Unique composite index on organization_id and order_number
- Organization ID index
- Store ID index
- Status index
- Created-at index

### Order Items
- Primary key
- Order ID index
- Product ID index

### Order Status History
- Primary key
- Order ID index
- Created-at index

## 3. Spatial Indexing

Service zones use PostGIS Polygon geometry.

A custom GiST index supports spatial queries:

```sql
CREATE INDEX "service_zones_boundary_gist_idx"
ON "service_zones"
USING GIST ("boundary");
```

This index is maintained through a raw SQL Prisma migration
because Prisma schema does not represent this custom GiST
index on the Unsupported geometry field.

Important:
- Preserve the custom migration.
- Do not remove the GiST index.
- Do not run destructive schema resets.

## 4. Inventory Query Analysis

Query purpose:

Find available inventory for a specific store and product.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    i.store_id,
    i.product_id,
    i.on_hand,
    i.reserved,
    (i.on_hand - i.reserved) AS available_stock
FROM inventories i
WHERE i.store_id = (
    SELECT id FROM stores WHERE code = 'QK-PAT-001'
)
AND i.product_id = (
    SELECT id FROM products WHERE sku = 'QK-RICE-001'
);
```

Observed execution plan:
- Sequential scan on inventories.
- Sequential scans on stores and products.
- Shared buffers: 3 hits.
- Execution time: 0.189 ms.

Reason:

The test database contains very few rows. PostgreSQL
chooses sequential scans because they are efficient for
small tables.

The existing unique composite index on
(store_id, product_id) supports this lookup.

Decision:

No additional inventory index required at this stage.

## 5. Orders Query Analysis

Query purpose:

Fetch the latest pending orders for an organization.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    id,
    order_number,
    organization_id,
    store_id,
    status,
    total,
    created_at
FROM orders
WHERE organization_id = (
    SELECT id
    FROM organizations
    WHERE slug = 'quick-kart'
)
AND status = 'PENDING'
ORDER BY created_at DESC
LIMIT 20;
```

Observed execution plan:
- Sequential scan on organizations.
- Sequential scan on orders.
- Sort by created_at DESC.
- Sort method: quicksort.
- Shared buffers: 5 hits.
- Execution time: 0.102 ms.

Test data:
- Total orders: 2
- Pending orders: 2

Decision:

Keep existing indexes.

A potential future composite index:

```sql
CREATE INDEX orders_org_status_created_at_idx
ON orders (organization_id, status, created_at DESC);
```

This index is not created because the current dataset
is too small to demonstrate a measurable benefit.

Evaluate it again with realistic production-like data
and query workload.

## 6. pg_stat_statements

Enabled PostgreSQL query statistics using:

```yaml
command:
  - "postgres"
  - "-c"
  - "shared_preload_libraries=pg_stat_statements"
```

Installed the extension:

```sql
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
```

Verified version:

```text
pg_stat_statements 1.10
```

Query used for monitoring:

```sql
SELECT
    query,
    calls,
    round(total_exec_time::numeric, 3) AS total_time_ms,
    round(mean_exec_time::numeric, 3) AS avg_time_ms
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 10;
```

## 7. Measured Query Performance

Measurements from the test database:

| Query | Calls | Average execution |
|---|---:|---:|
| Orders lookup | 1 | 0.130 ms |
| Inventory lookup | 1 | 0.073 ms |

These are initial test measurements, not production
performance benchmarks.

## 8. Index Optimization Decisions

| Area | Decision |
|---|---|
| Organization indexes | Keep |
| Orders indexes | Keep |
| Inventory composite unique index | Keep |
| Service zone GiST index | Keep |
| Additional orders composite index | Defer |
| Additional inventory index | Not required currently |

No existing indexes were removed.

## 9. Future Optimization Strategy

Before adding or removing indexes:

1. Collect representative application query workloads.
2. Generate realistic test data.
3. Run EXPLAIN (ANALYZE, BUFFERS).
4. Monitor pg_stat_statements over time.
5. Compare query execution plans.
6. Evaluate index size and write overhead.
7. Test changes before applying migrations.

For spatial queries, verify that PostGIS spatial operators
can use the service zone GiST index.

## 10. Safety Guidelines

- Never run migrate reset on a database containing required data.
- Never remove the custom service zone GiST index.
- Do not apply destructive SQL generated by Prisma schema diff
  without reviewing it.
- Preserve existing PostgreSQL Docker volumes.
- Keep database credentials out of Git.
- Review index usage over a meaningful observation period
  before dropping any index.

## 11. Conclusion

The current database has the required primary, unique,
lookup, and spatial indexes for the implemented backend.

Initial query measurements are fast on the small test dataset.

Further index optimization will be based on realistic data,
measured workloads, and execution plans rather than
speculative index creation.
