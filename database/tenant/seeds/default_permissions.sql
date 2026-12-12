INSERT INTO permissions (code) VALUES
 ('users.user.read'),('users.user.create'),('users.user.update'),('users.role.manage'),
 ('students.student.read'),('students.student.create'),('students.student.update'),
 ('students.enrollment.read'),('students.enrollment.create'),
 ('academic.year.read'),('academic.year.manage'),('academic.campus.read'),('academic.campus.manage'),
 ('academic.class.read'),('academic.class.manage'),('academic.subject.read'),('academic.subject.manage'),
 ('academic.teacher.read'),('academic.teacher.manage'),('academic.assignment.manage'),
 ('academic.term.read'),('academic.term.manage'),
 ('assessments.assessment.read'),('assessments.assessment.create'),('assessments.assessment.publish'),
 ('assessments.assessment.view_all'),('assessments.assessment.manage_all'),
 ('assessments.grade.read'),('assessments.grade.create'),
 ('finance.fee.read'),('finance.fee.manage'),
 ('finance.invoice.read'),('finance.invoice.create'),('finance.invoice.cancel'),
 ('finance.payment.read'),('finance.payment.create'),('finance.payment.cancel'),
 ('accounting.entry.read'),('accounting.entry.create'),('accounting.report.read'),
 ('hr.employee.read'),('hr.employee.manage'),('payroll.run.create'),
 ('portal.access'),
 ('audit.log.read')
ON CONFLICT DO NOTHING;

-- Matrice rôle → permissions (idempotente ; extensible par établissement via l'écran « Rôles »).
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON
  r.code = 'school_admin'
  OR (r.code = 'director'   AND (p.code LIKE '%.read' OR p.code = 'assessments.assessment.view_all'))
  OR (r.code = 'accountant' AND p.code IN ('finance.fee.read','finance.invoice.read','finance.invoice.create','finance.payment.read','finance.payment.create',
        'accounting.entry.read','accounting.entry.create','accounting.report.read'))
  OR (r.code = 'secretary'  AND (p.code LIKE 'students.%' OR p.code IN ('academic.class.read','academic.year.read','academic.campus.read','academic.teacher.read','academic.term.read')))
  OR (r.code = 'teacher'    AND p.code IN ('students.student.read','academic.class.read','academic.year.read','academic.subject.read','academic.teacher.read',
        'academic.term.read','assessments.assessment.read','assessments.assessment.create','assessments.assessment.publish',
        'assessments.grade.read','assessments.grade.create'))
  OR (r.code IN ('parent','student') AND p.code = 'portal.access')
  OR (r.code = 'hr_manager' AND (p.code LIKE 'hr.%' OR p.code LIKE 'payroll.%'))
ON CONFLICT DO NOTHING;
