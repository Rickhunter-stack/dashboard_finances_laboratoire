#!/usr/bin/env python3
"""
Bioxa Analytics — Serveur local
Usage : python server.py
Accès  : http://localhost:5757
"""

import http.server
import socketserver
import webbrowser
import os
import sys
import threading

PORT = 5757
HOST = "0.0.0.0"   # 0.0.0.0 = accessible depuis le réseau local aussi
                    # Remplacer par "127.0.0.1" pour localhost uniquement

# Windows consoles often default to cp1252; ensure Unicode banner prints.
try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

# Change working directory to the script's location
os.chdir(os.path.dirname(os.path.abspath(__file__)))

class Handler(http.server.SimpleHTTPRequestHandler):
    # Correct MIME types
    extensions_map = {
        '':      'application/octet-stream',
        '.html': 'text/html; charset=utf-8',
        '.css':  'text/css',
        '.js':   'application/javascript',
        '.csv':  'text/csv; charset=utf-8',
        '.json': 'application/json',
        '.svg':  'image/svg+xml',
        '.png':  'image/png',
        '.ico':  'image/x-icon',
    }

    def log_message(self, format, *args):
        # Affiche les 404 avec le chemin pour debug
        if args[1] == '404':
            print(f"  404 → {self.path}")
        elif args[1] not in ('200', '304'):
            super().log_message(format, *args)

    def end_headers(self):
        # No cache for CSV files so updates are picked up immediately
        if self.path.endswith('.csv'):
            self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Access-Control-Allow-Origin', '*')
        super().end_headers()

print()
print("  ╔══════════════════════════════════════╗")
print("  ║     Bioxa Analytics Pro              ║")
print(f"  ║     http://localhost:{PORT}           ║")
print("  ╚══════════════════════════════════════╝")
print()
print(f"  Serveur démarré sur le port {PORT}")
print(f"  Dossier servi : {os.getcwd()}")
print()
print("  Pour arrêter : Ctrl+C")
print()

# Open browser automatically (non-blocking; can hang on Windows)
def _open_browser():
    try:
        webbrowser.open(f"http://localhost:{PORT}")
    except Exception:
        pass

threading.Thread(target=_open_browser, daemon=True).start()

socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer((HOST, PORT), Handler) as httpd:
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  Serveur arrêté.")
        sys.exit(0)
