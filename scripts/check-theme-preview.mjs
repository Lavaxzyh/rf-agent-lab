import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const [url, executablePath, playwrightEntry] = process.argv.slice(2)
const { chromium } = await import(pathToFileURL(playwrightEntry).href)
mkdirSync('.local-preview/themes', { recursive: true })
const browser = await chromium.launch({ executablePath, headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
const page = await context.newPage(), errors = []
page.on('pageerror', (error) => errors.push(error.message))
const settle = () => page.evaluate(async () => { for (let i = 0; i < 15; i++) await new Promise(requestAnimationFrame) })
const theme = () => page.locator('html').getAttribute('data-theme')
async function choose(next) {
  if (await theme() !== next) await page.getByRole('button', { name: next === 'light' ? '切换到浅色主题' : '切换到深色主题', exact: true }).click()
  await settle()
  assert.equal(await theme(), next)
}
function contrast(a, b) {
  const lum = (s) => {
    const rgb = s.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => v / 255).map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
    return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722
  }
  const x = lum(a), y = lum(b)
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05)
}
try {
  await page.goto(`${url}/#hero`)
  await page.getByRole('button', { name: '切换到深色主题' }).waitFor()
  assert.equal(await theme(), 'light', 'Default to light without a saved choice')
  for (const current of ['dark', 'light']) {
    await choose(current)
    for (const id of ['hero', 'mcp', 'cases', 'skills', 'demos', 'docs']) {
      await page.goto(`${url}/#${id}`)
      await page.locator(`#${id}.panel-active`).waitFor()
      if (id === 'cases') await page.locator('.case-feature').first().waitFor()
      if (id === 'docs') await page.locator('.docs-project-card').waitFor()
      if (id === 'demos') {
        await page.locator('.array-three-stage canvas').waitFor()
        assert.equal(await page.locator('.array-three-stage').getAttribute('data-beam-palette'), current === 'light' ? 'teal' : 'original')
        const rows = await page.locator('.demo-readout-row').evaluateAll((items) => items.map((item) => {
          const row = item.getBoundingClientRect(), label = item.querySelector('span').getBoundingClientRect(), value = item.querySelector('strong').getBoundingClientRect()
          return { center: row.left + row.width / 2, gap: value.left - label.right, labelY: label.top + label.height / 2, valueY: value.top + value.height / 2 }
        }))
        assert.equal(rows.length, 2)
        assert(Math.abs(rows[0].center - rows[1].center) < .5, 'Readout rows share a vertical center axis')
        for (const row of rows) {
          assert(Math.abs(row.gap - 8) < .5, 'Compact 8px label/value gaps')
          assert(Math.abs(row.labelY - row.valueY) < .5, 'Vertically centered labels and values')
        }
      }
      await settle()
      assert.equal(await theme(), current)
      assert(await page.locator(`#${id}`).evaluate((el) => el.scrollWidth <= el.clientWidth), `${id} overflow`)
      await page.screenshot({ path: `.local-preview/themes/${current}-${id}.png` })
    }
    for (const [slug, host] of [['qr-grid-patch', '.antenna-stage'], ['blc-baseline', '.blc-stage']]) {
      await page.goto(`${url}/#/cases/${slug}`)
      await page.locator(`${host} canvas`).waitFor()
      await page.locator(host).scrollIntoViewIfNeeded()
      await settle()
      await page.screenshot({ path: `.local-preview/themes/${current}-${slug}.png` })
      const unchanged = await page.locator(`${host} canvas`).evaluate((canvas) => { window.themeTestCanvas = canvas; return !!canvas })
      assert(unchanged)
      const resetButtons = slug === 'qr-grid-patch' ? '重置结构与视角 ↺' : '重置视角与显示 ↺'
      await page.getByRole('button', { name: '俯视', exact: true }).click()
      const controls = slug === 'qr-grid-patch' ? '.layer-toggles input' : '.blc-toggles input'
      await page.locator(controls).first().uncheck()
      await choose(current === 'dark' ? 'light' : 'dark')
      assert(await page.locator(`${host} canvas`).evaluate((canvas) => window.themeTestCanvas === canvas), 'Theme switching must not remount Three.js')
      assert.equal(await page.locator(controls).first().isChecked(), false, 'Keep layer selections')
      await choose(current)
      await page.getByRole('button', { name: resetButtons, exact: true }).click()
      if (slug === 'qr-grid-patch') {
        await page.locator('.chart-card').scrollIntoViewIfNeeded()
        await page.screenshot({ path: `.local-preview/themes/${current}-s11.png` })
      }
    }
    await page.goto(`${url}/#/docs/pyaedt-postprocessing?file=post_helpers.py`)
    await page.locator('.docs-code').waitFor()
    await settle()
    await page.screenshot({ path: `.local-preview/themes/${current}-docs-code.png` })
  }
  await page.goto(`${url}/#demos`)
  await page.locator('.array-three-stage canvas').waitFor()
  await page.locator('.range-control input').first().fill('12')
  await page.locator('.array-three-stage canvas').evaluate((canvas) => { window.themeTestCanvas = canvas })
  await choose('dark'); await choose('light')
  assert.equal(await page.locator('.range-control input').first().inputValue(), '12')
  assert(await page.locator('.array-three-stage canvas').evaluate((canvas) => canvas === window.themeTestCanvas))
  await page.reload()
  await page.getByRole('button', { name: '切换到深色主题' }).waitFor()
  assert.equal(await theme(), 'light', 'Remember saved choice after refresh')
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#f4f8fa')
  const peer = await context.newPage()
  await peer.goto(`${url}/#cases`)
  await peer.getByRole('button', { name: '切换到深色主题' }).click()
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  await peer.close()
  for (const current of ['light', 'dark']) {
    await choose(current)
    const colors = await page.evaluate(() => {
      const el = document.createElement('div'); document.body.append(el)
      const resolved = (variable) => { el.style.color = `var(${variable})`; return getComputedStyle(el).color }
      const result = Object.fromEntries(['--text', '--muted', '--soft', '--accent', '--surface', '--bg', '--curve-measurement', '--curve-hfss', '--curve-cst', '--curve-feko'].map((key) => [key, resolved(key)]))
      el.remove(); return result
    })
    for (const key of ['--text', '--muted', '--soft', '--accent']) for (const background of ['--bg', '--surface']) assert(contrast(colors[key], colors[background]) >= 4.5, `${current} ${key} contrast against ${background}`)
    for (const key of ['--curve-measurement', '--curve-hfss', '--curve-cst', '--curve-feko']) assert(contrast(colors[key], colors['--surface']) >= 3, `${current} ${key} contrast`)
    for (const width of [1440, 834, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      for (const id of ['hero', 'mcp', 'cases', 'skills', 'demos', 'docs']) {
        await page.goto(`${url}/#${id}`)
        await page.locator(`#${id}.panel-active`).waitFor()
        await settle()
        const button = await page.locator('.theme-toggle').boundingBox()
        assert(button.x >= 0 && button.x + button.width <= width, 'Visible theme toggle on narrow screens')
        assert(await page.locator('.topbar').evaluate((el) => el.scrollWidth <= el.clientWidth), `Header overflow ${width}`)
        assert(await page.locator(`#${id}`).evaluate((el) => el.scrollWidth <= el.clientWidth), `${id} overflow ${width}`)
      }
      await page.screenshot({ path: `.local-preview/themes/${current}-mobile-${width}.png` })
    }
  }
  const blocked = await browser.newContext()
  await blocked.addInitScript(() => { for (const name of ['getItem', 'setItem']) Storage.prototype[name] = () => { throw new DOMException('Blocked', 'SecurityError') } })
  const blockedPage = await blocked.newPage()
  await blockedPage.goto(`${url}/#hero`)
  assert.equal(await blockedPage.locator('html').getAttribute('data-theme'), 'light')
  await blockedPage.getByRole('button', { name: '切换到深色主题' }).click()
  await blockedPage.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  await blocked.close()
  assert.deepEqual(errors, [])
  console.log('PASS: light/dark palettes, six panels, QR/BLC models, S11/code, persistent choice, cross-tab sync, retained model state, blocked storage, contrast, four viewport sizes.')
} finally { await browser.close() }
