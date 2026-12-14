#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_DIR="$ROOT_DIR/.run-logs"
PID_DIR="$ROOT_DIR/.run-pids"
mkdir -p "$LOG_DIR" "$PID_DIR"

# 1. Resolve Java 25
if [ -x "/usr/libexec/java_home" ] && /usr/libexec/java_home -v 25 >/dev/null 2>&1; then
  export JAVA_HOME="$(/usr/libexec/java_home -v 25)"
fi
JAVA_BIN="${JAVA_HOME:+$JAVA_HOME/bin/}java"

# 2. Resolve Python 3.13+ interpreter
if [ -x "$HOME/workspace/venv/py313/bin/python" ]; then
  PYTHON_BIN="$HOME/workspace/venv/py313/bin/python"
elif [ -x "$ROOT_DIR/agent-harness/.venv/bin/python" ]; then
  PYTHON_BIN="$ROOT_DIR/agent-harness/.venv/bin/python"
else
  PYTHON_BIN="$(command -v python3)"
fi
UVICORN_BIN="$(dirname "$PYTHON_BIN")/uvicorn"

echo "Using Java:   $("$JAVA_BIN" -version 2>&1 | head -n 1)"
echo "Using Python: $("$PYTHON_BIN" --version)"

# 3. Build Java JARs if missing
if [ ! -f "$ROOT_DIR/bond-service/target/bond-service-0.1.0-SNAPSHOT.jar" ] || \
   [ ! -f "$ROOT_DIR/cds-service/target/cds-service-0.1.0-SNAPSHOT.jar" ] || \
   [ ! -f "$ROOT_DIR/loan-service/target/loan-service-0.1.0-SNAPSHOT.jar" ]; then
  echo "Building Maven modules..."
  (cd "$ROOT_DIR" && ./mvnw install -DskipTests)
fi

# 4. Build agent-ui and docs-site if dist/ is missing
if [ ! -d "$ROOT_DIR/agent-ui/dist" ]; then
  echo "Building agent-ui..."
  (cd "$ROOT_DIR/agent-ui" && npm install && npm run build)
fi
if [ ! -d "$ROOT_DIR/docs-site/dist" ]; then
  echo "Building docs-site..."
  (cd "$ROOT_DIR/docs-site" && npm install && npm run build)
fi

start_proc() {
  local name="$1"
  local cmd="$2"
  local pid_file="$PID_DIR/$name.pid"
  local log_file="$LOG_DIR/$name.log"

  if [ -f "$pid_file" ] && kill -0 "$(cat "$pid_file")" 2>/dev/null; then
    echo "[$name] already running (PID $(cat "$pid_file"))"
    return
  fi

  nohup bash -c "$cmd" >"$log_file" 2>&1 &
  echo $! >"$pid_file"
  echo "[$name] started (PID $!, log: .run-logs/$name.log)"
}

# 5. Start Ollama if not already listening on 11434
if ! curl -sf http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
  start_proc "ollama" "ollama serve"
else
  echo "[ollama] already listening on :11434"
fi

# 6. Start Spring Boot Services
start_proc "bond-service" "$JAVA_BIN -jar '$ROOT_DIR/bond-service/target/bond-service-0.1.0-SNAPSHOT.jar'"
start_proc "cds-service" "BATCH_AI_ALLOW_WRITES=true $JAVA_BIN -jar '$ROOT_DIR/cds-service/target/cds-service-0.1.0-SNAPSHOT.jar'"
start_proc "loan-service" "$JAVA_BIN -jar '$ROOT_DIR/loan-service/target/loan-service-0.1.0-SNAPSHOT.jar'"

# 7. Start Common Ops MCP, Python Agent Harness, shadcn/ui, and Astro Docs
start_proc "common-ops-mcp" "cd '$ROOT_DIR/common-ops-mcp' && exec '$PYTHON_BIN' server.py"
start_proc "agent-harness" "cd '$ROOT_DIR/agent-harness' && '$UVICORN_BIN' app.main:app --host 0.0.0.0 --port 8000"
start_proc "agent-ui" "cd '$ROOT_DIR/agent-ui' && npm run preview -- --host 0.0.0.0 --port 5173"
start_proc "docs-site" "cd '$ROOT_DIR/docs-site' && npm run preview -- --host 0.0.0.0 --port 4321"

echo ""
echo "Waiting for services to become ready..."
for port in 8081 8082 8083 8084 8000 5173 4321; do
  for _ in $(seq 1 20); do
    if curl -sf "http://127.0.0.1:$port" >/dev/null 2>&1 || \
       curl -sf "http://127.0.0.1:$port/api/batches/overview" >/dev/null 2>&1 || \
       curl -sf "http://127.0.0.1:$port/api/health" >/dev/null 2>&1 || \
       [ "$port" = "8084" ] && nc -z 127.0.0.1 "$port" >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
done

echo ""
echo "All services ready:"
echo "  - Agent UI (shadcn/ui): http://localhost:5173/"
echo "  - Agent Harness API:    http://localhost:8000/api/products"
echo "  - Common Ops MCP (RO):  http://localhost:8084/mcp  (Shared platform/SLA tools)"
echo "  - Bond Service (RO):    http://localhost:8081/swagger-ui/index.html  (/mcp)"
echo "  - CDS Service (RW):     http://localhost:8082/swagger-ui/index.html  (/mcp)"
echo "  - Loan Service (No AI): http://localhost:8083/swagger-ui/index.html"
echo "  - Docs (Astro+Archify): http://localhost:4321/"
echo ""
echo "To stop all services: ./scripts/stop-all.sh"
