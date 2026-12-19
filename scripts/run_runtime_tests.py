"""
Run tests/test-suite.html in headless Edge/Chrome against a local ephemeral HTTP server
to verify real ES module execution, classifier logic, local coach, and Shadow DOM overlay.
"""
import html
import http.server
import os
import re
import socketserver
import subprocess
import sys
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def main():
    os.chdir(ROOT)
    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()

    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    browser = next((c for c in candidates if os.path.isfile(c)), None)
    if not browser:
        httpd.shutdown()
        print("No headless Chromium/Edge binary found; open tests/test-suite.html in Zen to run runtime tests.")
        sys.exit(0)

    url = f"http://127.0.0.1:{port}/tests/test-suite.html"
    try:
        proc = subprocess.run(
            [browser, "--headless=new", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", url],
            capture_output=True,
            text=True,
            timeout=25,
        )
    finally:
        httpd.shutdown()

    m = re.search(r'<pre id="results">(.*?)</pre>', proc.stdout, re.S)
    if not m:
        print("Could not extract test results from DOM dump:")
        print(proc.stdout[:1200])
        sys.exit(1)

    report = html.unescape(m.group(1)).strip()
    print(report)
    if "0 failed" not in report or "CRASH:" in report:
        sys.exit(1)


if __name__ == "__main__":
    main()
