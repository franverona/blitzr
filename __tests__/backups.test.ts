import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  DEFAULT_BACKUPS_KEEP,
  backupStamp,
  backupsToKeep,
  backupsToPrune,
  pruneBackups,
} from '@/lib/backups'

const local = (day: number) => `local-2026-12-${String(day).padStart(2, '0')}T10-00-00-000Z.db`
const hosted = (day: number) => local(day).replace('local-', 'hosted-')
const preMigration = (day: number) =>
  `pre-migration-2026-12-${String(day).padStart(2, '0')}T10-00-00-000Z.db`

describe('backupStamp', () => {
  it('makes a file-name-safe ISO time', () => {
    expect(backupStamp(new Date('2026-12-16T09:05:03.042Z'))).toBe('2026-12-16T09-05-03-042Z')
  })
})

describe('backupsToKeep', () => {
  it('defaults when unset, blank or not a non-negative integer', () => {
    for (const value of [undefined, '', '  ', 'ten', '-1', '2.5']) {
      expect(backupsToKeep(value)).toBe(DEFAULT_BACKUPS_KEEP)
    }
  })

  it('reads a count, 0 included', () => {
    expect(backupsToKeep('3')).toBe(3)
    expect(backupsToKeep('0')).toBe(0)
  })
})

describe('backupsToPrune', () => {
  it('picks the oldest past the limit, whatever order the listing is in', () => {
    const files = [local(4), local(1), local(3), local(2)]
    expect(backupsToPrune(files, 'local', 2)).toEqual([local(1), local(2)])
  })

  it('counts each kind on its own', () => {
    const files = [local(1), local(2), preMigration(1), preMigration(2), preMigration(3)]
    expect(backupsToPrune(files, 'local', 2)).toEqual([])
    expect(backupsToPrune(files, 'pre-migration', 2)).toEqual([preMigration(1)])
    const accountChange = (day: number) =>
      `pre-account-change-2026-12-${String(day).padStart(2, '0')}T10-00-00-000Z.db`
    const withAccount = [...files, accountChange(1), accountChange(2)]
    expect(backupsToPrune(withAccount, 'pre-account-change', 1)).toEqual([accountChange(1)])
    expect(backupsToPrune(withAccount, 'pre-migration', 2)).toEqual([preMigration(1)])
  })

  it('never counts hosted copies with local ones', () => {
    const files = [hosted(1), hosted(2), hosted(3), local(4), local(5)]
    expect(backupsToPrune(files, 'local', 1)).toEqual([local(4)])
    expect(backupsToPrune(files, 'hosted', 2)).toEqual([hosted(1)])
  })

  it('never picks an old blitzr-* copy, which could be hosted or local', () => {
    const old = [1, 2, 3].map((day) => local(day).replace('local-', 'blitzr-'))
    for (const kind of ['local', 'hosted'] as const) {
      expect(backupsToPrune([...old, local(4), hosted(4)], kind, 1)).toEqual([])
    }
  })

  it('never picks a file that is not a backup of that kind', () => {
    const files = [
      'blitzr.db',
      'notes.txt',
      'local-2026-12-01T10-00-00-000Z.db.bak',
      'my-local-2026-12-01T10-00-00-000Z.db',
      'local-old.db',
      'pre-migration-keep.db',
      local(5),
    ]
    expect(backupsToPrune(files, 'local', 1)).toEqual([])
    expect(backupsToPrune(files, 'pre-migration', 1)).toEqual([])
  })

  it('never picks the backup just written', () => {
    // A clock set back makes the new one sort oldest.
    const files = [local(1), local(2), local(3)]
    expect(backupsToPrune(files, 'local', 2, local(1))).toEqual([])
  })

  it('keeps everything when the limit is 0', () => {
    expect(backupsToPrune([local(1), local(2)], 'local', 0)).toEqual([])
  })
})

describe('pruneBackups', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blitzr-backups-'))
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

  it('deletes the old backups of one kind and leaves everything else', () => {
    const names = [local(1), local(2), local(3), preMigration(1), 'blitzr.db', 'readme.txt']
    for (const name of names) fs.writeFileSync(path.join(dir, name), '')
    expect(pruneBackups(dir, 'local', local(3), 2)).toEqual([local(1)])
    expect(fs.readdirSync(dir).sort()).toEqual(
      ['blitzr.db', local(2), local(3), preMigration(1), 'readme.txt'].sort(),
    )
  })
})
