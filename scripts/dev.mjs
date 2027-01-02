#!/usr/bin/env node
/**
 * LegalArg-Annotator 本地一键开发入口（零依赖）：
 *   pnpm dev              启动 MySQL 容器（等待 healthy）+ 后端 + 前端，日志前缀 [api]/[web]
 *   pnpm dev --skip-db    跳过 docker compose，使用 .env 指向的已有数据库
 *
 * 按 Ctrl+C 会同时停止后端与前端；MySQL 容器保持运行（docker compose stop 可停止）。
 * 端口 8080 / 5173 若已有进程监听则跳过对应启动，便于复用已开的服务。
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const backendDir = path.join(root, 'backend')
const frontendDir = path.join(root, 'frontend')
const skipDb = process.argv.includes('--skip-db')
const isWindows = process.platform === 'win32'
const children = new Map()
let stopping = false

function log(message) {
  process.stdout.write(`[dev] ${message}\n`)
}

function prefixStream(stream, label, target) {
  if (!stream) return
  const reader = readline.createInterface({ input: stream, crlfDelay: Infinity })
  reader.on('line', (line) => target.write(`[${label}] ${line}\n`))
}

function spawnCommand(label, command, cwd) {
  const child = isWindows
    ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', command], {
        cwd,
        env: process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
    : spawn('sh', ['-c', command], { cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] })
  children.set(label, child)
  prefixStream(child.stdout, label, process.stdout)
  prefixStream(child.stderr, label, process.stderr)
  child.on('error', (error) => {
    console.error(`[dev] 启动 ${label} 失败：${error.message}`)
  })
  child.on('exit', (code, signal) => {
    children.delete(label)
    if (!stopping) {
      log(`${label} 已退出（${code ?? signal ?? 'unknown'}）；如需停止全部请按 Ctrl+C。`)
    }
  })
  return child
}

function killTree(child) {
  if (!child || !child.pid) return
  if (isWindows) {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    try {
      child.kill('SIGTERM')
    } catch {
      // ignore
    }
  }
}

function stopAll(signal) {
  if (stopping) return
  stopping = true
  log(`收到 ${signal}，正在停止后端/前端…（MySQL 容器保持运行；需要时执行 docker compose stop）`)
  for (const child of children.values()) killTree(child)
  children.clear()
  setTimeout(() => process.exit(0), 500)
}

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host })
    const finish = (value) => {
      socket.destroy()
      resolve(value)
    }
    socket.setTimeout(400)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForMysqlHealthy() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const result = spawnSync(
      'docker',
      ['inspect', '--format', '{{.State.Health.Status}}', 'legalarg-mysql'],
      { cwd: root, encoding: 'utf8' },
    )
    if (result.status === 0 && String(result.stdout).trim() === 'healthy') return true
    await sleep(1000)
  }
  return false
}

async function waitForBackend() {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (stopping) return false
    try {
      const response = await fetch('http://127.0.0.1:8080/api/health')
      if (response.ok) return true
    } catch {
      // backend 尚未就绪
    }
    await sleep(1000)
  }
  return false
}

function runInherit(command, args, cwd) {
  return spawnSync(command, args, { cwd, stdio: 'inherit', env: process.env })
}

async function main() {
  process.on('SIGINT', () => stopAll('SIGINT'))
  process.on('SIGTERM', () => stopAll('SIGTERM'))
  if (isWindows) process.on('SIGBREAK', () => stopAll('SIGBREAK'))

  const envPath = path.join(root, '.env')
  if (!existsSync(envPath)) {
    console.error('[dev] 未找到仓库根目录 .env；请先执行 Copy-Item .env.example .env 并填写必填变量。')
    process.exit(1)
  }
  const envText = readFileSync(envPath, 'utf8')
  if (!/^\s*VITE_AUTH_ADAPTER\s*=\s*api\s*$/m.test(envText)) {
    log('警告：.env 未设置 VITE_AUTH_ADAPTER=api，前端将使用 mock 认证，真实后端接口可能无法使用。')
  }
  if (!existsSync(backendDir) || !existsSync(frontendDir)) {
    console.error('[dev] 未找到 backend/ 或 frontend/ 目录，请从仓库根目录运行。')
    process.exit(1)
  }

  if (skipDb) {
    log('已指定 --skip-db，跳过 docker compose up -d，直接使用 .env 中配置的数据库。')
  } else {
    log('启动 MySQL 容器（docker compose up -d）…')
    const up = runInherit('docker', ['compose', 'up', '-d'], root)
    if (up.error || up.status !== 0) {
      console.error(
        '[dev] docker compose up -d 失败；请确认 Docker Desktop 已启动，或使用 pnpm dev --skip-db 指向已有数据库。',
      )
      process.exit(1)
    }
    log('等待 MySQL 容器进入 healthy 状态…')
    if (await waitForMysqlHealthy()) {
      log('MySQL 已就绪（127.0.0.1:3307）。')
    } else {
      log('警告：60 秒内未检测到 legalarg-mysql healthy，继续启动后端；可另行检查 docker compose ps。')
    }
  }

  if (await isPortOpen(8080)) {
    log('端口 8080 已有进程监听，跳过启动后端（复用已有后端）。')
  } else {
    log('启动后端（mvn spring-boot:run，日志前缀 [api]）…')
    spawnCommand('api', 'mvn spring-boot:run', backendDir)
  }

  if (await isPortOpen(5173)) {
    log('端口 5173 已有进程监听，跳过启动前端（复用已有前端）。')
  } else {
    if (!existsSync(path.join(frontendDir, 'node_modules'))) {
      log('frontend/node_modules 不存在，先执行 pnpm install…')
      const install = isWindows
        ? runInherit(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'pnpm install'], frontendDir)
        : runInherit('pnpm', ['install'], frontendDir)
      if (install.error || install.status !== 0) {
        console.error('[dev] 前端依赖安装失败，请进入 frontend 手动执行 pnpm install。')
        process.exit(1)
      }
    }
    log('启动前端（pnpm dev，日志前缀 [web]）…')
    spawnCommand('web', 'pnpm dev', frontendDir)
  }

  log('服务启动中… 前端地址：http://localhost:5173')
  const backendReady = await waitForBackend()
  if (stopping) return
  if (backendReady) {
    log('后端就绪：http://localhost:8080/api/health')
  } else {
    log('后端 120 秒内未就绪，请查看 [api] 日志；前端仍可访问 http://localhost:5173。')
  }
  log('按 Ctrl+C 同时停止后端/前端；MySQL 容器保持运行（docker compose stop 可停止）。')
}

main().catch((error) => {
  console.error('[dev] 启动失败：', error)
  process.exit(1)
})
