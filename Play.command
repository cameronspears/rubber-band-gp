#!/bin/zsh
cd -- "${0:A:h}" || exit 1
exec python3 - "$@" <<'PY'
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import sys, webbrowser

# Only expose game assets. Keep the same origin between races for saved laps.
class Game(SimpleHTTPRequestHandler):
    def send_head(self):
        name = urlsplit(self.path).path
        path = Path(self.translate_path(self.path)).resolve()
        if name == '/':
            self.path = '/index.html'
        elif not (path.is_file() and path.is_relative_to(Path.cwd()) and
                  (name == '/index.html' or path.relative_to(Path.cwd()).parts[0] in
                   ('lib', 'textures', 'fonts', 'audio', 'typeface'))):
            self.send_error(404)
            return
        return super().send_head()

    def log_message(self, *args):
        pass

with ThreadingHTTPServer(('127.0.0.1', 8781), Game) as server:
    url = 'http://127.0.0.1:8781/'
    print('Rubber Band GP   ' + url + '\nPress Control-C here when you finish playing.', flush=True)
    webbrowser.open(url + {'visor': '?visor', 'close': '?close'}.get(sys.argv[1] if len(sys.argv) > 1 else '', ''))
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
PY
