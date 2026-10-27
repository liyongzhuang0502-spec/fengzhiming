import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'

const app = new Hono()

app.get('/api/health', (c) => c.json({ ok: true, name: 'fengwuzhi-miniprogram' }))

// 预录讲解音频（内置 36 段温暖女声）与封面图
app.use('/audio/*', serveStatic({ root: './assets' }))
app.use('/images/*', serveStatic({ root: './assets' }))

// H5 预览（Taro H5 构建产物，hash 路由）
app.use('/*', serveStatic({ root: './dist/h5' }))
app.get('*', serveStatic({ root: './dist/h5', path: 'index.html' }))

const port = 3000
console.log(`fengwuzhi miniprogram preview server listening on http://localhost:${port}`)
serve({ fetch: app.fetch, port })
