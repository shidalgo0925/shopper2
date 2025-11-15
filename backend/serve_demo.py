#!/usr/bin/env python3
"""
Servidor web simple para probar Shopper App en el celular
"""

import http.server
import socketserver
import webbrowser
import socket
import os
from urllib.parse import urlparse

def get_local_ip():
    """Obtiene la IP local del servidor"""
    try:
        # Conecta a una dirección externa para obtener la IP local
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except:
        return "127.0.0.1"

def start_server(port=8080):
    """Inicia el servidor web"""
    
    # Cambiar al directorio web (un nivel arriba de backend/)
    BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    WEB_DIR = os.path.join(BASE_DIR, 'web')
    os.chdir(WEB_DIR)
    
    # Crear el servidor
    handler = http.server.SimpleHTTPRequestHandler
    
    try:
        with socketserver.TCPServer(("", port), handler) as httpd:
            local_ip = get_local_ip()
            
            print("🚁 Shopper App - Servidor Demo")
            print("=" * 50)
            print(f"📱 Servidor iniciado en puerto {port}")
            print(f"🌐 IP Local: {local_ip}")
            print()
            print("📲 Para probar en tu celular:")
            print(f"   1. Conecta tu celular a la misma red WiFi")
            print(f"   2. Abre el navegador en tu celular")
            print(f"   3. Ve a: http://{local_ip}:{port}/web_demo.html")
            print(f"      O: http://{local_ip}:{port}/index.html")
            print()
            print("💻 Para probar en la computadora:")
            print(f"   http://localhost:{port}/web_demo.html")
            print()
            print("🛑 Presiona Ctrl+C para detener el servidor")
            print("=" * 50)
            
            # Abrir automáticamente en el navegador
            try:
                webbrowser.open(f"http://localhost:{port}/web_demo.html")
            except:
                pass
            
            # Iniciar el servidor
            httpd.serve_forever()
            
    except OSError as e:
        if e.errno == 98:  # Address already in use
            print(f"❌ Error: El puerto {port} ya está en uso.")
            print(f"💡 Intenta con otro puerto: python3 serve_demo.py {port + 1}")
        else:
            print(f"❌ Error al iniciar el servidor: {e}")
    except KeyboardInterrupt:
        print("\n🛑 Servidor detenido.")

if __name__ == "__main__":
    import sys
    
    port = 8080
    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            print("❌ Puerto inválido. Usando puerto 8080 por defecto.")
    
    start_server(port)







