// src の拡張子なしの import を .ts に解決する（tests/ts-resolve.mjs と同じフックを、どこから走らせても使えるようにしたもの）
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

register(pathToFileURL(`${process.env.REPO}/tests/ts-resolve-hooks.mjs`).href, import.meta.url);
