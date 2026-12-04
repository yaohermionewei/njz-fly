#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

output=${1:-dist-xhs/njz-fly-xiaohongshu.zip}
[[ "$output" == *.zip ]] || { echo '输出路径必须以 .zip 结尾' >&2; exit 1; }
staging=$(mktemp -d "${TMPDIR:-/tmp}/njz-xhs-build.XXXXXXXX")
trap 'rm -rf "$staging"' EXIT
bundle="$staging/bundle"

npm run typecheck
npm run build -- --mode xiaohongshu --outDir "$bundle"

node --input-type=module - "$bundle" <<'NODE'
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const root = process.argv[2];
const fonts = join(root, 'fonts');
const licenses = {};
for (const name of readdirSync(fonts).filter(name => name.endsWith('.txt'))) {
  const file = join(fonts, name);
  licenses[name] = readFileSync(file, 'utf8');
  rmSync(file);
}
writeFileSync(join(fonts, 'licenses.json'), JSON.stringify(licenses));
for (const name of ['manifest.json', 'icon-192x192.webp', 'icon-512x512.webp']) {
  rmSync(join(root, name), { force: true });
}

const html = readFileSync(join(root, 'index.html'), 'utf8');
const code = readFileSync(join(root, 'app.js'), 'utf8');
for (const name of readdirSync(join(root, 'assets'))) {
  if (name.startsWith('wechat-reward-code-') && !code.includes(name)) rmSync(join(root, 'assets', name));
}
if (!/<script defer src="\.\/app\.js"><\/script>/.test(html) || /type="module"|\son\w+="|<script>(?!<\/script>)/.test(html) ||
    !/<link rel="stylesheet"/.test(html)) {
  throw new Error('入口必须使用包内的外置经典脚本和样式');
}
if (/\b(?:eval|Function)\s*\(\s*["']return this|\bnew Function\s*\(|\beval\s*\(/.test(code)) {
  throw new Error('产物包含不受支持的动态代码执行');
}
if ((code.match(/data:audio\/mp4;base64,/g) ?? []).length !== 5) {
  throw new Error('小工具产物必须包含五首歌曲');
}
const allowed = new Set(['.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.woff', '.woff2', '.json']);
const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter(file => file.isFile());
let total = 0;
for (const file of files) {
  if (!allowed.has(extname(file.name)) || (file.name.endsWith('.html') && file.name !== 'index.html')) {
    throw new Error('包内文件类型不受支持：' + file.name);
  }
  total += statSync(join(file.parentPath, file.name)).size;
}
if (total > 10_000_000) throw new Error('解压后文件超过 10 MB：' + total);
console.log('解压后：' + total + ' 字节');
NODE

(cd "$bundle" && zip -Xq -r "$staging/njz-fly.zip" . -x '*/.DS_Store' '.DS_Store' '*/._*')
unzip -tq "$staging/njz-fly.zip"
bytes=$(wc -c < "$staging/njz-fly.zip")
(( bytes <= 10000000 )) || { echo 'ZIP 超过 10 MB' >&2; exit 1; }
mkdir -p "$(dirname "$output")"
mv "$staging/njz-fly.zip" "$output"
printf '小红书上传包：%s（%d 字节）\n' "$output" "$bytes"
