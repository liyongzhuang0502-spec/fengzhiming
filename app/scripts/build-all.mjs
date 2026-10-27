// 稳定构建：Taro 4 偶发在进程退出前未完成产物落盘，这里逐步校验并重试。
import { execSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'

const run = (cmd) => execSync(cmd, { stdio: 'inherit' })
const need = (files) => files.every((file) => existsSync(file))

const WEAPP_FILES = ['dist/weapp/app.json', 'dist/weapp/app.js', 'dist/weapp/app.wxss', 'dist/weapp/project.config.json']
const H5_FILES = ['dist/h5/index.html']

rmSync('dist', { recursive: true, force: true })

let ok = false
for (let attempt = 1; attempt <= 3 && !ok; attempt += 1) {
  run('taro build --type weapp')
  ok = need(WEAPP_FILES)
  if (!ok) console.log(`weapp 产物不完整，第 ${attempt} 次重试…`)
}
if (!ok) { console.error('weapp 构建失败：产物不完整'); process.exit(1) }

for (let attempt = 1; attempt <= 3 && !need(H5_FILES); attempt += 1) {
  run('taro build --type h5')
}
if (!need(H5_FILES)) { console.error('h5 构建失败：缺少 index.html'); process.exit(1) }

run('esbuild api/boot.ts --platform=node --bundle --format=esm --outdir=dist --banner:js="import { createRequire } from \'module\';const require = createRequire(import.meta.url);"')

if (!existsSync('dist/boot.js')) { console.error('服务端构建失败：缺少 dist/boot.js'); process.exit(1) }
console.log('构建完成：dist/weapp（小程序包）+ dist/h5（预览）+ dist/boot.js（服务）')
