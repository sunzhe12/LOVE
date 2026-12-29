// Uses the isolated local workspace in a fresh browser context. No user photos or AI calls.
import assert from 'node:assert/strict'
import { setup } from './browser.mjs'

const withWebkit = process.argv.includes('--webkit')
const { page, close, errors } = await setup({ withWebkit })
const button = (root, name) => root.getByRole('button', { name, exact: true })
const tap = (root, name) => button(root, name).tap()
const album = (p) => tap(p.getByRole('navigation'), '相册')
const modal = (p) => p.getByRole('dialog')
const photo = (p, text) => p.locator('.grid').getByText(text, { exact: true })

async function searchAndSave(p) {
  const search = p.getByLabel('搜索相册')
  const sheet = modal(p)
  await album(p)
  for (const [query, caption] of [
    [' 今天 ', '海边的落日'],
    ['昨天', '周末的下午茶'],
    ['散步', '海边的落日'],
  ]) {
    await search.fill(query)
    assert.equal(await p.locator('.grid b').first().innerText(), caption)
  }
  await search.fill('不存在的场景')
  await tap(p, '没有找到照片，清空搜索')
  assert.equal(await search.inputValue(), '')
  await search.fill('海边')
  await tap(p, '添加照片')
  await sheet.locator('textarea').fill('Brunch & Tea')
  await tap(sheet, '关闭')
  assert.equal(await search.inputValue(), '海边', '取消上传要保留搜索')
  await tap(p, '添加照片')
  assert.equal(await sheet.locator('textarea').inputValue(), 'Brunch & Tea', '立即关闭仍应保留最新草稿')
  await tap(sheet, '试用样片')
  await sheet.getByRole('img', { name: '预览' }).waitFor()
  await sheet.getByLabel('小屋动作').selectOption('dance')
  const date = sheet.getByLabel('拍摄日期')
  const submit = button(sheet, '存入相册')
  for (const invalid of ['', '1899-12-31', '2999-01-01']) {
    await date.fill(invalid)
    await sheet.getByRole('alert').filter({ hasText: '拍摄日期' }).waitFor()
    assert.equal(await submit.isDisabled(), true)
  }
  await date.fill('2024-02-29')
  assert.equal(await sheet.getByRole('alert').count(), 0)
  assert.ok(await sheet.evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  await submit.tap()
  await sheet.waitFor({ state: 'hidden' })
  assert.equal(await search.inputValue(), '', '成功保存后旧筛选不应挡住新照片')
  for (const query of ['brunch', '2024-02', '跳舞']) {
    await search.fill(query)
    assert.equal(await photo(p, 'Brunch & Tea').count(), 1)
  }
  await search.fill('')
}

async function caption(p) {
  await photo(p, 'Brunch & Tea').tap()
  const sheet = modal(p)
  await tap(sheet, '帮我写照片文案')
  await tap(sheet, '用本地模板')
  const result = sheet.locator('textarea').nth(1)
  await result.fill('')
  await result.fill('修改过的文案')
  await tap(sheet, '照片文案')
  assert.equal(await result.inputValue(), '修改过的文案', '重复点击当前任务不能丢掉编辑结果')
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await tap(sheet, '复制')
  await p.locator('.toast').filter({ hasText: '长按' }).waitFor()
  assert.ok(await result.evaluate((el) => !el.selectionStart && el.selectionEnd === el.value.length))
  await result.fill('长'.repeat(501))
  await tap(sheet, '替换照片文案')
  await p.locator('.toast').filter({ hasText: '500 字' }).waitFor()
  await result.fill('旧窗口的文案')
  assert.ok(await sheet.evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  return result
}

// Open a second view of the same IndexedDB workspace, without clearing the first editor.
async function sibling(p, title) {
  const [other] = await Promise.all([
    p.waitForEvent('popup'),
    p.evaluate(() => {
      window.open(location.href, '_blank')
    }),
  ])
  other.setDefaultTimeout(6500)
  await other.locator('.banner').waitFor()
  await album(other)
  await photo(other, title).tap()
  return other
}
async function conflicts(p, result) {
  const other = await sibling(p, 'Brunch & Tea')
  await tap(modal(other), '编辑')
  await modal(other).locator('textarea').fill('新窗口的文案')
  await tap(modal(other), '存入相册')
  await photo(other, '新窗口的文案').waitFor()
  await other.close()
  await tap(modal(p), '替换照片文案')
  await p
    .locator('.toast')
    .filter({ hasText: /更新|变化/ })
    .waitFor()
  assert.equal(await result.inputValue(), '旧窗口的文案')
  await p.reload()
  await album(p)
  await photo(p, '新窗口的文案').waitFor()
  const tea = '周末的下午茶'
  await photo(p, tea).tap()
  await modal(p).getByTestId('echo-open').tap()
  await modal(p).getByTestId('echo-input').fill('旧窗口的回应')
  const editor = await sibling(p, tea)
  await modal(editor).getByTestId('echo-open').tap()
  await modal(editor).getByTestId('echo-input').fill('新窗口的回应')
  await modal(editor).getByTestId('echo-save').tap()
  await modal(editor).getByTestId('echo-text').filter({ hasText: '新窗口的回应' }).waitFor()
  await editor.close()
  await modal(p).getByTestId('echo-save').tap()
  await p
    .locator('.toast')
    .filter({ hasText: /更新|变化/ })
    .waitFor()
  assert.equal(await modal(p).getByTestId('echo-input').inputValue(), '旧窗口的回应')
  await p.reload()
  await album(p)
  await photo(p, tea).tap()
  await modal(p).getByTestId('echo-text').filter({ hasText: '新窗口的回应' }).waitFor()
}

async function sceneDraft() {
  const p = await page(320, 568, 1, withWebkit)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await tap(p, '小屋')
  await tap(p, '场景')
  await tap(modal(p), '商场')
  await tap(p, '添加一张商场的照片')
  await tap(modal(p), '试用样片')
  await modal(p).getByAltText('预览').waitFor()
  assert.equal(await modal(p).getByLabel('纪念物').inputValue(), 'bag')
  await modal(p).locator('textarea').fill('橱窗里的甜点')
  // Don't wait for the debounce timer or for the "saved" indicator.
  await tap(modal(p), '关闭')
  await modal(p).waitFor({ state: 'hidden' })
  await p.reload()
  await tap(p, '记录')
  await tap(modal(p), '拍照')
  assert.equal(await modal(p).getByLabel('纪念物').inputValue(), 'bag')
  assert.equal(await modal(p).locator('textarea').inputValue(), '橱窗里的甜点')
  await tap(modal(p), '保存并去小屋')
  await p.locator('.scene[data-place="mall"]').waitFor()
  await tap(p, '物品墙')
  await modal(p).getByTestId('item-bag').tap()
  await modal(p).getByAltText('橱窗里的甜点').waitFor()
  await p.close()
}
try {
  await sceneDraft()
  const p = await page(320, 620, 1, withWebkit)
  await searchAndSave(p)
  const result = await caption(p)
  await conflicts(p, result)
  assert.deepEqual(errors, [])
  console.log(
    (withWebkit ? 'webkit' : 'chromium') +
      ' 小屏相册筛选、即时草稿、日期边界、文案编辑及跨窗口冲突检查通过',
  )
} finally {
  await close()
}
