import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isKdeWayland } from '../lib/kwin.js'
import { keySequences } from '../lib/ydotool.js'
import { dependenciesFor, dependencyById, isKdeWaylandEnv, DEPENDENCIES, KDE_WAYLAND_DEPENDENCIES } from '../lib/dependencies.js'

const KDE_WL = { XDG_SESSION_TYPE: 'wayland', WAYLAND_DISPLAY: 'wayland-0', XDG_CURRENT_DESKTOP: 'KDE' }

test('isKdeWayland 只在 KDE + Wayland 会话为真', () => {
  assert.equal(isKdeWayland(KDE_WL), true)
  assert.equal(isKdeWayland({ ...KDE_WL, XDG_CURRENT_DESKTOP: 'GNOME' }), false)
  assert.equal(isKdeWayland({ XDG_SESSION_TYPE: 'x11', XDG_CURRENT_DESKTOP: 'KDE' }), false)
  assert.equal(isKdeWayland({ ...KDE_WL, DSH_LINUX_FORCE_X11: '1' }), false)
  // dependencies.js 里的纯函数版本必须与之一致
  for (const env of [KDE_WL, { XDG_SESSION_TYPE: 'x11' }, { ...KDE_WL, DSH_LINUX_FORCE_X11: '1' }]) {
    assert.equal(isKdeWaylandEnv(env), isKdeWayland(env))
  }
})

test('keySequences 把 xdotool 风格组合键翻成 Linux 键码序列', () => {
  assert.deepEqual(keySequences('ctrl+s'), [['29:1', '31:1', '31:0', '29:0']])
  assert.deepEqual(keySequences('Return'), [['28:1', '28:0']])
  assert.deepEqual(keySequences('alt+F4'), [['56:1', '62:1', '62:0', '56:0']])
  assert.deepEqual(keySequences('ctrl+shift+t'), [['29:1', '42:1', '20:1', '20:0', '42:0', '29:0']])
  assert.deepEqual(keySequences('super'), [['125:1', '125:0']])
  assert.deepEqual(keySequences('Home shift+End'), [['102:1', '102:0'], ['42:1', '107:1', '107:0', '42:0']])
  assert.deepEqual(keySequences('ctrl+1'), [['29:1', '2:1', '2:0', '29:0']])
  assert.throws(() => keySequences('ctrl+nosuchkey'), /不认识的按键名/)
})

test('dependenciesFor 按会话选择依赖清单', () => {
  assert.equal(dependenciesFor(KDE_WL), KDE_WAYLAND_DEPENDENCIES)
  assert.equal(dependenciesFor({ XDG_SESSION_TYPE: 'x11' }), DEPENDENCIES)
  const ids = KDE_WAYLAND_DEPENDENCIES.map(entry => entry.id)
  for (const id of ['spectacle', 'qdbus6', 'ydotool']) assert.ok(ids.includes(id), id)
  for (const id of ['xdotool', 'wmctrl', 'scrot']) assert.ok(!ids.includes(id), id)
  // 安装器只认目录 id：Wayland 清单里的条目也要能查到
  assert.equal(dependencyById('ydotool')?.packages[0], 'ydotool')
  assert.equal(dependencyById('xdotool')?.packages[0], 'xdotool')
})

test('提速 / 让路相关配置的默认值与覆盖', async () => {
  const { resolveSettings, SETTINGS_KEYS } = await import('../lib/settings.js')
  const env = { HOME: '/nonexistent-home', DSH_LINUX_CONFIG: '/nonexistent/cfg.json' }
  const d = resolveSettings({}, env)
  assert.equal(d.screenshotMaxWidth, 1600)
  assert.equal(d.autoScreenshot, true)
  assert.equal(d.yieldToUser, true)
  assert.equal(d.restorePointer, true)
  const o = resolveSettings({}, { ...env, DSH_LINUX_SCREENSHOT_MAX_WIDTH: '0', DSH_LINUX_AUTO_SCREENSHOT: 'off', DSH_LINUX_YIELD_TO_USER: '0', DSH_LINUX_RESTORE_POINTER: 'false' })
  assert.equal(o.screenshotMaxWidth, 0)
  assert.equal(o.autoScreenshot, false)
  assert.equal(o.yieldToUser, false)
  assert.equal(o.restorePointer, false)
  for (const key of ['screenshotMaxWidth', 'autoScreenshot', 'yieldToUser', 'restorePointer']) assert.ok(SETTINGS_KEYS.includes(key), key)
})

test('写操作工具会附带动作后截图的输出字段', async () => {
  const { createTools } = await import('../lib/tools.js')
  const tools = createTools({ get: () => null, tools: {} }, {})
  for (const name of ['linux_click', 'linux_type', 'linux_key', 'linux_scroll', 'linux_drag']) {
    const tool = tools.find(t => t.name === name)
    assert.ok(tool.output.schema.properties.after_screenshot, name)
  }
  // 只读工具不受影响
  assert.ok(!tools.find(t => t.name === 'linux_windows').output.schema.properties.after_screenshot)
})
