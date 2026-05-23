import type { GraphFolder } from '../types'

export async function upsertFolder(db: D1Database, accountId: number, folder: GraphFolder): Promise<void> {
  await db.prepare(`
    INSERT INTO mail_folders (
      account_id, graph_folder_id, display_name, parent_folder_id,
      total_item_count, unread_item_count, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(account_id, graph_folder_id) DO UPDATE SET
      display_name = excluded.display_name,
      parent_folder_id = excluded.parent_folder_id,
      total_item_count = excluded.total_item_count,
      unread_item_count = excluded.unread_item_count,
      updated_at = CURRENT_TIMESTAMP
  `).bind(
    accountId,
    folder.id,
    folder.displayName || '未命名文件夹',
    folder.parentFolderId ?? null,
    folder.totalItemCount ?? 0,
    folder.unreadItemCount ?? 0,
  ).run()
}

export async function listFolders(db: D1Database, accountId: number) {
  const result = await db.prepare(`
    SELECT * FROM mail_folders
    WHERE account_id = ?
    ORDER BY
      CASE display_name
        WHEN 'Inbox' THEN 0
        WHEN 'Junk Email' THEN 1
        WHEN 'Sent Items' THEN 2
        WHEN 'Drafts' THEN 3
        WHEN 'Archive' THEN 4
        WHEN 'Deleted Items' THEN 5
        ELSE 10
      END,
      display_name ASC
  `).bind(accountId).all()
  return result.results ?? []
}

export async function getFolder(db: D1Database, accountId: number, folderId: string) {
  return await db.prepare('SELECT * FROM mail_folders WHERE account_id = ? AND graph_folder_id = ?')
    .bind(accountId, folderId)
    .first()
}
