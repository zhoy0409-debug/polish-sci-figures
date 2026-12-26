"""Browser test for native-style table input, source navigation and workbook updates."""
import base64
import io
import secrets
import subprocess
import tempfile
import threading
from pathlib import Path

from openpyxl import Workbook
from test_studio_sources import ROOT, demo
from build_starter import build
from studio_server import Handler, LoopbackHTTPServer


def table_file(first, second):
    workbook = Workbook()
    for index, (name, value) in enumerate((("Alpha", first), ("Beta", second))):
        sheet = workbook.create_sheet(name) if index else workbook.active
        sheet.title = name
        for row in demo()["project"]["panels"][0]["table"]["rows"]:
            sheet.append(row)
        sheet["C2"] = value
    buffer = io.BytesIO()
    workbook.save(buffer)
    return base64.b64encode(buffer.getvalue())


def browser():
    with tempfile.TemporaryDirectory() as tmp, LoopbackHTTPServer(("127.0.0.1", 0), Handler) as server:
        server.page = build(Path(tmp) / "starter.html")
        server.address = f"127.0.0.1:{server.server_port}"
        server.token = secrets.token_urlsafe(32)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            subprocess.run(
                ["node", str(ROOT / "scripts/test_studio_table_intake_browser.cjs"), f"http://{server.address}/"],
                check=True, cwd=ROOT, timeout=300,
                input=b"\n".join(table_file(a, b) for a, b in (("9.4", "9.4"), ("9.7", "9.4"), ("9.8", "9.6"))),
            )
            subprocess.run(
                ["node", str(ROOT / "scripts/test_studio_release_ux.cjs"), f"http://{server.address}/"],
                check=True, cwd=ROOT, timeout=180,
            )
        finally:
            server.shutdown()
            thread.join(5)


if __name__ == "__main__":
    browser()
