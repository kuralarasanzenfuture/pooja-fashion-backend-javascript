import { Router } from 'express';
import departmentRoutes from './departments/department.routes.js';
import employeeDesignationRoutes from './employeeDesignations/employeeDesignation.routes.js';
import employeeRoutes from './employees/employee.routes.js';
import employeeBranchAssignmentRoutes from './employeeBranchAssignments/employeeBranchAssignment.routes.js';
import employeeEmergencyContactRoutes from './employeeEmergencyContacts/employeeEmergencyContact.routes.js';
import employeeBankAccountRoutes from './employeeBankAccounts/employeeBankAccount.routes.js';
import employeeDocumentRoutes from './employeeDocuments/employeeDocument.routes.js';
import employeeShiftRoutes from './employeeShifts/employeeShift.routes.js';
import employeeSalaryHistoryRoutes from './employeeSalaryHistory/employeeSalaryHistory.routes.js';
import employeeShiftAssignmentRoutes from './employeeShiftAssignments/employeeShiftAssignment.routes.js';

const router = Router();

router.use('/departments', departmentRoutes);
router.use('/employee-designations', employeeDesignationRoutes);
router.use('/employee_designations', employeeDesignationRoutes);
router.use('/designations', employeeDesignationRoutes);
router.use('/employees', employeeRoutes);
router.use('/employee-branch-assignments', employeeBranchAssignmentRoutes);
router.use('/employee_branch_assignments', employeeBranchAssignmentRoutes);
router.use('/branch-assignments', employeeBranchAssignmentRoutes);
router.use('/employee-emergency-contacts', employeeEmergencyContactRoutes);
router.use('/employee_emergency_contacts', employeeEmergencyContactRoutes);
router.use('/emergency-contacts', employeeEmergencyContactRoutes);
router.use('/employee-bank-accounts', employeeBankAccountRoutes);
router.use('/employee_bank_accounts', employeeBankAccountRoutes);
router.use('/bank-accounts', employeeBankAccountRoutes);
router.use('/employee-documents', employeeDocumentRoutes);
router.use('/employee_documents', employeeDocumentRoutes);
router.use('/documents', employeeDocumentRoutes);
router.use('/employee-shifts', employeeShiftRoutes);
router.use('/employee_shifts', employeeShiftRoutes);
router.use('/shifts', employeeShiftRoutes);
router.use('/employee-salary-history', employeeSalaryHistoryRoutes);
router.use('/employee_salary_history', employeeSalaryHistoryRoutes);
router.use('/salary-history', employeeSalaryHistoryRoutes);
router.use('/employee-shift-assignments', employeeShiftAssignmentRoutes);
router.use('/employee_shift_assignments', employeeShiftAssignmentRoutes);
router.use('/shift-assignments', employeeShiftAssignmentRoutes);

export {
  departmentRoutes,
  employeeDesignationRoutes,
  employeeRoutes,
  employeeBranchAssignmentRoutes,
  employeeEmergencyContactRoutes,
  employeeBankAccountRoutes,
  employeeDocumentRoutes,
  employeeShiftRoutes,
  employeeSalaryHistoryRoutes,
  employeeShiftAssignmentRoutes,
};

export default router;
