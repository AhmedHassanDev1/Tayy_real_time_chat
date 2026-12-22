#!/usr/bin/env bash
# Re-seeds the demo database and restarts the persona bots (unread badges are consumed whenever a script opens a chat).
cd "$(dirname "$0")"; source ./env.sh
# restart the API too: it keeps login rate limits in memory
PID=$(netstat -ano | grep ":8000 .*LISTENING" | awk '{print $5}' | head -1); [ -n "$PID" ] && taskkill //PID $PID //F //T >/dev/null 2>&1
(cd ../../server && nohup node server.js > ../video/scripts/server.log 2>&1 &); sleep 4
PID=$(netstat -ano | grep ":8120 .*LISTENING" | awk '{print $5}' | head -1); [ -n "$PID" ] && taskkill //PID $PID //F >/dev/null 2>&1
node seed.mjs && (nohup node bots.mjs > bots.log 2>&1 &) && sleep 4 && cat bots.log | tr '\n' ' '
