// 无第三方依赖的最小浏览器驱动：直接用调试协议控制本机 Chrome。
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.md': 'text/plain' };
export async function serve(root) {
  const server = createServer(async (q, s) => {
    const path = normalize(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html');
    try { const data = await readFile(join(root, path)); s.writeHead(200, { 'content-type': `${MIME[extname(path)] || 'application/octet-stream'}; charset=utf-8`, 'cache-control': 'no-store' }); s.end(data); } catch { s.writeHead(404); s.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

// 被信号终止时也要走退出流程，否则会留下没人管的 Chrome。
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, () => process.exit(130));

/** 页面里读写存档的小工具：__run 读当前有效的航程，__put 直接放进一份局面，__disk 是全部存档键的原文。 */
const DISK = `(() => { const KEYS = ['fengji.helm', 'fengji.slot.a', 'fengji.slot.b', 'fengji.run'], ls = () => localStorage;
  window.__run = () => { const p = JSON.parse(ls().getItem('fengji.helm') || 'null'), t = p?.slot ? ls().getItem('fengji.slot.' + p.slot) : p ? null : ls().getItem('fengji.run'); return t ? JSON.parse(t).run : null; };
  window.__put = run => { for (const k of KEYS) ls().removeItem(k); ls().setItem('fengji.slot.a', JSON.stringify({ v: run.v, runId: run.runId, seq: 1, rev: run.rev, done: !!run.result, meta: {}, run })); ls().setItem('fengji.helm', JSON.stringify({ slot: 'a', runId: run.runId, seq: 1, done: !!run.result, by: 'test' })); };
  window.__disk = () => JSON.stringify(KEYS.map(k => ls().getItem(k))); })();`;

/** 浏览器启动时就断开外网，只留本机地址：全部回归都在离线条件下进行。机器繁忙、线程配额用尽时 Chrome 会启动失败，隔一会儿再试。 */
export async function launch(tries = 5) {
  for (;;) {
    try { return await start(); } catch (e) {
      if (!--tries) throw e;
      await new Promise(r => setTimeout(r, 5000));
    }
  }
}

async function start() {
  const dir = await mkdtemp(join(tmpdir(), 'fengji-'));
  const proc = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=0', '--no-first-run', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--force-device-scale-factor=1', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  process.on('exit', () => proc.kill());
  const ws = await new Promise((ok, no) => {
    let text = '';
    proc.stderr.on('data', d => { text += d; const m = /ws:\/\/\S+/.exec(text); if (m) ok(m[0]); });
    proc.on('exit', () => no(new Error(`浏览器启动失败：${text}`)));
    proc.on('error', no);
  });
  const sock = new WebSocket(ws);
  await new Promise((ok, no) => { sock.onopen = ok; sock.onerror = no; });
  let n = 0;
  const waiting = new Map(), handlers = [];
  sock.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); } else handlers.forEach(h => h(m));
  };
  // 虚拟机被快照暂停后，Chrome 偶尔整个卡住、不再答复。给每条命令一个期限，宁可报错重来，也不无限等下去。
  // 按秒计数而不是设一个长定时，这样暂停期间跳走的墙钟不会被算成超时。
  /** 命令超时后再问一次页面脚本，分清是游戏死循环还是浏览器自己卡住。 */
  const probe = sessionId => new Promise(ok => {
    const id = ++n, late = setTimeout(() => { waiting.delete(id); ok(false); }, 5000), done = v => { clearTimeout(late); ok(v); };
    waiting.set(id, { ok: () => done(true), no: () => done(false) });
    sock.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: '1' }, sessionId }));
  });
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    const id = ++n; let left = 60;
    const late = setInterval(() => { if (--left) return; clearInterval(late); waiting.delete(id); probe(sessionId).then(live => no(new Error(`浏览器没有答复：${method}（${live ? '页面脚本仍能运行，是浏览器的输入或绘制卡住' : '页面脚本也没有答复'}）`))); }, 1000);
    waiting.set(id, { ok: v => { clearInterval(late); ok(v); }, no: e => { clearInterval(late); no(e); } });
    sock.send(JSON.stringify({ id, method, params, sessionId }));
  });
  /** 新开一个标签页，与其他标签页共用本地存储。 */
  const open = async () => {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const cmd = (m, p) => send(m, p, sessionId);
    const page = { errors: [], requests: [], cmd };
    handlers.push(m => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') page.errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') page.errors.push(m.params.args.map(a => a.value).join(' '));
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') page.errors.push(m.params.entry.text);
      if (m.method === 'Tracing.tracingComplete') page.onTrace?.(m.params);
      if (m.method === 'Network.requestWillBeSent') page.requests.push(m.params.request.url);
    });
    for (const d of ['Page', 'Runtime', 'Log', 'Network']) await cmd(`${d}.enable`);
    await cmd('Page.addScriptToEvaluateOnNewDocument', { source: DISK });
    page.sleep = ms => new Promise(r => setTimeout(r, ms));
    page.eval = async expr => {
      const r = await cmd('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    page.goto = async url => { await cmd('Page.navigate', { url }); await page.wait('document.querySelector("#app .screen")'); };
    page.reload = async () => { await page.eval('window.__old = 1'); await cmd('Page.reload'); await page.wait('!window.__old && document.querySelector("#app .screen")'); };
    page.wait = async (expr, ms = 30000) => {
      // 虚拟机被快照暂停时墙钟会突然跳走，所以还要求真的轮询过足够多次，才算超时。
      const end = Date.now() + ms;
      for (let n = 0; ; n++) {
        try { if (await page.eval(`!!(${expr})`)) return; } catch { /* 页面切换中 */ }
        if (Date.now() > end && n > ms / 100) throw new Error(`等待超时：${expr}`);
        await page.sleep(25);
      }
    };
    page.size = async (width, height, touch = false) => {
      page.touch = touch;
      await cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch });
      await cmd('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: 1 });
    };
    /** 用真实坐标点按；目标被遮住或不可用时报错。 */
    page.click = async sel => {
      let p, last = '';
      // 发牌、转场期间元素还在移动，像真人一样稍等再点。
      for (let i = 0; i < 40; i++) {
        p = await page.eval(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return { e: '找不到' }; if (el.matches('.hand .card') && document.querySelector('.hand .deal')) return { e: '仍在发牌' }; const b = el.getBoundingClientRect(); if (b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight) el.scrollIntoView({ block: 'nearest', inline: el.matches('.hand .card') ? 'start' : 'nearest', behavior: 'instant' }); if (el.disabled) return { e: '已禁用' };
        const r = el.getBoundingClientRect(); for (const [fx, fy] of [[.5, .5], [.2, .5], [.12, .3], [.5, .2], [.8, .5]]) { const x = r.left + r.width * fx, y = r.top + r.height * fy, hit = document.elementFromPoint(x, y); if (hit && el.contains(hit)) return { x, y }; } return { e: '被遮住' }; })()`);
        const now = JSON.stringify(p);
        if (!p.e && now === last) break;
        last = now;
        await page.sleep(page.touch ? 90 : 40);
      }
      if (p.e) throw new Error(`${sel} ${p.e}`);
      if (page.touch) {
        await cmd('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] });
        await cmd('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 });
    };
    page.front = () => cmd('Page.bringToFront');
    page.shot = async () => Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).data, 'base64');
    return page;
  };
  const page = await open();
  // 先真的跳转一次，确认渲染进程是活的；不行就换一个浏览器重来。
  const alive = await Promise.race([page.cmd('Page.navigate', { url: 'data:text/html,ok' }).then(() => page.eval('document.readyState')).then(() => true, () => false), new Promise(r => setTimeout(r, 15000, false))]);
  if (!alive) { sock.close(); proc.kill('SIGKILL'); throw new Error('浏览器启动后没有反应'); }
  page.open = open;
  page.close = async () => { sock.close(); const gone = new Promise(r => (proc.exitCode !== null || proc.signalCode ? r() : proc.on('exit', r))), hard = setTimeout(() => proc.kill('SIGKILL'), 5000); proc.kill(); await gone; clearTimeout(hard); await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {}); };
  return page;
}
