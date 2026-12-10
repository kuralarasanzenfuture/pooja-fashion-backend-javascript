import { getDatabasePool } from '../../../database/connection.js';
import * as supplierRepo from './supplier.repository.js';
import { toSupplierDTO, toSuppliersDTO } from './supplier.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  resolveCompanyScopedActorId,
  normalizeUpperCode,
  generateNextPrefixedCode,
  deriveSupplierDisplayName,
  verifyCompanyExists,
  resolveBranchForCompany,
} from '../shared/supplierManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getSuppliers = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await supplierRepo.findSuppliers({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    suppliers: toSuppliersDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllSuppliers = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await supplierRepo.findAllSuppliers({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toSuppliersDTO(rows);
};

export const getSuppliersByCompanyId = async (companyId, query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required');
  }

  const pool = getPool();
  await verifyCompanyExists(pool, effectiveCompanyId);

  const rows = await supplierRepo.findAllSuppliers({
    ...query,
    company_id: effectiveCompanyId,
  });
  return toSuppliersDTO(rows);
};

export const getSupplierStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const stats = await supplierRepo.getSupplierStats(effectiveCompanyId);
  return {
    total: Number(stats?.total || 0),
    active: Number(stats?.active || 0),
    inactive: Number(stats?.inactive || 0),
    blocked: Number(stats?.blocked || 0),
    individual_count: Number(stats?.individual_count || 0),
    business_count: Number(stats?.business_count || 0),
    total_credit: Number(stats?.total_credit || 0),
    total_debit: Number(stats?.total_debit || 0),
    total_payable: Number(stats?.total_payable || 0),
  };
};

export const getSupplierOutstandingReport = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await supplierRepo.findSupplierOutstandingReport({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    suppliers: toSuppliersDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getSupplierById = async (id, user = null) => {
  const row = await supplierRepo.findSupplierById(id);
  if (!row) {
    throw new NotFoundError(`Supplier with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toSupplierDTO(row);
};

export const getSupplierSummaryById = async (id, user = null) => {
  const row = await supplierRepo.findSupplierById(id);
  if (!row) {
    throw new NotFoundError(`Supplier with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);

  const relations = await supplierRepo.findSupplierRelations(id);
  return toSupplierDTO({
    ...row,
    addresses: relations.addresses,
    contacts: relations.contacts,
    bank_accounts: relations.bank_accounts,
    documents: relations.documents,
  });
};

export const getSupplierByCode = async (supplierCode, companyIdInput = null, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyIdInput);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to look up a supplier by code');
  }

  const row = await supplierRepo.findSupplierByCode(effectiveCompanyId, supplierCode);
  if (!row) {
    throw new NotFoundError(
      `Supplier with code '${supplierCode}' not found for company ${effectiveCompanyId}`
    );
  }
  return toSupplierDTO(row);
};

export const checkSupplierCode = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to check supplier code');
  }

  const code = normalizeUpperCode(query.supplier_code);
  const excludeId = query.exclude_id || query.excludeId || null;
  const exists = await supplierRepo.existsByCode(effectiveCompanyId, code, excludeId);

  return {
    exists,
    supplier_code: code,
    company_id: String(effectiveCompanyId),
    message: exists
      ? `Supplier code '${code}' is already in use`
      : `Supplier code '${code}' is available`,
  };
};

const insertInlineSupplierRelations = async (
  client,
  companyId,
  supplierId,
  { addresses = [], contacts = [], bank_accounts = [] } = {}
) => {
  let hasBilling = false;
  let hasShipping = false;

  for (const addr of addresses) {
    const isDefBill = Boolean(addr.is_default_billing && addr.is_active !== false && !hasBilling);
    const isDefShip = Boolean(addr.is_default_shipping && addr.is_active !== false && !hasShipping);
    if (isDefBill) hasBilling = true;
    if (isDefShip) hasShipping = true;

    await client.query(
      `
        INSERT INTO supplier_addresses (
          company_id, supplier_id, address_type, address_name,
          contact_person, phone, address_line1, address_line2,
          city, district, state, state_code, postal_code, country,
          is_default_billing, is_default_shipping, is_active
        ) VALUES (
          $1, $2, $3, $4,
          $5, $6, $7, $8,
          $9, $10, $11, $12, $13, $14,
          $15, $16, $17
        )
      `,
      [
        companyId,
        supplierId,
        addr.address_type || 'office',
        addr.address_name ?? null,
        addr.contact_person ?? null,
        addr.phone ?? null,
        addr.address_line1,
        addr.address_line2 ?? null,
        addr.city ?? null,
        addr.district ?? null,
        addr.state ?? null,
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
        INSERT INTO supplier_contacts (
          company_id, supplier_id, contact_name, designation,
          phone, alternate_phone, email, is_primary, is_active
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `,
      [
        companyId,
        supplierId,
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

  let hasPrimaryBank = false;
  for (const bank of bank_accounts) {
    const isPrimary = Boolean(bank.is_primary && bank.is_active !== false && !hasPrimaryBank);
    if (isPrimary) hasPrimaryBank = true;

    await client.query(
      `
        INSERT INTO supplier_bank_accounts (
          company_id, supplier_id, bank_name, branch_name,
          account_holder_name, account_number, account_type,
          ifsc_code, upi_id, is_primary, is_active
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      `,
      [
        companyId,
        supplierId,
        bank.bank_name,
        bank.branch_name ?? null,
        bank.account_holder_name,
        bank.account_number,
        bank.account_type || 'current',
        bank.ifsc_code ?? null,
        bank.upi_id ?? null,
        isPrimary,
        bank.is_active ?? true,
      ]
    );
  }
};

export const createSupplier = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const effectiveCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to create a supplier');
  }

  const displayName = deriveSupplierDisplayName(data);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await verifyCompanyExists(client, effectiveCompanyId);
    const scopedActorId = await resolveCompanyScopedActorId(
      client,
      user,
      userId,
      effectiveCompanyId
    );

    let groupRow = null;
    if (data.supplier_group_id) {
      groupRow = await supplierRepo.findGroupInCompany(
        data.supplier_group_id,
        effectiveCompanyId,
        client
      );
      if (!groupRow) {
        throw new BadRequestError(
          `Supplier group ${data.supplier_group_id} does not belong to company ${effectiveCompanyId}`
        );
      }
    }

    if (data.gstin) {
      const gstExists = await supplierRepo.existsByGstin(effectiveCompanyId, data.gstin, null, client);
      if (gstExists) {
        throw new ConflictError(`GSTIN '${data.gstin}' is already registered for another supplier`);
      }
    }

    let supplierCode;
    if (data.supplier_code) {
      supplierCode = normalizeUpperCode(data.supplier_code);
      const duplicate = await supplierRepo.existsByCode(
        effectiveCompanyId,
        supplierCode,
        null,
        client
      );
      if (duplicate) {
        throw new ConflictError(`Supplier code '${supplierCode}' already exists in this company`);
      }
    } else {
      supplierCode = await generateNextPrefixedCode(
        client,
        'suppliers',
        'supplier_code',
        effectiveCompanyId,
        'SUP-',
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

    const openingBalance = Number(data.opening_balance || 0);
    const openingBalanceType = data.opening_balance_type || 'payable';

    const created = await supplierRepo.createSupplier(
      {
        ...data,
        company_id: effectiveCompanyId,
        supplier_code: supplierCode,
        display_name: displayName,
        credit_limit: effectiveCreditLimit,
        credit_days: effectiveCreditDays,
        opening_balance: openingBalance,
        opening_balance_type: openingBalanceType,
        created_by: scopedActorId,
      },
      client
    );

    await insertInlineSupplierRelations(client, effectiveCompanyId, created.id, {
      addresses: data.addresses || [],
      contacts: data.contacts || [],
      bank_accounts: data.bank_accounts || [],
    });

    // Post initial opening_balance ledger entry cleanly (credit for payable, debit for advance)
    let openingLedgerRow = null;
    if (openingBalance > 0) {
      const branchId = await resolveBranchForCompany(
        client,
        effectiveCompanyId,
        data.branch_id,
        user
      );
      const txNo = await generateNextPrefixedCode(
        client,
        'supplier_transactions',
        'transaction_no',
        effectiveCompanyId,
        'ST-',
        5
      );
      const isPayable = openingBalanceType === 'payable';
      const txRes = await client.query(
        `
          INSERT INTO supplier_transactions (
            company_id, branch_id, supplier_id,
            transaction_no, transaction_type,
            reference_type, reference_id, reference_no,
            debit_amount, credit_amount, description, created_by
          ) VALUES (
            $1, $2, $3,
            $4, 'opening_balance',
            'opening', $3, $5,
            $6, $7, $8, $9
          )
          RETURNING *
        `,
        [
          effectiveCompanyId,
          branchId,
          created.id,
          txNo,
          created.supplier_code,
          isPayable ? 0 : openingBalance,
          isPayable ? openingBalance : 0,
          `Opening ${openingBalanceType} balance for ${created.supplier_name}`,
          scopedActorId,
        ]
      );
      openingLedgerRow = txRes.rows[0];
    }

    const refreshed = await supplierRepo.findSupplierById(created.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'suppliers',
      entityType: 'Supplier',
      entityId: refreshed.id,
      entityName: `${refreshed.supplier_name} (${refreshed.supplier_code})`,
      companyId: refreshed.company_id,
      userId,
      description: `Created supplier "${refreshed.supplier_name}" (${refreshed.supplier_code})`,
      oldData: null,
      newData: { ...refreshed, opening_ledger_entry: openingLedgerRow },
      requestContext,
    });

    return toSupplierDTO(refreshed);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateSupplier = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await supplierRepo.findSupplierById(id, client);
    if (!existing) {
      throw new NotFoundError(`Supplier with ID ${id} not found`);
    }

    assertTenantAccess(user, existing.company_id);

    if (data.supplier_group_id) {
      const groupRow = await supplierRepo.findGroupInCompany(
        data.supplier_group_id,
        existing.company_id,
        client
      );
      if (!groupRow) {
        throw new BadRequestError(
          `Supplier group ${data.supplier_group_id} does not belong to company ${existing.company_id}`
        );
      }
    }

    if (data.gstin) {
      const gstExists = await supplierRepo.existsByGstin(existing.company_id, data.gstin, id, client);
      if (gstExists) {
        throw new ConflictError(`GSTIN '${data.gstin}' is already registered for another supplier`);
      }
    }

    let normalizedCode;
    if (data.supplier_code !== undefined) {
      normalizedCode = normalizeUpperCode(data.supplier_code);
      if (!normalizedCode) {
        throw new BadRequestError('Supplier code cannot be empty');
      }
      const duplicate = await supplierRepo.existsByCode(
        existing.company_id,
        normalizedCode,
        id,
        client
      );
      if (duplicate) {
        throw new ConflictError(`Supplier code '${normalizedCode}' already exists in this company`);
      }
    }

    const scopedActorId = await resolveCompanyScopedActorId(
      client,
      user,
      userId,
      existing.company_id
    );

    const updated = await supplierRepo.updateSupplier(
      id,
      {
        ...data,
        ...(normalizedCode !== undefined ? { supplier_code: normalizedCode } : {}),
        updated_by: scopedActorId,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'suppliers',
      entityType: 'Supplier',
      entityId: updated.id,
      entityName: `${updated.supplier_name} (${updated.supplier_code})`,
      companyId: updated.company_id,
      userId,
      description: `Updated supplier "${updated.supplier_name}" (${updated.supplier_code})`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toSupplierDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateSupplierStatus = async (id, status, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await supplierRepo.findSupplierById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier with ID ${id} not found`);
  }

  assertTenantAccess(user, existing.company_id);

  const pool = getPool();
  const scopedActorId = await resolveCompanyScopedActorId(pool, user, userId, existing.company_id);
  const updated = await supplierRepo.updateSupplierStatus(id, status, scopedActorId);

  await recordAuditLog({
    action: status === 'active' ? 'ACTIVATE' : 'DEACTIVATE',
    module: 'suppliers',
    entityType: 'Supplier',
    entityId: updated.id,
    entityName: `${updated.supplier_name} (${updated.supplier_code})`,
    companyId: updated.company_id,
    userId,
    description: `Changed supplier "${updated.supplier_name}" status to ${status}`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toSupplierDTO(updated);
};

export const deleteSupplier = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await supplierRepo.findSupplierById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier with ID ${id} not found`);
  }

  assertTenantAccess(user, existing.company_id);

  const deps = await supplierRepo.countSupplierDependencies(id);
  const blockers = [];
  if (Number(deps?.transactions_count) > 0) blockers.push(`${deps.transactions_count} transaction(s)`);
  if (Number(deps?.addresses_count) > 0) blockers.push(`${deps.addresses_count} address(es)`);
  if (Number(deps?.contacts_count) > 0) blockers.push(`${deps.contacts_count} contact(s)`);
  if (Number(deps?.bank_accounts_count) > 0) blockers.push(`${deps.bank_accounts_count} bank account(s)`);
  if (Number(deps?.documents_count) > 0) blockers.push(`${deps.documents_count} document(s)`);

  if (blockers.length > 0) {
    throw new BadRequestError(
      `Cannot delete supplier "${existing.supplier_name}" because linked records exist (${blockers.join(', ')}). Mark status as 'inactive' or 'blocked' instead.`
    );
  }

  await supplierRepo.deleteSupplier(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'suppliers',
    entityType: 'Supplier',
    entityId: existing.id,
    entityName: `${existing.supplier_name} (${existing.supplier_code})`,
    companyId: existing.company_id,
    userId,
    description: `Deleted supplier "${existing.supplier_name}" (${existing.supplier_code})`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

