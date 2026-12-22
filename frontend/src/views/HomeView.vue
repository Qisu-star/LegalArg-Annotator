<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getHealth } from '@/api/client'

type HealthState = 'loading' | 'ok' | 'error'
type HealthPayload = Awaited<ReturnType<typeof getHealth>>

const healthState = ref<HealthState>('loading')
const health = ref<HealthPayload | null>(null)
const healthError = ref('')

async function checkHealth() {
  healthState.value = 'loading'
  healthError.value = ''
  try {
    health.value = await getHealth()
    healthState.value = 'ok'
  } catch (error) {
    healthState.value = 'error'
    healthError.value = error instanceof Error ? error.message : '健康检查请求失败'
  }
}

onMounted(checkHealth)
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="topbar-inner">
        <a class="brand" href="/" aria-label="LegalArg-Annotator 首页">
          <span class="brand-seal" aria-hidden="true">法</span>
          <span class="brand-word">
            <span class="brand-name">LegalArg<span class="brand-dot">·</span>Annotator</span>
            <span class="brand-tag">法律论证标注与教学支持</span>
          </span>
        </a>
        <div class="topbar-meta">
          <span class="meta-kicker">工程基线</span>
          <span class="version-pill">v0.1</span>
        </div>
      </div>
    </header>

    <main class="landing">
      <section class="hero" aria-labelledby="hero-title">
        <div class="hero-copy">
          <p class="eyebrow">LEGAL ARGUMENT ANNOTATION</p>
          <h1 id="hero-title">
            把裁判理由，<br />
            <em>标注成可以被检验的论证。</em>
          </h1>
          <p class="lede">
            从切割、要素到关系，从差异对齐到拼装裁定。LegalArg-Annotator
            把法律论证的标注过程变成一条可追溯、可复核、可教学的工作流。
          </p>
          <div class="actions">
            <button type="button" class="primary-action" data-testid="check-health" @click="checkHealth">
              检查系统连接
            </button>
            <a class="text-action" href="#baseline">查看工程基线 <span aria-hidden="true">↓</span></a>
          </div>

          <div class="health-line" role="status" aria-live="polite">
            <span class="status-dot" :class="`is-${healthState}`" aria-hidden="true"></span>
            <span v-if="healthState === 'loading'" data-testid="health-state">正在检查后端连接…</span>
            <span v-else-if="healthState === 'ok'" data-testid="health-state">
              服务正常 · <span class="mono">{{ health?.service }}</span>
            </span>
            <span v-else data-testid="health-state">无法连接后端：{{ healthError }}</span>
            <button
              v-if="healthState === 'error'"
              type="button"
              class="inline-retry"
              data-testid="retry-health"
              @click="checkHealth"
            >
              重试
            </button>
          </div>
        </div>

        <div class="paper-preview" aria-hidden="true">
          <div class="paper-head">
            <div>
              <span class="paper-label">标注预览</span>
              <h2>裁判理由 · 节选</h2>
            </div>
            <span class="paper-ref">示例文书 / 01</span>
          </div>
          <div class="paper-rule"></div>
          <div class="paper-body">
            <p class="doc-meta">民事判决书（合成示例） · 本院认为部分</p>
            <p>
              <span class="mark mark-claim">出租人应当按照约定交付租赁物<sup>1</sup></span>，
              <span class="mark mark-ground">承租人未按约支付租金，经催告后在合理期限内仍不支付的，出租人可以解除合同<sup>2</sup></span>。
              <span class="mark mark-link">本案中，承租人已连续三期未支付租金，出租人亦已书面催告<sup>3</sup></span>，故出租人主张解除租赁合同的请求，具有事实与法律依据。
            </p>
            <p class="paper-foot">切割 3 段 · 要素 2 组 · 关系待标注</p>
          </div>
          <div class="paper-notes">
            <span><b>01</b> 主张 · 请求权基础</span>
            <span><b>02</b> 依据 · 规范命题</span>
            <span><b>03</b> 事实 · 涵摄前提</span>
          </div>
        </div>
      </section>

      <section id="baseline" class="baseline" aria-labelledby="baseline-title">
        <div class="section-heading">
          <p class="eyebrow">FOUNDATION / v0.1</p>
          <h2 id="baseline-title">工程基线</h2>
          <p>先把地基铺平，再按 Spec 逐项交付。</p>
        </div>

        <div class="baseline-grid">
          <article class="baseline-card">
            <div class="card-topline"><span class="card-index">01</span><span class="card-tag">Backend</span></div>
            <h3>服务端骨架</h3>
            <p>Spring Boot 3 · Java 17 · Flyway · MySQL。健康检查已接通，业务表随 Spec 演进。</p>
            <div class="card-status">
              <span class="status-dot" :class="`is-${healthState}`" aria-hidden="true"></span>
              <span v-if="healthState === 'ok'">API 已连接</span>
              <span v-else-if="healthState === 'loading'">检查中…</span>
              <span v-else>后端未启动</span>
            </div>
          </article>

          <article class="baseline-card">
            <div class="card-topline"><span class="card-index">02</span><span class="card-tag">Frontend</span></div>
            <h3>前端工作台</h3>
            <p>Vue 3 · TypeScript · Vite · Pinia · Element Plus。以信息密度与可读性为先的中文界面。</p>
            <div class="card-status is-muted">设计基线已经就绪</div>
          </article>

          <article class="baseline-card">
            <div class="card-topline"><span class="card-index">03</span><span class="card-tag">Design</span></div>
            <h3>墨蓝案卷</h3>
            <p>暖白纸张、墨蓝主色与朱砂批注。设计语言来自 OpenDesign 的 UI 基线，服务于长时阅读与精确标注。</p>
            <div class="card-status is-muted">Notion 暖中性 · 案卷注记</div>
          </article>
        </div>

        <div class="next-note">
          <span class="note-label">下一步</span>
          <p>
            按 <span class="mono">specs/README.md</span> 的迭代顺序确认第一批 Spec，随后进入平台基础
            （001–003）与任务/切割闭环（004–007）的开发。
          </p>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <span>LegalArg-Annotator · 软件工程 II 课程项目</span>
      <span>先读 Spec，再写测试，再写实现。</span>
    </footer>
  </div>
</template>
