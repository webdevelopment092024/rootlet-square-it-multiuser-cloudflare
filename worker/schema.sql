PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('super_admin','project_manager','accountant','member')),
 active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS clients (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT, email TEXT, phone TEXT,
 notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS projects (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, client_id TEXT REFERENCES clients(id),
 manager_id TEXT REFERENCES users(id), description TEXT, budget_paisa INTEGER NOT NULL DEFAULT 0,
 status TEXT NOT NULL DEFAULT 'planning', start_date TEXT, due_date TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS tasks (
 id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id), title TEXT NOT NULL,
 description TEXT, assignee_id TEXT REFERENCES users(id), status TEXT NOT NULL DEFAULT 'todo',
 priority TEXT NOT NULL DEFAULT 'medium', due_date TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS payroll (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), period TEXT NOT NULL,
 base_salary_paisa INTEGER NOT NULL DEFAULT 0, bonus_paisa INTEGER NOT NULL DEFAULT 0,
 advance_paisa INTEGER NOT NULL DEFAULT 0, paid_paisa INTEGER NOT NULL DEFAULT 0,
 status TEXT NOT NULL DEFAULT 'pending', paid_at TEXT, notes TEXT
);
CREATE TABLE IF NOT EXISTS transactions (
 id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id), client_id TEXT REFERENCES clients(id),
 user_id TEXT REFERENCES users(id), kind TEXT NOT NULL CHECK(kind IN ('income','expense')),
 category TEXT NOT NULL, description TEXT NOT NULL, amount_paisa INTEGER NOT NULL CHECK(amount_paisa >= 0),
 currency TEXT NOT NULL DEFAULT 'BDT', payment_method TEXT, reference TEXT,
 transaction_date TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS audit_log (
 id TEXT PRIMARY KEY, actor_id TEXT REFERENCES users(id), action TEXT NOT NULL,
 entity TEXT NOT NULL, entity_id TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(transaction_date);
