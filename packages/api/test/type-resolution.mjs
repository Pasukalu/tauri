// Copyright 2019-2024 Tauri Programme within The Commons Conservancy
// SPDX-License-Identifier: Apache-2.0
// SPDX-License-Identifier: MIT

import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Compile a consumer of the built package instead of resolving the TS sources.
const require = createRequire(import.meta.url)
const tsc = require.resolve('typescript/bin/tsc')
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const temp = mkdtempSync(join(tmpdir(), 'tauri-api-types-'))

try {
  const scope = join(temp, 'node_modules', '@tauri-apps')
  mkdirSync(scope, { recursive: true })
  symlinkSync(dist, join(scope, 'api'), 'junction')
  writeFileSync(join(temp, 'package.json'), JSON.stringify({ type: 'module' }))
  writeFileSync(
    join(temp, 'index.ts'),
    `
    import { app, core, dpi, event, image, menu, mocks, path, tray, webview,
      webviewWindow, window } from '@tauri-apps/api'
    import { Menu } from '@tauri-apps/api/menu'
    import { TrayIcon } from '@tauri-apps/api/tray'
    import { WebviewWindow } from '@tauri-apps/api/webviewWindow'

    type IsAny<T> = 0 extends (1 & T) ? true : false
    type Assert<T extends false> = T
    export type Resolved = [
      Assert<IsAny<typeof app>>, Assert<IsAny<typeof core>>,
      Assert<IsAny<typeof dpi>>, Assert<IsAny<typeof event>>,
      Assert<IsAny<typeof image>>, Assert<IsAny<typeof menu>>,
      Assert<IsAny<typeof mocks>>, Assert<IsAny<typeof path>>,
      Assert<IsAny<typeof tray>>, Assert<IsAny<typeof webview>>,
      Assert<IsAny<typeof webviewWindow>>, Assert<IsAny<typeof window>>,
      Assert<IsAny<typeof Menu.new>>, Assert<IsAny<typeof TrayIcon.new>>,
      Assert<IsAny<typeof WebviewWindow>>
    ]
    // @ts-expect-error A namespace must not be assignable to a symbol.
    export const invalid: symbol = app
    `
  )
  for (const moduleResolution of ['node16', 'nodenext', 'bundler']) {
    for (const skipLibCheck of [true, false]) {
      console.log(`${moduleResolution}, skipLibCheck=${skipLibCheck}`)
      writeFileSync(
        join(temp, 'tsconfig.json'),
        JSON.stringify({
          compilerOptions: {
            target: 'es2022',
            module:
              moduleResolution === 'bundler' ? 'esnext' : moduleResolution,
            moduleResolution,
            strict: true,
            noEmit: true,
            skipLibCheck,
            lib: ['es2022', 'esnext.disposable', 'dom'],
            types: []
          },
          files: ['index.ts']
        })
      )
      const result = spawnSync(process.execPath, [tsc, '-p', temp], {
        stdio: 'inherit'
      })
      if (result.error) throw result.error
      if (result.status !== 0) process.exitCode = 1
    }
  }
} finally {
  rmSync(temp, { recursive: true, force: true })
}
