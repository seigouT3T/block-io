import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** 拡張子のない相対 import を .ts / .tsx に読み替える */
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
    for (const ext of ['.ts', '.tsx']) {
      try {
        const candidate = await nextResolve(specifier + ext, context);
        if (existsSync(fileURLToPath(candidate.url))) return candidate;
      } catch {
        // その拡張子では見つからなかっただけなので、次を試す
      }
    }
  }
  return nextResolve(specifier, context);
}
