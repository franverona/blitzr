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

const manual = (day: number) => `blitzr-2026-12-${String(day).padStart(2, '0')}T10-00-00-000Z.db`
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
    const files = [manual(4), manual(1), manual(3), manual(2)]
    expect(backupsToPrune(files, 'manual', 2)).toEqual([manual(1), manual(2)])
  })

  it('counts each kind on its own', () => {
    const files = [manual(1), manual(2), preMigration(1), preMigration(2), preMigration(3)]
    expect(backupsToPrune(files, 'manual', 2)).toEqual([])
    expect(backupsToPrune(files, 'pre-migration', 2)).toEqual([preMigration(1)])
    const accountChange = (day: number) =>
      `pre-account-change-2026-12-${String(day).padStart(2, '0')}T10-00-00-000Z.db`
    const withAccount = [...files, accountChange(1), accountChange(2)]
    expect(backupsToPrune(withAccount, 'pre-account-change', 1)).toEqual([accountChange(1)])
    expect(backupsToPrune(withAccount, 'pre-migration', 2)).toEqual([preMigration(1)])
  })

  it('never picks a file that is not a backup of that kind', () => {
    const files = [
      'blitzr.db',
      'notes.txt',
      'blitzr-2026-12-01T10-00-00-000Z.db.bak',
      'my-blitzr-2026-12-01T10-00-00-000Z.db',
      'blitzr-old.db',
      'pre-migration-keep.db',
      manual(5),
    ]
    expect(backupsToPrune(files, 'manual', 1)).toEqual([])
    expect(backupsToPrune(files, 'pre-migration', 1)).toEqual([])
  })

  it('never picks the backup just written', () => {
    // A clock set back makes the new one sort oldest.
    const files = [manual(1), manual(2), manual(3)]
    expect(backupsToPrune(files, 'manual', 2, manual(1))).toEqual([])
  })

  it('keeps everything when the limit is 0', () => {
    expect(backupsToPrune([manual(1), manual(2)], 'manual', 0)).toEqual([])
  })
})

describe('pruneBackups', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blitzr-backups-'))
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

  it('deletes the old backups of one kind and leaves everything else', () => {
    const names = [manual(1), manual(2), manual(3), preMigration(1), 'blitzr.db', 'readme.txt']
    for (const name of names) fs.writeFileSync(path.join(dir, name), '')
    expect(pruneBackups(dir, 'manual', manual(3), 2)).toEqual([manual(1)])
    expect(fs.readdirSync(dir).sort()).toEqual(
      ['blitzr.db', manual(2), manual(3), preMigration(1), 'readme.txt'].sort(),
    )
  })
})
