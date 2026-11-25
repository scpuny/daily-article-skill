#!/bin/bash
# 容器内同时托管：Web 管理台（8731） + MCP Streamable HTTP（8732）
# 两者共用挂载的 /data/articles，共享同一份 data/state。
set -u

python3 /data/articles/src/web/admin_server.py --host 0.0.0.0 --port 8731 &
WEB_PID=$!
python3 /data/articles/src/app.py --mode mcp-http --home /data/articles \
    --host 0.0.0.0 --port 8732 &
MCP_PID=$!

cleanup() {
    kill "$WEB_PID" "$MCP_PID" 2>/dev/null || true
    wait "$WEB_PID" 2>/dev/null || true
    wait "$MCP_PID" 2>/dev/null || true
}
trap cleanup TERM INT

# MCP 是主服务：它退出则容器退出（restart 策略接管）；Web 挂了由 healthcheck 报警。
wait "$MCP_PID"
