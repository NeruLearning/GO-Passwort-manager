import subprocess
import time
import requests
import os
import signal
import psutil

GO_PORT = 8000
PY_PORT = 8001

def wait_for_server(port, timeout=5):
    for i in range(timeout * 10):
        try:
            print(f"[{i}] Versuche Verbindung zu Port {port}")
            r = requests.post(f"http://localhost:{port}/test", json={"name": "ping", "value": "pong"})
            if r.status_code in [200, 201]:
                print(f"✅ Server auf Port {port} antwortet.")
                return True
        except Exception as e:
            print(f"[{i}] Noch keine Verbindung: {e}")
            time.sleep(0.1)
    raise RuntimeError(f"Server on port {port} did not respond in time.")

def benchmark(name, url, count=1000):
    print(f"\nBenchmark: {name}")
    session = requests.Session()
    start = time.time()
    for _ in range(count):
        session.post(url, json={"name": "test", "value": "123"})
    duration = time.time() - start
    print(f"{count} Requests in {duration:.2f}s ({duration/count:.4f}s pro Request)")


def start_process(command):
    return subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def stop_process(proc):
    if proc.poll() is None:  # läuft noch
        parent = psutil.Process(proc.pid)
        for child in parent.children(recursive=True):
            child.kill()
        parent.kill()

if __name__ == "__main__":
    print("Starte Go-Server...")
    go_proc = start_process(["go", "run", "go_server.go"])
    wait_for_server(GO_PORT)
    benchmark("Go API", f"http://localhost:{GO_PORT}/test")
    stop_process(go_proc)

    print("\nStarte Python-Server...")
    py_proc = start_process(["python", "python_server.py"])
    wait_for_server(PY_PORT)
    benchmark("Python API", f"http://localhost:{PY_PORT}/test")
    stop_process(py_proc)

    print("\nBenchmark abgeschlossen.")


