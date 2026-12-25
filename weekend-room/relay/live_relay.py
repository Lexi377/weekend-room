#!/usr/bin/env python3
"""周末有约 · 手动、只读的小红书搜索中继。只出站轮询，不开放公网入站接口。"""
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import socket
import stat
import subprocess
from tempfile import TemporaryDirectory
import time
import unicodedata
from urllib import request, error
from urllib.parse import urlsplit

CONFIG = Path.home() / '.config/weekend-room'
SIDE = Path(os.environ.get('WEEKEND_XHS_DIR', CONFIG / 'xhs')).expanduser()
DEFAULT_SITE = ''
POLL_SECONDS = 4
QUERY = re.compile(r'上海[\u3400-\u9fff0-9A-Za-z ·]{1,58}')
UNSAFE = re.compile(
    r'https?|www|网址|链接|域名|二维码|验证码|私信|电话|手机|加群|联系方式|微信|薇信|加微|加我|vx|v信|wechat|'
    r'qq|whatsapp|tel:|mailto:|小红书号|微博号|抖音号|账号|密码|秘钥|密钥|token|cookie|登陆|登录|开户|'
    r'身份证|银行卡|家庭住址|门牌|住址|个人信息|@|[0-9]{7,}|[一二三四五六七八九零〇幺]{7,}', re.I)
ID = re.compile(r'[0-9a-fA-F]{24}')


class Stop(BaseException):
    pass


def stopped(*_):
    raise Stop()


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


# 永不跟随服务器重定向，不让代理接触站点授权头或本机 MCP 凭据。
HTTP = request.build_opener(request.ProxyHandler({}), NoRedirect())


def read_json(url, key, body, timeout, cap):
    incoming = request.Request(url, headers={'Authorization': 'Bearer ' + key,
        'User-Agent': 'ShanghaiWeekendRoom/1.0', 'Accept': 'application/json', 'Content-Type': 'application/json'},
        data=None if body is None else json.dumps(body, ensure_ascii=False).encode('utf8'))
    opener = HTTP if url.startswith('http://127.0.0.1:') else request.build_opener(NoRedirect())
    with opener.open(incoming, timeout=timeout) as response:
        raw = response.read(cap + 1)
    if len(raw) > cap:
        raise ValueError('oversize')
    if not raw:
        return {}
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError('format')
    return data


def site_url():
    site = os.environ.get('WEEKEND_SITE', DEFAULT_SITE).strip().rstrip('/')
    url = urlsplit(site)
    loopback = url.hostname in ('127.0.0.1', 'localhost', '::1')
    if (not url.hostname or url.username is not None or url.password is not None
            or url.path or url.query or url.fragment or any(c.isspace() for c in site)
            or not (url.scheme == 'https' or (loopback and url.scheme == 'http'))):
        raise ValueError('site')
    return site + '/api/bridge'


def read_key():
    value = os.environ.get('WEEKEND_BRIDGE', '').strip()
    if not value:
        fd = os.open(CONFIG / 'bridge.key', os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, 'r', encoding='ascii') as f:
            s = os.fstat(fd)
            if not stat.S_ISREG(s.st_mode) or s.st_uid != os.getuid() or stat.S_IMODE(s.st_mode) != 0o600:
                raise ValueError('key mode')
            value = f.read(1025).strip()
    if not re.fullmatch(r'[!-~]{1,1024}', value):
        raise ValueError('key format')
    return value


def sensitive(text):
    data = unicodedata.normalize('NFKC', text)
    data = ''.join(c for c in data if unicodedata.category(c) != 'Cf')
    return bool(UNSAFE.search(re.sub(r'[\s.。·（）()＋+_-]+', '', data)))


def safe_query(text):
    if not isinstance(text, str) or not QUERY.fullmatch(text) or sensitive(text):
        return ''
    value = ' '.join(text.split())
    return value if re.search(r'[\u3400-\u9fffa-zA-Z]', value[2:]) else ''


def public_items(feeds):
    items, seen = [], set()
    for feed in feeds if isinstance(feeds, list) else []:
        if not isinstance(feed, dict) or not isinstance(feed.get('noteCard'), dict):
            continue
        note = feed.get('id')
        title = feed['noteCard'].get('displayTitle')
        if not isinstance(note, str) or not ID.fullmatch(note) or not isinstance(title, str):
            continue
        note = note.lower()
        title = ' '.join(title.split())
        if not (1 <= len(title) <= 100) or note in seen or sensitive(title) or any(c in title for c in '<>'):
            continue
        seen.add(note)
        cover=feed['noteCard'].get('cover') or {}
        image=str(cover.get('urlDefault') or cover.get('url') or '').replace('http://','https://') if isinstance(cover,dict) else ''
        if not re.fullmatch(r'https://[A-Za-z0-9-]+\.xhscdn\.com/[^?#\s]{3,310}',image): image=''
        items.append({'title': title,'image':image,'url': 'https://www.xiaohongshu.com/explore/' + note})
        if len(items) == 20:
            break
    return items


@contextmanager
def local_service():
    # 使用独立的本地 MCP 和登录态临时副本，不修改原始文件。
    binary = Path(os.environ.get('WEEKEND_XHS_BIN', SIDE / 'xiaohongshu-mcp-darwin-arm64')).expanduser().resolve()
    original = SIDE / 'cookies.json'
    browser = next((Path.home() / 'Library/Caches/ms-playwright').glob(
        'chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell'), None)
    if os.environ.get('ROD_BROWSER_BIN'):
        browser = Path(os.environ['ROD_BROWSER_BIN']).expanduser().resolve()
    if not browser or not browser.is_file() or not binary.is_file() or not original.is_file():
        yield None
        return
    with TemporaryDirectory(prefix='weekend-live-') as temp:
        cookie = Path(temp) / 'cookies.json'
        shutil.copyfile(original, cookie)
        cookie.chmod(0o600)
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            address = '127.0.0.1:' + str(sock.getsockname()[1])
        private = secrets.token_hex(32)
        env = {k:os.environ[k] for k in ('HOME', 'TMPDIR', 'PATH', 'LANG', 'USER') if k in os.environ}
        env.update(AUTH_TOKEN=private, ROD_BROWSER_BIN=str(browser), COOKIES_PATH=str(cookie))
        proc = subprocess.Popen([str(binary), '-port', address, '-headless=true'], cwd=temp,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL,
            env=env, start_new_session=True)

        def invoke(query=None):
            if proc.poll() is not None:
                raise OSError()
            if query is None:
                path, payload = 'login/status', None
            else:
                path, payload = 'feeds/search', {'keyword':query, 'filters':{'sort_by':'综合'}}
            return read_json('http://' + address + '/api/v1/' + path, private, payload,
                             44 if query else 18, 3_000_000)

        try:
            time.sleep(.8)
            yield invoke
        finally:
            try:
                os.killpg(proc.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
            try:
                proc.wait(3)
            except subprocess.TimeoutExpired:
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                proc.wait(2)


def logged_in(call):
    try:
        status = call() if call else {}
        return bool(status.get('success') and (status.get('data') or {}).get('is_logged_in'))
    except Exception:
        return False


def search_xhs(query, context):
    if not context.get('logged_in'):
        return [], 'login'
    try:
        response = context['invoke'](query)
        if response.get('success') is not True:
            print('小红书搜索接口返回失败（未记录搜索内容）。', flush=True)
            if re.search('登录|登陆|login', str(response.get('message') or response.get('error') or ''), re.I):
                context['logged_in'] = False
                return [], 'login'
            return [], 'network'
        return public_items((response.get('data') or {}).get('feeds')), ''
    except error.HTTPError as exc:
        print('小红书搜索接口 HTTP ' + str(exc.code), flush=True)
        return [], 'rate' if exc.code == 429 else 'network'
    except Exception as exc:
        print('小红书检索失败：' + type(exc).__name__, flush=True)
        return [], 'network'


# 新来源只能经本机明确定义的处理器接入。任务不得指定请求地址、路径、文件或命令。
HANDLERS = {'xhs':search_xhs}


def complete(job, context):
    if not isinstance(job, dict):
        return None
    ident, secret, kind = (job.get(k) for k in ('id', 'secret', 'kind'))
    if not ((isinstance(ident, str) and 0 < len(ident) <= 200) or type(ident) is int):
        return None
    if not isinstance(secret, str) or not 0 < len(secret) <= 512 or kind not in HANDLERS:
        return None
    query = safe_query(job.get('query'))
    items, issue = HANDLERS[kind](query, context) if query else ([], 'invalid')
    return {'act':'complete', 'id':ident, 'secret':secret, 'kind':kind, 'items':items, 'error':issue}


def run(url, key):
    with local_service() as invoke:
        context = {'invoke':invoke, 'logged_in':logged_in(invoke)}
        print('小红书登录有效。等待房间发起搜索。' if context['logged_in'] else
              '本机小红书登录暂不可用。请重新登录后重启本工具。', flush=True)
        print('使用期间请保持窗口开启。按 Control+C 停止。', flush=True)
        offline = False
        while True:
            delay = POLL_SECONDS
            try:
                data = read_json(url, key, {'act':'poll', 'ready':True}, 8, 16384)
                if offline:
                    print('房间连接已恢复。', flush=True)
                    offline = False
                result = complete(data.get('job'), context)
                if result:
                    read_json(url, key, result, 8, 16384)
                    print('已完成一次检索，返回 %s 篇笔记。' % len(result['items'])
                          if not result['error'] else '本次检索未完成（%s），已通知房间。' % result['error'], flush=True)
                    delay = 2
            except error.HTTPError as e:
                if e.code in (401,403):
                    print('房间中继授权未通过，请检查本机设置。', flush=True)
                    return 2
                delay = 10
            except Exception:
                if not offline:
                    print('房间暂时无法连接，稍后再试。', flush=True)
                    offline = True
                delay = 10
            time.sleep(delay)


def main():
    os.umask(0o077)
    for sig in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
        signal.signal(sig, stopped)
    try:
        CONFIG.mkdir(mode=0o700, parents=True, exist_ok=True)
        fd = os.open(CONFIG / 'relay.lock', os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, 'r+') as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                print('已有实时搜索窗口正在运行。')
                return 1
            return run(site_url(), read_key())
    except (Stop, KeyboardInterrupt):
        print('已停止实时搜索。')
        return 0
    except Exception:
        print('无法启动。请检查中继配置、文件权限和本机小红书服务。')
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
