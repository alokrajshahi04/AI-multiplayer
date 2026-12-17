"""Offline synthetic walkthrough. Install Python Playwright and Chromium first.

From the repo root: python scripts/sample-room-smoke.py --screenshots /tmp/room-proof
Set CHROMIUM_PATH to use an existing browser binary. Only loopback requests are allowed.
"""
from __future__ import annotations

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if urlsplit(self.path).path in ("/demo", "/login"):
            self.path = "/index.html"
        return super().do_GET()


def walkthrough(browser, origin, width, screenshots):
    with browser.new_context(viewport={"width": width, "height": 920}, accept_downloads=True) as ctx:
        requests, errors = [], []

        def route(request_route):
            url = request_route.request.url
            path = urlsplit(url).path
            if not url.startswith(origin + "/") or path.startswith(("/api/", "/ws/")):
                requests.append(url)
                return request_route.abort()
            request_route.continue_()

        ctx.route("**/*", route)
        ctx.on("page", lambda p: p.on("pageerror", lambda e: errors.append(str(e))))
        driver = ctx.new_page()
        driver.goto(origin + "/login")
        assert not driver.get_by_label("Email").input_value()
        assert not driver.get_by_label("Password").input_value()
        driver.get_by_role("link", name="Try the sample room").click()
        expect(driver.get_by_role("heading", name="Evidence before action.")).to_be_visible()
        driver.get_by_role("button", name="Attach sample log").click()
        driver.get_by_role("button", name="Request human review").click()
        expect(driver.get_by_text("Waiting for a reviewer")).to_be_visible()
        assert not driver.get_by_role("button", name="Approve recheck").count()

        with ctx.expect_page() as popup:
            driver.get_by_role("link", name="Open reviewer in another tab").click()
        reviewer = popup.value
        expect(reviewer.get_by_text("Waiting for a reviewer")).to_be_visible()
        if screenshots:
            reviewer.screenshot(path=str(screenshots / f"multiplayer-reviewer-{width}.png"), full_page=True)
        reviewer.get_by_role("button", name="Approve recheck").click()
        expect(driver.get_by_text("Repeat measurement approved")).to_be_visible()
        driver.reload()
        expect(driver.get_by_text("Repeat measurement approved")).to_be_visible()

        with driver.expect_download() as artifact:
            driver.get_by_role("button", name="Download sample decision").click()
        out = json.loads(artifact.value.path().read_text())
        assert out["fictional_fixture"] and not out["live_backend_or_model"]
        assert out["id"] == "SYN-17" and out["decision"] == "approved"
        assert [entry["who"] for entry in out["activity"]] == ["Driver", "Driver", "Reviewer"]
        if screenshots:
            driver.screenshot(path=str(screenshots / f"multiplayer-driver-{width}.png"), full_page=True)

        driver.get_by_role("button", name="Reset sample").click()
        driver.get_by_role("button", name="Confirm reset").click()
        expect(reviewer.get_by_text("Evidence needed")).to_be_visible()
        driver.get_by_role("button", name="Attach sample log").click()
        driver.get_by_role("button", name="Request human review").click()
        reviewer.get_by_role("button", name="Return for evidence").click()
        expect(driver.get_by_text("Returned for another reading", exact=True)).to_be_visible()
        for page in (driver, reviewer):
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not requests and not errors, (requests, errors)
        print(f"{width}px: two-tab approve/return, reload, export and reset passed. No API or external requests.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=ROOT / "frontend/dist"))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
            for width in (390, 1365):
                walkthrough(browser, "http://127.0.0.1:" + str(server.server_port), width, args.screenshots)
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
