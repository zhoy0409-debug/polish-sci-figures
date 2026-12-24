"""Run linked-chart browser regression against the real loopback renderer."""
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import threading

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT/'skills/polish-sci-figures/scripts'), str(ROOT/'desktop')]


def run():
    from build_starter import build
    from studio_server import Handler, LoopbackHTTPServer
    with tempfile.TemporaryDirectory() as tmp, LoopbackHTTPServer(('127.0.0.1', 0), Handler) as server:
        server.page = build(Path(tmp)/'starter.html')
        server.address = f'127.0.0.1:{server.server_port}'
        server.token = secrets.token_urlsafe(32)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            subprocess.run(['node', str(ROOT/'scripts/test_studio_data_links_browser.cjs'),
                            f'http://{server.address}/', *sys.argv[1:]],
                           check=True, cwd=ROOT, timeout=210)
        finally:
            server.shutdown()
            thread.join(5)


if __name__ == '__main__':
    run()
