CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT UNIQUE NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sessions_session_id ON sessions(session_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS mail_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL DEFAULT 'microsoft',
  microsoft_user_id TEXT,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  client_id TEXT,
  access_token_enc TEXT,
  refresh_token_enc TEXT,
  password_enc_optional TEXT,
  token_expires_at TEXT,
  scope TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  last_sync_at TEXT,
  delta_link TEXT,
  import_batch_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_mail_accounts_email ON mail_accounts(email);
CREATE INDEX IF NOT EXISTS idx_mail_accounts_status ON mail_accounts(status);

CREATE TABLE IF NOT EXISTS import_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL DEFAULT 'paste',
  status TEXT NOT NULL DEFAULT 'running',
  total_count INTEGER NOT NULL DEFAULT 0,
  success_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS import_batch_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id INTEGER NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL,
  error TEXT,
  created_account_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_import_items_batch_id ON import_batch_items(batch_id);

CREATE TABLE IF NOT EXISTS mail_folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL,
  graph_folder_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  parent_folder_id TEXT,
  total_item_count INTEGER DEFAULT 0,
  unread_item_count INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(account_id, graph_folder_id)
);

CREATE INDEX IF NOT EXISTS idx_mail_folders_account_id ON mail_folders(account_id);

CREATE TABLE IF NOT EXISTS mail_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL,
  graph_message_id TEXT NOT NULL,
  internet_message_id TEXT,
  conversation_id TEXT,
  folder_id TEXT,
  subject TEXT,
  sender_name TEXT,
  sender_email TEXT,
  to_recipients TEXT,
  cc_recipients TEXT,
  received_at TEXT,
  sent_at TEXT,
  has_attachments INTEGER DEFAULT 0,
  is_read INTEGER DEFAULT 0,
  importance TEXT,
  preview TEXT,
  body_content_type TEXT,
  body_html TEXT,
  body_text TEXT,
  raw_json TEXT,
  deleted_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(account_id, graph_message_id)
);

CREATE INDEX IF NOT EXISTS idx_mail_messages_account_received ON mail_messages(account_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_mail_messages_conversation ON mail_messages(account_id, conversation_id);
CREATE INDEX IF NOT EXISTS idx_mail_messages_sender_email ON mail_messages(sender_email);

CREATE TABLE IF NOT EXISTS mail_attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL,
  message_id INTEGER NOT NULL,
  graph_attachment_id TEXT NOT NULL,
  name TEXT,
  content_type TEXT,
  size INTEGER,
  is_inline INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(account_id, graph_attachment_id)
);

CREATE INDEX IF NOT EXISTS idx_mail_attachments_message_id ON mail_attachments(message_id);

CREATE TABLE IF NOT EXISTS send_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL,
  graph_message_id TEXT,
  to_recipients TEXT,
  cc_recipients TEXT,
  subject TEXT,
  status TEXT NOT NULL,
  error TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_send_logs_account_id ON send_logs(account_id);
CREATE INDEX IF NOT EXISTS idx_send_logs_created_at ON send_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
