import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, resolve as resolvePath } from 'node:path'

const sourceRoot = resolvePath(dirname(fileURLToPath(import.meta.url)), '..', '..')

function toTypeScript(path: string): string {
  return path.replace(/\.js$/, '.ts')
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/') && specifier.endsWith('.js')) {
      const target = resolvePath(sourceRoot, toTypeScript(specifier.slice(2)))
      return nextResolve(pathToFileURL(target).href, context)
    }
    if (/^\.{1,2}\//.test(specifier) && specifier.endsWith('.js') && context.parentURL?.startsWith('file:')) {
      const target = resolvePath(dirname(fileURLToPath(context.parentURL)), specifier)
      if (!existsSync(target) && existsSync(toTypeScript(target))) {
        return nextResolve(pathToFileURL(toTypeScript(target)).href, context)
      }
    }
    return nextResolve(specifier, context)
  }
})
