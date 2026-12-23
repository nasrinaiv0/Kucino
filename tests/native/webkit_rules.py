"""Load a page under the iOS network rules in WebKitGTK, which shares WebKit's rule compiler.

Needs a network that allows YouTube, a display (xvfb-run) and, on Ubuntu 24.04,
gir1.2-webkit-6.0 with /usr/bin/python3.12. It does not run UIKit or the app itself.
"""
import http.server
import os
import sys
import tempfile
import threading
from pathlib import Path

import gi

gi.require_version("Gtk", "4.0")
gi.require_version("WebKit", "6.0")
from gi.repository import GLib, Gtk, WebKit

RULES = Path(__file__).resolve().parents[2] / "apps/native/ios/Network.json"
HOME = "http://127.0.0.1:4173/"
PLAYER = "https://www.youtube-nocookie.com/embed/FWjp0ieChzs?rel=0"
FAKE = "https://www.youtube.com.evil.invalid/"
PAGE = f"""<!doctype html><title></title><iframe src="{PLAYER}"></iframe><iframe src="{FAKE}"></iframe>
<script>
for (const url of ['/local', '{PLAYER}', 'https://www.google.com/generate_204'])
  fetch(url, {{ mode: 'no-cors' }}).then(() => 'loaded', () => 'blocked')
    .then((result) => {{ document.title += `${{new URL(url, location).host}} ${{result}};` }})
</script>""".encode()


class Page(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.send_header("Content-Length", str(len(PAGE)))
        self.end_headers()
        self.wfile.write(PAGE)

    def log_message(self, *_):
        pass


def check(seconds=12):
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 4173), Page)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    Gtk.init()
    loop = GLib.MainLoop()
    session = WebKit.NetworkSession.new_ephemeral()
    if proxy := os.environ.get("HTTPS_PROXY"):
        session.set_proxy_settings(WebKit.NetworkProxyMode.CUSTOM,
                                   WebKit.NetworkProxySettings.new(proxy, ["127.0.0.1"]))
    view = WebKit.WebView(network_session=session)
    answers = {}

    def started(_, resource, request):
        url = request.get_uri()
        answers[url] = None
        resource.connect("finished", lambda r: answers.update(
            {url: r.get_response() and r.get_response().get_status_code()}))

    def compiled(store, result):
        # Raises when WebKit rejects the list, which would leave the app without rules.
        view.get_user_content_manager().add_filter(store.save_finish(result))
        view.load_uri(HOME)

    view.connect("resource-load-started", started)
    window = Gtk.Window()
    window.set_child(view)
    window.present()
    with tempfile.TemporaryDirectory() as folder:
        WebKit.UserContentFilterStore.new(folder).save(
            "rules", GLib.Bytes.new(RULES.read_bytes()), None, compiled)
        GLib.timeout_add_seconds(seconds, loop.quit)
        loop.run()
    server.shutdown()

    said = set((view.get_title() or "").strip(";").split(";"))
    assert said == {"127.0.0.1:4173 loaded", "www.youtube-nocookie.com blocked",
                    "www.google.com blocked"}, f"Recipe page: {said}"
    assert answers.get(PLAYER) == 200, f"Player frame: {answers.get(PLAYER)}"
    assert FAKE not in answers, "A lookalike host was contacted"
    print(f"WebKit {WebKit.get_major_version()}.{WebKit.get_minor_version()}: the player loads in "
          f"its frame only, {len(answers)} requests seen")


if __name__ == "__main__":
    sys.excepthook = lambda *error: (sys.__excepthook__(*error), os._exit(1))
    check()
