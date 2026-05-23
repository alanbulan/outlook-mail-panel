export async function createImportBatch(db: D1Database, totalCount: number, source = 'paste'): Promise<number> {
  const result = await db.prepare(`
    INSERT INTO import_batches (source, status, total_count)
    VALUES (?, 'running', ?)
    RETURNING id
  `).bind(source, totalCount).first<{ id: number }>()
  if (!result) throw new Error('Failed to create import batch')
  return result.id
}

export async function addImportItem(
  db: D1Database,
  input: { batchId: number; email: string; status: string; error?: string; createdAccountId?: number },
): Promise<void> {
  await db.prepare(`
    INSERT INTO import_batch_items (batch_id, email, status, error, created_account_id)
    VALUES (?, ?, ?, ?, ?)
  `).bind(input.batchId, input.email.toLowerCase(), input.status, input.error ?? null, input.createdAccountId ?? null).run()
}

export async function finishImportBatch(db: D1Database, batchId: number): Promise<void> {
  const counts = await db.prepare(`
    SELECT
      SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS success_count,
      SUM(CASE WHEN status != 'success' THEN 1 ELSE 0 END) AS failed_count
    FROM import_batch_items
    WHERE batch_id = ?
  `).bind(batchId).first<{ success_count: number | null; failed_count: number | null }>()

  await db.prepare(`
    UPDATE import_batches
    SET status = 'completed', success_count = ?, failed_count = ?, completed_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(counts?.success_count ?? 0, counts?.failed_count ?? 0, batchId).run()
}

export async function listImportBatches(db: D1Database) {
  const result = await db.prepare('SELECT * FROM import_batches ORDER BY created_at DESC LIMIT 50').all()
  return result.results ?? []
}

export async function getImportBatch(db: D1Database, batchId: number) {
  const batch = await db.prepare('SELECT * FROM import_batches WHERE id = ?').bind(batchId).first()
  const items = await db.prepare('SELECT * FROM import_batch_items WHERE batch_id = ? ORDER BY id ASC').bind(batchId).all()
  return { batch, items: items.results ?? [] }
}
