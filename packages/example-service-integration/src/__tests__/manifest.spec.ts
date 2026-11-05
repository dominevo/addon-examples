import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { validatePackageDir } from '../../../../scripts/validate-manifests.js'

const pkgDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

describe('example-service-integration manifest', () => {
  it('matches the platform manifest keys and known capabilities', async () => {
    const findings = await validatePackageDir(pkgDir)
    expect(findings.filter((finding) => finding.level === 'error')).toEqual([])
  })
})
