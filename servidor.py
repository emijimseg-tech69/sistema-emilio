"""Servidor local para probar la app (solo para desarrollo).

Igual que `python -m http.server`, pero le pide al navegador no guardar copias,
para que siempre veas el código más reciente.
Uso: python servidor.py  →  http://localhost:5173
"""
import http.server
import os

os.chdir(os.path.dirname(os.path.abspath(__file__)))


class SinCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


http.server.ThreadingHTTPServer(("127.0.0.1", 5173), SinCache).serve_forever()
