import { getDatabasePool } from '../../../database/connection.js';
import * as customerRepo from './customer.repository.js';
import { toCustomerDTO, toCustomersDTO } from './customer.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  normalizeUpperCode,
  generateNextPrefixedCode,
  deriveCustomerDisplayName,
  verifyCompanyExists,
} from '../shared/customerManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getCustomers = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await customerRepo.findCustomers({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    customers: toCustomersDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllCustomers = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await customerRepo.findAllCustomers({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toCustomersDTO(rows);
};

export const getCustomersByCompanyId = async (companyId, query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required');
  }

  const pool = getPool();
  await verifyCompanyExists(pool, effectiveCompanyId);

  const rows = await customerRepo.findAllCustomers({
    ...query,
    company_id: effectiveCompanyId,
  });
  return toCustomersDTO(rows);
};

export const getCustomerStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const stats = await customerRepo.getCustomerStats(effectiveCompanyId);
  return {
    total: Number(stats?.total || 0),
    active: Number(stats?.active || 0),
    inactive: Number(stats?.inactive || 0),
    blocked: Number(stats?.blocked || 0),
    individual_count: Number(stats?.individual_count || 0),
    business_count: Number(stats?.business_count || 0),
    total_debit: Number(stats?.total_debit || 0),
    total_credit: Number(stats?.total_credit || 0),
    total_outstanding: Number(stats?.total_outstanding || 0),
  };
};

export const getCustomerOutstandingReport = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await customerRepo.findCustomerOutstandingReport({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    customers: toCustomersDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getCustomerById = async (id, user = null) => {
  const row = await customerRepo.findCustomerById(id);
  if (!row) {
    throw new NotFoundError(`Customer with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toCustomerDTO(row);
};

export const getCustomerSummaryById = async (id, user = null) => {
  const row = await customerRepo.findCustomerById(id);
  if (!row) {
    throw new NotFoundError(`Customer with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);

  const relations = await customerRepo.findCustomerRelations(id);
  return toCustomerDTO({
    ...row,
    addresses: relations.addresses,
    contacts: relations.contacts,
    documents: relations.documents,
  });
};

export const getCustomerByCode = async (customerCode, companyIdInput = null, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyIdInput);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to look up a customer by code');
  }

  const row = await customerRepo.findCustomerByCode(effectiveCompanyId, customerCode);
  if (!row) {
    throw new NotFoundError(
      `Customer with code '${customerCode}' not found for company ${effectiveCompanyId}`
    );
  }
  return toCustomerDTO(row);
};

export const checkCustomerCode = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to check customer code');
  }

  const code = normalizeUpperCode(query.customer_code);
  const excludeId = query.exclude_id || query.excludeId || null;
  const exists = await customerRepo.existsByCode(effectiveCompanyId, code, excludeId);

  return {
    exists,
    customer_code: code,
    company_id: String(effectiveCompanyId),
    message: exists
      ? `Customer code '${code}' is already in use`
      : `Customer code '${code}' is available`,
  };
};

const insertInlineAddressesAndContacts = async (
  client,
  companyId,
  customerId,
  addresses = [],
  contacts = []
) => {
  let hasBillingDefault = false;
  let hasShippingDefault = false;

  for (const addr of addresses) {
    const isDefBill = Boolean(addr.is_default_billing && addr.is_active !== false && !hasBillingDefault);
    const isDefShip = Boolean(addr.is_default_shipping && addr.is_active !== false && !hasShippingDefault);
    if (isDefBill) hasBillingDefault = true;
    if (isDefShip) hasShippingDefault = true;

    await client.query(
      `
        INSERT INTO customer_addresses (
          company_id, customer_id, address_type, address_name,
          contact_person, phone, address_line1, address_line2,
          landmark, city, district, state, state_code, postal_code, country,
          is_default_billing, is_default_shipping, is_active
        ) VALUES (
          $1, $2, $3, $4,
          $5, $6, $7, $8,
          $9, $10, $11, $12, $13, $14, $15,
          $16, $17, $18
        )
      `,
      [
        companyId,
        customerId,
        addr.address_type || 'both',
        addr.address_name ?? null,
        addr.contact_person ?? null,
        addr.phone ?? null,
        addr.address_line1,
        addr.address_line2 ?? null,
        addr.landmark ?? null,
        addr.city,
        addr.district ?? null,
        addr.state,
        addr.state_code ?? null,
        addr.postal_code ?? null,
        addr.country || 'India',
        isDefBill,
        isDefShip,
        addr.is_active ?? true,
      ]
    );
  }

  let hasPrimaryContact = false;
  for (const contact of contacts) {
    const isPrimary = Boolean(contact.is_primary && contact.is_active !== false && !hasPrimaryContact);
    if (isPrimary) hasPrimaryContact = true;

    await client.query(
      `
        INSERT INTO customer_contacts (
          company_id, customer_id, contact_name, designation,
          phone, alternate_phone, email, is_primary, is_active
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `,
      [
        companyId,
        customerId,
        contact.contact_name,
        contact.designation ?? null,
        contact.phone ?? null,
        contact.alternate_phone ?? null,
        contact.email ?? null,
        isPrimary,
        contact.is_active ?? true,
      ]
    );
  }
};

export const createCustomer = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const effectiveCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to create a customer');
  }

  const displayName = deriveCustomerDisplayName(data);
  if (!displayName) {
    throw new BadRequestError('Customer display_name is required');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await verifyCompanyExists(client, effectiveCompanyId);

    let groupRow = null;
    if (data.customer_group_id) {
      groupRow = await customerRepo.findGroupInCompany(
        data.customer_group_id,
        effectiveCompanyId,
        client
      );
      if (!groupRow) {
        throw new BadRequestError(
          `Customer group ${data.customer_group_id} does not belong to company ${effectiveCompanyId}`
        );
      }
    }

    let customerCode;
    if (data.customer_code) {
      customerCode = normalizeUpperCode(data.customer_code);
      const duplicate = await customerRepo.existsByCode(
        effectiveCompanyId,
        customerCode,
        null,
        client
      );
      if (duplicate) {
        throw new ConflictError(`Customer code '${customerCode}' already exists in this company`);
      }
    } else {
      customerCode = await generateNextPrefixedCode(
        client,
        'customers',
        'customer_code',
        effectiveCompanyId,
        'CUS-',
        4
      );
    }

    const effectiveCreditLimit =
      data.credit_limit !== undefined
        ? Number(data.credit_limit)
        : groupRow
          ? Number(groupRow.default_credit_limit || 0)
          : 0;
    const effectiveCreditDays =
      data.credit_days !== undefined
        ? Number(data.credit_days)
        : groupRow
          ? Number(groupRow.default_credit_days || 0)
          : 0;

    const created = await customerRepo.createCustomer(
      {
        ...data,
        company_id: effectiveCompanyId,
        customer_code: customerCode,
        display_name: displayName,
        credit_limit: effectiveCreditLimit,
        credit_days: effectiveCreditDays,
        created_by: userId,
      },
      client
    );

    if (
      (Array.isArray(data.addresses) && data.addresses.length > 0) ||
      (Array.isArray(data.contacts) && data.contacts.length > 0)
    ) {
      await insertInlineAddressesAndContacts(
        client,
        effectiveCompanyId,
        created.id,
        data.addresses || [],
        data.contacts || []
      );
    }

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'customers',
      entityType: 'Customer',
      entityId: created.id,
      entityName: `${created.display_name} (${created.customer_code})`,
      companyId: created.company_id,
      userId,
      description: `Created customer "${created.display_name}" (${created.customer_code})`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toCustomerDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateCustomer = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await customerRepo.findCustomerById(id, client);
    if (!existing) {
      throw new NotFoundError(`Customer with ID ${id} not found`);
    }

    assertTenantAccess(user, existing.company_id);

    if (data.customer_group_id) {
      const groupRow = await customerRepo.findGroupInCompany(
        data.customer_group_id,
        existing.company_id,
        client
      );
      if (!groupRow) {
        throw new BadRequestError(
          `Customer group ${data.customer_group_id} does not belong to company ${existing.company_id}`
        );
      }
    }

    let normalizedCode;
    if (data.customer_code !== undefined) {
      normalizedCode = normalizeUpperCode(data.customer_code);
      if (!normalizedCode) {
        throw new BadRequestError('Customer code cannot be empty');
      }
      const duplicate = await customerRepo.existsByCode(
        existing.company_id,
        normalizedCode,
        id,
        client
      );
      if (duplicate) {
        throw new ConflictError(`Customer code '${normalizedCode}' already exists in this company`);
      }
    }

    const updated = await customerRepo.updateCustomer(
      id,
      {
        ...data,
        ...(normalizedCode !== undefined ? { customer_code: normalizedCode } : {}),
        updated_by: userId,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'customers',
      entityType: 'Customer',
      entityId: updated.id,
      entityName: `${updated.display_name} (${updated.customer_code})`,
      companyId: updated.company_id,
      userId,
      description: `Updated customer "${updated.display_name}" (${updated.customer_code})`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toCustomerDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateCustomerStatus = async (id, status, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await customerRepo.findCustomerById(id);
  if (!existing) {
    throw new NotFoundError(`Customer with ID ${id} not found`);
  }

  assertTenantAccess(user, existing.company_id);

  const updated = await customerRepo.updateCustomerStatus(id, status, userId);

  await recordAuditLog({
    action: status === 'active' ? 'ACTIVATE' : 'DEACTIVATE',
    module: 'customers',
    entityType: 'Customer',
    entityId: updated.id,
    entityName: `${updated.display_name} (${updated.customer_code})`,
    companyId: updated.company_id,
    userId,
    description: `Changed customer "${updated.display_name}" status to ${status}`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toCustomerDTO(updated);
};

export const deleteCustomer = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await customerRepo.findCustomerById(id);
  if (!existing) {
    throw new NotFoundError(`Customer with ID ${id} not found`);
  }

  assertTenantAccess(user, existing.company_id);

  const deps = await customerRepo.countCustomerDependencies(id);
  const blockers = [];
  if (Number(deps?.transactions_count) > 0) blockers.push(`${deps.transactions_count} transaction(s)`);
  if (Number(deps?.receipts_count) > 0) blockers.push(`${deps.receipts_count} receipt(s)`);
  if (Number(deps?.addresses_count) > 0) blockers.push(`${deps.addresses_count} address(es)`);
  if (Number(deps?.contacts_count) > 0) blockers.push(`${deps.contacts_count} contact(s)`);
  if (Number(deps?.documents_count) > 0) blockers.push(`${deps.documents_count} document(s)`);

  if (blockers.length > 0) {
    throw new BadRequestError(
      `Cannot delete customer "${existing.display_name}" because linked records exist (${blockers.join(', ')}). Mark status as 'inactive' or 'blocked' instead.`
    );
  }

  await customerRepo.deleteCustomer(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'customers',
    entityType: 'Customer',
    entityId: existing.id,
    entityName: `${existing.display_name} (${existing.customer_code})`,
    companyId: existing.company_id,
    userId,
    description: `Deleted customer "${existing.display_name}" (${existing.customer_code})`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

